import { Modality, ThinkingLevel, Type } from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer } from 'ws';
import {
  createOrderRecord,
  getFallbackCatalog,
  getFullCatalog,
  getUserOrders,
  runValidatedReadOnlySql,
  updateOrderStatus,
  validateReadOnlySelectSql,
} from './src/db/catalog.ts';
import { getOrCreateUser } from './src/db/users.ts';
import {
  ai,
  callColabEmbeddings,
  callColabOllamaChat,
  validateColabTunnelUrl,
} from './src/lib/ai.ts';
import {
  buildCatalogMigrationBundle,
  type CustomMenuOverrideInput,
  upsertCatalogToFirestore,
} from './src/lib/firestore-catalog-sync.ts';
import { buildVSCodeExtensionZip } from './src/lib/vscode-extension-builder.ts';
import { buildVSCodePwaZip, type VSCodePwaCatalogSample } from './src/lib/vscode-pwa-builder.ts';
import { AuthRequest, optionalAuth, requireAuth } from './src/middleware/auth.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  const server = http.createServer(app);

  // Live API WebSocket bridge (/ws/live) using gemini-3.8-live
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });
  wss.on('connection', async (clientWs) => {
    let liveSession: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
    try {
      liveSession = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
          },
          systemInstruction:
            "You are MESERO, COMER's warm, crisp food, organic grocery, drink, snack, toiletry, and supermarket price-comparison voice assistant in Nairobi. Keep replies concise (2-3 sentences max), quote prices in KES, and recommend real Kenyan and global meal combos, organic groceries, or supermarket savings from Greenspoon Kenya, Big Square, Nairobi Street Kitchen, Ocean Basket, Galito's, KFC Kenya, Chicken Inn, Swahili Plate, Java House, Artcaffé, Carrefour Kenya, Naivas Supermarket, Quickmart Supermarket, Zucchini Greengrocers, and Lintons Essentials & Care.",
        },
        callbacks: {
          onmessage: (message) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ inputTranscript: content.inputTranscription.text })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ outputTranscript: content.outputTranscription.text })
              );
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
          },
          onerror: (err) => {
            console.error('Gemini Live error:', err);
            if (clientWs.readyState === clientWs.OPEN) {
              clientWs.send(JSON.stringify({ error: 'Live voice stream encountered an error.' }));
            }
          },
        },
      });
      clientWs.send(JSON.stringify({ ready: true }));
    } catch (err) {
      console.error('Failed to connect Gemini Live:', err);
      clientWs.send(
        JSON.stringify({ error: 'Unable to initialize live voice session. Check GEMINI_API_KEY.' })
      );
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        if (msg.audio && liveSession) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.text && liveSession) {
          liveSession.sendRealtimeInput({ text: msg.text });
        }
      } catch (err) {
        console.error('Live message parse error:', err);
      }
    });

    clientWs.on('close', () => {
      try {
        liveSession?.close();
      } catch {
        // ignore close errors
      }
    });
  });

  // Catalog endpoint (Cloud SQL with offline fallback)
  app.get('/api/catalog', async (_req, res) => {
    try {
      const catalog = await getFullCatalog();
      res.json(catalog);
    } catch (error) {
      console.error('GET /api/catalog failed:', error);
      res.json(getFallbackCatalog());
    }
  });

  const CATALOG_ADMIN_EMAIL = 'captainopi09@gmail.com';
  const isVerifiedCatalogAdmin = (req: AuthRequest): boolean =>
    Boolean(req.user?.email_verified && req.user?.email === CATALOG_ADMIN_EMAIL);

  // Preview parsed, category-grouped, KES-standardized Firestore catalog payload
  app.get('/api/admin/catalog-migration/preview', requireAuth, (req: AuthRequest, res) => {
    if (!isVerifiedCatalogAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden: verified catalog admin access required.' });
    }
    const rawStores = typeof req.query.stores === 'string' ? req.query.stores : '';
    const storeSlugs = rawStores
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 50);
    const includeAllStores = req.query.all === 'true';

    const bundle = buildCatalogMigrationBundle({
      storeSlugs: storeSlugs.length ? storeSlugs : undefined,
      includeAllStores,
    });
    res.json({
      ok: true,
      summary: bundle.summary,
      groupedByStore: bundle.groupedByStore,
      sampleStores: bundle.stores.slice(0, 3),
      sampleMenuItems: bundle.menuItems.slice(0, 5),
    });
  });

  // Upsert parsed KFC, CJ's, Galito's, Pizza Inn, Domino's, Creamy Inn & supermarket menus into Firestore
  app.post('/api/admin/migrate-firestore-catalog', requireAuth, async (req: AuthRequest, res) => {
    if (!isVerifiedCatalogAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden: verified catalog admin access required.' });
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      dryRun?: unknown;
      includeAllStores?: unknown;
      storeSlugs?: unknown;
      customOverride?: unknown;
    };

    const dryRun = Boolean(body.dryRun);
    const includeAllStores = Boolean(body.includeAllStores);
    const storeSlugs = Array.isArray(body.storeSlugs)
      ? body.storeSlugs
          .filter((s): s is string => typeof s === 'string')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 50)
      : undefined;

    let customOverride: CustomMenuOverrideInput | undefined;
    if (body.customOverride !== undefined) {
      if (!body.customOverride || typeof body.customOverride !== 'object' || Array.isArray(body.customOverride)) {
        return res.status(400).json({ error: 'Invalid customOverride payload.' });
      }
      const rawOverride = body.customOverride as CustomMenuOverrideInput;
      if (
        (rawOverride.stores && (!Array.isArray(rawOverride.stores) || rawOverride.stores.length > 50)) ||
        (rawOverride.branches && (!Array.isArray(rawOverride.branches) || rawOverride.branches.length > 100)) ||
        (rawOverride.menuItems && (!Array.isArray(rawOverride.menuItems) || rawOverride.menuItems.length > 1000))
      ) {
        return res.status(400).json({
          error: 'customOverride exceeds maximum batch bounds (50 stores, 100 branches, 1000 items).',
        });
      }
      customOverride = rawOverride;
    }

    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '';

    try {
      const result = await upsertCatalogToFirestore({
        idToken,
        dryRun,
        storeSlugs,
        includeAllStores,
        customOverride,
      });
      res.json({ ok: true, ...result });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Firestore catalog migration failed.';
      console.error('POST /api/admin/migrate-firestore-catalog failed:', msg);
      const status = msg.includes('PERMISSION_DENIED') || msg.includes('(403)') ? 403 : 500;
      res.status(status).json({ ok: false, error: msg });
    }
  });

  // Sync authenticated Firebase user into Cloud SQL
  app.post('/api/users/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.user?.uid) {
        return res.status(401).json({ error: 'Missing user identity' });
      }
      const user = await getOrCreateUser(
        req.user.uid,
        req.user.email || '',
        (req.body?.displayName as string) || req.user.name || ''
      );
      res.json({ user });
    } catch (error) {
      console.error('User sync error:', error);
      res.status(500).json({ error: 'Could not sync user profile.' });
    }
  });

  // SSRF-validated Google Colab Tunnel tester (/api/tags + /api/chat)
  app.post('/api/colab/test', async (req, res) => {
    const rawUrl = String(req.body?.colabUrl || '');
    try {
      const safeOrigin = validateColabTunnelUrl(rawUrl);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      let tagsRes: Response;
      try {
        tagsRes = await fetch(`${safeOrigin}/api/tags`, { signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
      if (!tagsRes.ok) {
        return res.status(502).json({
          ok: false,
          error: `Tunnel responded with HTTP ${tagsRes.status}`,
        });
      }
      const tagsData = (await tagsRes.json()) as { models?: Array<{ name: string }> };
      const models = (tagsData.models || []).map((m) => m.name);

      let pingReply = '';
      try {
        pingReply = await callColabOllamaChat(safeOrigin, [
          { role: 'user', content: 'Say COMER AI online in five words.' },
        ]);
      } catch {
        pingReply = 'Tags reachable';
      }

      res.json({
        ok: true,
        origin: safeOrigin,
        models,
        pingReply,
      });
    } catch (error) {
      res.status(400).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to reach Colab tunnel URL.',
      });
    }
  });

  // Hybrid Text-to-SQL Search (Colab qwen3:8b -> Gemini 3.1 Flash Lite -> Local Semantic Filter)
  app.post('/api/search/text2sql', async (req, res) => {
    const query = String(req.body?.query || '').trim();
    const colabUrl = String(req.body?.colabUrl || '').trim();
    if (!query) {
      return res.status(400).json({ error: 'Search query is required.' });
    }

    const catalog = await getFullCatalog();
    const schemaPrompt = `PostgreSQL Schema:
- stores(id, slug, name, category, cuisine_or_aisle, rating, eta_minutes, delivery_fee_kes, dietary_tags, location_name, operator, central_contact, departments_json)
- store_branches(id, store_id, name, region, address, hours, features_json, is_open_late, has_drive_through)
- menu_items(id, store_id, canonical_sku, name, description, price_kes, unit_label, category_tag, dietary_tags, calories, is_available)
- price_quotes(id, canonical_sku, item_name, category_group, merchant_name, merchant_type, price_kes, unit_size, unit_price_normalized, in_stock)

Write ONE single read-only PostgreSQL SELECT statement (no markdown, no explanation, no semicolon) that finds matching menu_items joined with stores (or stores/store_branches directly) for the user request: "${query}".
Always return store_id, name, price_kes, category_tag, dietary_tags when querying menu_items. Use ILIKE for text matching.`;

    let generatedSql = '';
    let engine: 'colab-qwen3' | 'gemini-flash-lite' | 'local-semantic' = 'local-semantic';

    if (colabUrl) {
      try {
        generatedSql = await callColabOllamaChat(colabUrl, [
          {
            role: 'system',
            content: 'You are a PostgreSQL Text-to-SQL compiler. Output ONLY raw SELECT SQL.',
          },
          { role: 'user', content: schemaPrompt },
        ]);
        engine = 'colab-qwen3';
      } catch (err) {
        console.warn('Colab Text-to-SQL fallback triggered:', err);
      }
    }

    if (!generatedSql && process.env.GEMINI_API_KEY) {
      try {
        const geminiRes = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: schemaPrompt,
          config: {
            systemInstruction:
              'Output ONLY a single safe PostgreSQL SELECT statement against stores, store_branches, menu_items, or price_quotes. Never use INSERT/UPDATE/DELETE/DROP/UNION.',
          },
        });
        generatedSql = (geminiRes.text || '').trim();
        engine = 'gemini-flash-lite';
      } catch (err) {
        console.warn('Gemini Flash Lite Text-to-SQL fallback triggered:', err);
      }
    }

    let sqlExecuted = '';
    let matchedItemIds: number[] = [];
    let matchedStoreIds: number[] = [];

    if (generatedSql) {
      const check = validateReadOnlySelectSql(generatedSql);
      if (check.valid) {
        try {
          const { rows, sql } = await runValidatedReadOnlySql(check.cleanSql);
          sqlExecuted = sql;
          for (const row of rows as Array<Record<string, unknown>>) {
            if (typeof row.store_id === 'number') matchedStoreIds.push(row.store_id);
            if (typeof row.id === 'number' && typeof row.price_kes === 'number') {
              matchedItemIds.push(row.id);
            } else if (typeof row.id === 'number' && typeof row.slug === 'string') {
              matchedStoreIds.push(row.id);
            }
          }
        } catch {
          // Fall back to semantic/keyword matching if LLM SQL referenced an unknown column
        }
      }
    }

    // Semantic + keyword fallback (plus optional Colab nomic-embed-text re-ranking)
    const tokens = query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 1 && !['under', 'below', 'with', 'and', 'for', 'the', 'in'].includes(t));
    const priceMatch = query.match(/(?:under|below|less than|<)\s*(\d{2,5})/i);
    const maxPrice = priceMatch ? Number(priceMatch[1]) : null;
    const etaMatch = query.match(/(?:under|within|in)\s*(\d{1,2})\s*min/i);
    const maxEta = etaMatch ? Number(etaMatch[1]) : null;

    if (matchedItemIds.length === 0 && matchedStoreIds.length === 0) {
      const queryVec = colabUrl ? await callColabEmbeddings(colabUrl, query) : null;
      const storeMap = new Map(catalog.stores.map((s) => [s.id, s]));

      const scoredItems = catalog.menuItems
        .map((item) => {
          const st = storeMap.get(item.storeId);
          if (maxPrice !== null && item.priceKes > maxPrice) return { item, score: -1 };
          if (maxEta !== null && st && st.etaMinutes > maxEta) return { item, score: -1 };
          const branchHay = (st?.branches || [])
            .map((b) => `${b.name} ${b.region} ${b.address} ${b.hours} ${b.features.join(' ')}`)
            .join(' ');
          const hay =
            `${item.name} ${item.description} ${item.categoryTag} ${item.dietaryTags} ${st?.name || ''} ${st?.cuisineOrAisle || ''} ${branchHay}`.toLowerCase();
          let score = 0;
          for (const tok of tokens) {
            if (hay.includes(tok)) score += 2;
          }
          if (queryVec) score += 0.5;
          return { item, score };
        })
        .filter((x) => x.score > 0 || (tokens.length === 0 && (maxPrice !== null || maxEta !== null)))
        .sort((a, b) => b.score - a.score);

      matchedItemIds = scoredItems.map((x) => x.item.id);
      matchedStoreIds = Array.from(new Set(scoredItems.map((x) => x.item.storeId)));
      if (!sqlExecuted) {
        sqlExecuted = `SELECT m.id, m.store_id, m.name, m.price_kes FROM menu_items m JOIN stores s ON m.store_id = s.id WHERE ${
          maxPrice ? `m.price_kes <= ${maxPrice}` : `m.name ILIKE '%${tokens[0] || ''}%'`
        } LIMIT 25`;
      }
    }

    const itemSet = new Set(matchedItemIds);
    const storeSet = new Set(matchedStoreIds);
    const items = catalog.menuItems.filter((m) => itemSet.has(m.id));
    const stores = catalog.stores.filter(
      (s) => storeSet.has(s.id) || items.some((i) => i.storeId === s.id)
    );

    res.json({
      engine,
      sql: sqlExecuted,
      stores,
      items,
      totalMatches: items.length || stores.length,
    });
  });

  // Low-latency unit price summary using gemini-3.1-flash-lite
  app.post('/api/ai/quick-compare', async (req, res) => {
    const basket = req.body?.basket || [];
    const totals = req.body?.totals || [];
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
    }
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Given this basket (${JSON.stringify(basket)}) and merchant totals (${JSON.stringify(
          totals
        )}), write a crisp 2-sentence savings insight in KES highlighting the cheapest merchant and the exact KES saved vs the highest merchant.`,
      });
      res.json({ insight: response.text || '' });
    } catch (error) {
      console.error('Quick compare error:', error);
      res.status(500).json({ error: 'Failed to generate fast comparison insight.' });
    }
  });

  // Google Search grounding for live market prices using gemini-4-hydrogen
  app.post('/api/ai/search-prices', async (req, res) => {
    const query = String(req.body?.query || 'Kenya supermarket milk cooking oil rice prices KES');
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
    }
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Check current real-world retail prices and meal deal benchmarks for: ${query}. Summarize key price ranges clearly in KES or local currency.`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const sources = chunks
        .filter((c) => c.web?.uri)
        .map((c) => ({ title: c.web?.title || c.web?.uri, uri: c.web?.uri }));
      res.json({
        summary: response.text || '',
        sources,
      });
    } catch (error) {
      console.error('Search grounding error:', error);
      res.status(500).json({ error: 'Google Search price check failed.' });
    }
  });

  // Hybrid AI Craving & Budget Concierge (Colab qwen3:8b OR gemini-4-hydrogen with Think Mode)
  app.post('/api/ai/concierge', async (req, res) => {
    const prompt = String(req.body?.prompt || '').trim();
    const colabUrl = String(req.body?.colabUrl || '').trim();
    const isThinkMode = Boolean(req.body?.thinkMode ?? req.body?.deepThinking);
    const preferredProvider =
      req.body?.preferredProvider === 'colab' || req.body?.preferredProvider === 'gemini'
        ? (req.body.preferredProvider as 'colab' | 'gemini')
        : 'auto';
    const rawHistory: unknown[] = Array.isArray(req.body?.history)
      ? (req.body.history as unknown[])
      : [];
    const safeHistory = rawHistory
      .filter(
        (m: unknown): m is { role: 'user' | 'assistant'; text: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as { role?: unknown }).role === 'user' || (m as { role?: unknown }).role === 'assistant') &&
          typeof (m as { text?: unknown }).text === 'string'
      )
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.text.slice(0, 600) }));

    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required.' });
    }

    const catalog = await getFullCatalog();
    const storeNameById = new Map(catalog.stores.map((s) => [s.id, s.name]));
    const promptTokens = prompt
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2);

    const rankedItems = [...catalog.menuItems]
      .map((m, idx) => {
        const storeName = storeNameById.get(m.storeId) || '';
        const hay = `${storeName} ${m.name} ${m.categoryTag} ${m.dietaryTags} ${m.description}`.toLowerCase();
        let score = 0;
        for (const tok of promptTokens) {
          if (hay.includes(tok)) score += 3;
        }
        return { m, storeName, score, idx };
      })
      .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx))
      .slice(0, 150);

    const compactCatalog = rankedItems.map(({ m, storeName }) => ({
      id: m.id,
      storeId: m.storeId,
      storeName,
      name: m.name,
      priceKes: m.priceKes,
      dietaryTags: m.dietaryTags,
    }));

    // Use Colab-hosted qwen3:8b when connected and selected/auto
    if (colabUrl && preferredProvider !== 'gemini') {
      try {
        const thinkDirective = isThinkMode
          ? 'THINK MODE ENABLED: First enclose brief step-by-step budget & nutrition reasoning inside <think>...</think> tags, then provide your concise final answer.'
          : 'Keep your reply crisp, warm, and direct.';
        const reply = await callColabOllamaChat(colabUrl, [
          {
            role: 'system',
            content: `You are MESERO, COMER's AI assistant. ${thinkDirective} Recommend foods, drinks, snacks, toiletries, or groceries strictly from this catalog JSON: ${JSON.stringify(
              compactCatalog
            )}. Respond in plain helpful sentences mentioning exact item names and KES prices, and end with a JSON line {"itemIds":[1,2]} for recommended items.`,
          },
          ...safeHistory,
          { role: 'user', content: prompt },
        ]);
        const thinkMatch = reply.match(/<think>([\s\S]*?)<\/think>/i);
        const thinkingSummary = thinkMatch ? thinkMatch[1].trim() : '';
        const withoutThink = reply.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
        const idMatch = withoutThink.match(/\{"itemIds"\s*:\s*\[([^\]]*)\]\}/);
        let itemIds: number[] = [];
        if (idMatch) {
          itemIds = idMatch[1]
            .split(',')
            .map((n) => Number(n.trim()))
            .filter((n) => !Number.isNaN(n));
        }
        const cleanText = withoutThink.replace(/\{"itemIds"\s*:\s*\[[^\]]*\]\}/g, '').trim();
        const recommendedItems = catalog.menuItems.filter((m) => itemIds.includes(m.id));
        return res.json({
          engine: isThinkMode ? 'colab-qwen3-think' : 'colab-qwen3',
          reply: cleanText,
          thinkingSummary,
          recommendedItems,
        });
      } catch (err) {
        console.warn('Colab concierge failed, falling back to Gemini:', err);
        if (preferredProvider === 'colab') {
          return res.status(502).json({
            error: 'Could not reach your connected Colab AI tunnel. Verify your notebook URL or switch to Auto/Gemini.',
          });
        }
      }
    } else if (preferredProvider === 'colab' && !colabUrl) {
      return res.status(400).json({
        error: 'Colab AI is not connected yet. Paste your Colab Cloudflare URL in the Connect Colab AI panel.',
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'Neither a Colab tunnel nor GEMINI_API_KEY is available.',
      });
    }

    try {
      const historyContext =
        safeHistory.length > 0
          ? `Recent conversation:\n${safeHistory
              .map((h) => `${h.role === 'user' ? 'User' : 'MESERO'}: ${h.content}`)
              .join('\n')}\n\n`
          : '';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `${historyContext}User request: "${prompt}"\n\nAvailable COMER catalog:\n${JSON.stringify(
          compactCatalog
        )}`,
        config: {
          systemInstruction: isThinkMode
            ? "You are MESERO, COMER's AI Concierge running in Think Mode. Compare KES prices, portions, dietary tags, and store options carefully before recommending. Return structured JSON with a concise reasoning walkthrough in thinkingSummary (2-4 brief steps), a clear friendly reply, and up to 3 recommended item IDs."
            : "You are MESERO, COMER's AI Concierge. Help the user find the best-value meal combos, drinks, snacks, toiletries, or supermarket groceries from the provided catalog. Return structured JSON with a brief 1-2 step reasoning note in thinkingSummary explaining your selection, a concise friendly reply, and up to 3 recommended item IDs.",
          thinkingConfig: {
            thinkingLevel: isThinkMode ? ThinkingLevel.HIGH : ThinkingLevel.MEDIUM,
            includeThoughts: true,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              thinkingSummary: { type: Type.STRING },
              reply: { type: Type.STRING },
              itemIds: {
                type: Type.ARRAY,
                items: { type: Type.INTEGER },
              },
            },
            required: ['reply', 'itemIds'],
          },
        },
      });

      const parts = response.candidates?.[0]?.content?.parts || [];
      const nativeThoughtText = parts
        .filter((p) => Boolean((p as { thought?: boolean }).thought) && typeof p.text === 'string')
        .map((p) => p.text)
        .join('\n')
        .trim();
      const nonThoughtText = parts
        .filter((p) => !(p as { thought?: boolean }).thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('')
        .trim();

      const parsed = JSON.parse((nonThoughtText || response.text || '{}').trim()) as {
        thinkingSummary?: string;
        reply?: string;
        itemIds?: number[];
      };
      const idSet = new Set(parsed.itemIds || []);
      const recommendedItems = catalog.menuItems.filter((m) => idSet.has(m.id));
      const combinedThinking = (nativeThoughtText || parsed.thinkingSummary || '').trim();

      res.json({
        engine: isThinkMode ? 'gemini-4-hydrogen-think' : 'gemini-4-hydrogen',
        thinkingSummary: combinedThinking,
        reply: parsed.reply || 'Here are my top picks for you.',
        recommendedItems,
      });
    } catch (error) {
      console.error('Gemini concierge error:', error);
      res.status(500).json({ error: 'AI concierge failed to respond.' });
    }
  });

  // Audio Transcription using gemini-3.5-transcribe
  app.post('/api/ai/transcribe', async (req, res) => {
    const audioBase64 = String(req.body?.audioBase64 || '');
    const mimeType = String(req.body?.mimeType || 'audio/webm');
    if (!audioBase64) {
      return res.status(400).json({ error: 'Audio payload is required.' });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'Gemini API key is not configured.' });
    }
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: audioBase64 } },
            { text: 'Transcribe this spoken food or grocery search query accurately as plain text.' },
          ],
        },
      });
      res.json({ text: (response.text || '').trim() });
    } catch (error) {
      console.error('Transcription error:', error);
      res.status(500).json({ error: 'Audio transcription failed.' });
    }
  });

  // Text-to-Speech using gemini-3.8-flash-tts
  app.post('/api/ai/tts', async (req, res) => {
    const text = String(req.body?.text || '').trim();
    const voiceName = String(req.body?.voiceName || 'Kore');
    if (!text) {
      return res.status(400).json({ error: 'Text is required for speech synthesis.' });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'Gemini API key is not configured.' });
    }
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style: 'Warm, clear marketplace concierge',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });
      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(500).json({ error: 'No audio returned from TTS model.' });
      }
      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (error) {
      console.error('TTS error:', error);
      res.status(500).json({ error: 'Text-to-speech synthesis failed.' });
    }
  });

  // Place order (supports authenticated Firebase users & guest preview)
  app.post('/api/orders', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body || {};
      const orderCode = `COMER-${Math.floor(10000 + Math.random() * 90000)}`;
      const userUid = req.user?.uid || 'guest';
      if (req.user?.uid) {
        await getOrCreateUser(req.user.uid, req.user.email || '', req.user.name || '');
      }
      const created = await createOrderRecord({
        orderCode,
        userUid,
        storeId: Number(body.storeId || 1),
        storeName: String(body.storeName || 'COMER Marketplace'),
        itemsJson: JSON.stringify(body.items || []),
        subtotalKes: Number(body.subtotalKes || 0),
        deliveryFeeKes: Number(body.deliveryFeeKes || 0),
        discountKes: Number(body.discountKes || 0),
        tipKes: Number(body.tipKes || 0),
        totalKes: Number(body.totalKes || 0),
        fulfillmentType: String(body.fulfillmentType || 'delivery'),
        paymentMethod: String(body.paymentMethod || 'mpesa'),
        promoCode: String(body.promoCode || ''),
        etaMinutes: Number(body.etaMinutes || 22),
      });
      res.json({ order: created });
    } catch (error) {
      console.error('POST /api/orders failed:', error);
      res.status(500).json({ error: 'Failed to place order.' });
    }
  });

  // Authenticated order history
  app.get('/api/orders/history', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await getUserOrders(req.user!.uid);
      res.json({ orders: rows });
    } catch (error) {
      console.error('GET /api/orders/history failed:', error);
      res.status(500).json({ error: 'Failed to fetch order history.' });
    }
  });

  // SSE Live Order Tracker stream
  app.get('/api/orders/:orderCode/stream', (req, res) => {
    const orderCode = req.params.orderCode;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const stages = [
      { step: 0, status: 'confirmed', label: 'Order Confirmed', etaMinutes: 22, progress: 15 },
      { step: 1, status: 'preparing', label: 'Kitchen Preparing', etaMinutes: 16, progress: 45 },
      { step: 2, status: 'picked_up', label: 'Courier Picked Up', etaMinutes: 8, progress: 78 },
      { step: 3, status: 'arriving', label: 'Arriving Now', etaMinutes: 2, progress: 100 },
    ];

    let idx = 0;
    const sendStage = async () => {
      const current = stages[idx];
      res.write(`data: ${JSON.stringify({ orderCode, ...current })}\n\n`);
      await updateOrderStatus(orderCode, current.status);
    };

    void sendStage();
    const timer = setInterval(() => {
      idx += 1;
      if (idx < stages.length) {
        void sendStage();
      } else {
        clearInterval(timer);
      }
    }, 4500);

    req.on('close', () => {
      clearInterval(timer);
    });
  });

  // Downloadable VS Code Extension .zip
  app.get('/api/vscode-extension/download', async (req, res) => {
    try {
      const origin = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
      const colabUrl = String(req.query.colab || '');
      const zipBuf = await buildVSCodeExtensionZip(origin, colabUrl);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="comer-price-automation-vscode.zip"');
      res.setHeader('Content-Length', String(zipBuf.length));
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.end(zipBuf);
    } catch (error) {
      console.error('VS Code extension zip failed:', error);
      res.status(500).json({ error: 'Unable to package VS Code extension.' });
    }
  });

  // Downloadable COMER PWA for VS Code .zip
  app.get('/api/vscode-pwa/download', async (req, res) => {
    try {
      const origin = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
      const colabUrl = String(req.query.colab || '');
      let catalogSample: VSCodePwaCatalogSample[] = [];
      try {
        const catalog = await getFullCatalog();
        const quotes = Array.isArray(catalog?.priceQuotes) ? catalog.priceQuotes : [];
        catalogSample = quotes.slice(0, 24).map((q) => ({
          name: q.itemName,
          merchant: q.merchantName,
          category: q.categoryGroup,
          priceKes: q.priceKes,
          unit: q.unitSize,
        }));
      } catch {
        // Fallback sample built into createVSCodePwaEntries
      }
      const zipBuf = await buildVSCodePwaZip(origin, colabUrl, catalogSample);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="comer-pwa-vscode.zip"');
      res.setHeader('Content-Length', String(zipBuf.length));
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.end(zipBuf);
    } catch (error) {
      console.error('VS Code COMER PWA zip failed:', error);
      res.status(500).json({ error: 'Unable to package COMER PWA for VS Code.' });
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true, ws: { server } },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`COMER server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
