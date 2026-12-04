import { count, desc, eq } from 'drizzle-orm';
import { db, isSqlConfigured, pool } from './index.ts';
import { menuItems, orders, priceHistory, priceQuotes, storeBranches, stores } from './schema.ts';
import {
  SEED_BRANCHES,
  SEED_MENU_ITEMS,
  SEED_PRICE_HISTORY,
  SEED_PRICE_QUOTES,
  SEED_STORES,
} from './seed-data.ts';

let seedPromise: Promise<void> | null = null;

function parseFeaturesJson(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function chunkArray<T>(rows: T[], size = 200): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < rows.length; i += size) {
    chunks.push(rows.slice(i, i + size));
  }
  return chunks;
}

export async function ensureCatalogSeeded(): Promise<void> {
  if (!isSqlConfigured()) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const [
        existingStores,
        [{ value: branchCount }],
        [{ value: itemCount }],
        [{ value: quoteCount }],
        [{ value: historyCount }],
      ] = await Promise.all([
        db
          .select({
            slug: stores.slug,
            imageUrl: stores.imageUrl,
            operator: stores.operator,
            dealBanner: stores.dealBanner,
          })
          .from(stores),
        db.select({ value: count() }).from(storeBranches),
        db.select({ value: count() }).from(menuItems),
        db.select({ value: count() }).from(priceQuotes),
        db.select({ value: count() }).from(priceHistory),
      ]);

      const existingSlugs = new Set(existingStores.map((s) => s.slug));
      const kfcRow = existingStores.find((s) => s.slug === 'kfc-kenya');
      const needsCatalogSync =
        existingSlugs.size < SEED_STORES.length ||
        branchCount !== SEED_BRANCHES.length ||
        itemCount !== SEED_MENU_ITEMS.length ||
        quoteCount !== SEED_PRICE_QUOTES.length ||
        !kfcRow?.operator ||
        kfcRow.dealBanner?.includes('490') ||
        existingSlugs.has('flame-and-grill') ||
        existingSlugs.has('greenmart-express') ||
        SEED_STORES.some((s) => !existingSlugs.has(s.slug)) ||
        existingStores.some((s) => !s.imageUrl);

      const needsHistorySync =
        historyCount !== SEED_PRICE_HISTORY.length || needsCatalogSync;

      if (!needsCatalogSync && !needsHistorySync) return;

      if (needsCatalogSync) {
        await db.delete(menuItems);
        await db.delete(storeBranches);
        await db.delete(priceQuotes);

        if (existingSlugs.has('flame-and-grill') || existingSlugs.has('greenmart-express')) {
          await db.delete(stores);
        }

        for (const s of SEED_STORES) {
          await db
            .insert(stores)
            .values({
              slug: s.slug,
              name: s.name,
              category: s.category,
              cuisineOrAisle: s.cuisineOrAisle,
              rating: s.rating,
              reviewCount: s.reviewCount,
              etaMinutes: s.etaMinutes,
              deliveryFeeKes: s.deliveryFeeKes,
              freeDeliveryThresholdKes: s.freeDeliveryThresholdKes,
              dietaryTags: s.dietaryTags,
              imageUrl: s.imageUrl,
              isFeatured: s.isFeatured,
              locationName: s.locationName,
              dealBanner: s.dealBanner,
              operator: s.operator || '',
              centralContact: s.centralContact || '',
              departmentsJson: s.departmentsJson || '[]',
            })
            .onConflictDoUpdate({
              target: stores.slug,
              set: {
                name: s.name,
                category: s.category,
                cuisineOrAisle: s.cuisineOrAisle,
                rating: s.rating,
                reviewCount: s.reviewCount,
                etaMinutes: s.etaMinutes,
                deliveryFeeKes: s.deliveryFeeKes,
                freeDeliveryThresholdKes: s.freeDeliveryThresholdKes,
                dietaryTags: s.dietaryTags,
                imageUrl: s.imageUrl,
                isFeatured: s.isFeatured,
                locationName: s.locationName,
                dealBanner: s.dealBanner,
                operator: s.operator || '',
                centralContact: s.centralContact || '',
                departmentsJson: s.departmentsJson || '[]',
              },
            });
        }

        const allStores = await db.select().from(stores);
        const slugToId = new Map(allStores.map((s) => [s.slug, s.id]));

        const branchRows = SEED_BRANCHES.flatMap((b) => {
          const storeId = slugToId.get(b.storeSlug);
          if (!storeId) return [];
          return [
            {
              storeId,
              name: b.name,
              region: b.region,
              address: b.address,
              hours: b.hours,
              featuresJson: JSON.stringify(b.features),
              isOpenLate: Boolean(b.isOpenLate),
              hasDriveThrough: Boolean(b.hasDriveThrough),
            },
          ];
        });

        for (const chunk of chunkArray(branchRows, 200)) {
          await db.insert(storeBranches).values(chunk);
        }

        const itemRows = SEED_MENU_ITEMS.flatMap((m) => {
          const storeId = slugToId.get(m.storeSlug);
          if (!storeId) return [];
          return [
            {
              storeId,
              canonicalSku: m.canonicalSku,
              name: m.name,
              description: m.description,
              priceKes: m.priceKes,
              unitLabel: m.unitLabel,
              categoryTag: m.categoryTag,
              dietaryTags: m.dietaryTags,
              spiceOptions: m.spiceOptions,
              addonsJson: m.addonsJson,
              calories: m.calories,
              isAvailable: m.isAvailable ?? m.priceKes > 0,
            },
          ];
        });

        for (const chunk of chunkArray(itemRows, 200)) {
          await db.insert(menuItems).values(chunk);
        }

        for (const chunk of chunkArray(SEED_PRICE_QUOTES, 200)) {
          await db.insert(priceQuotes).values(chunk);
        }
      }

      if (needsHistorySync && SEED_PRICE_HISTORY.length > 0) {
        await db.delete(priceHistory);
        for (const chunk of chunkArray(SEED_PRICE_HISTORY, 200)) {
          await db.insert(priceHistory).values(chunk);
        }
      }
    } catch (error) {
      console.error('Seed catalog check failed:', error);
      seedPromise = null;
    }
  })();

  return seedPromise;
}

export async function getFullCatalog() {
  if (!isSqlConfigured()) {
    return getFallbackCatalog();
  }
  try {
    await ensureCatalogSeeded();
    const [storeRows, branchRows, itemRows, quoteRows, historyRows] = await Promise.all([
      db.select().from(stores),
      db.select().from(storeBranches),
      db.select().from(menuItems),
      db.select().from(priceQuotes),
      db.select().from(priceHistory),
    ]);

    const branchesByStoreId = new Map<number, Array<{
      id: number;
      storeId: number;
      name: string;
      region: string;
      address: string;
      hours: string;
      features: string[];
      isOpenLate: boolean;
      hasDriveThrough: boolean;
    }>>();

    for (const b of branchRows) {
      const list = branchesByStoreId.get(b.storeId) || [];
      list.push({
        id: b.id,
        storeId: b.storeId,
        name: b.name,
        region: b.region,
        address: b.address,
        hours: b.hours,
        features: parseFeaturesJson(b.featuresJson),
        isOpenLate: b.isOpenLate,
        hasDriveThrough: b.hasDriveThrough,
      });
      branchesByStoreId.set(b.storeId, list);
    }

    const enrichedStores = storeRows.map((s) => ({
      ...s,
      branches: branchesByStoreId.get(s.id) || [],
    }));

    return {
      stores: enrichedStores,
      menuItems: itemRows,
      priceQuotes: quoteRows,
      priceHistory: historyRows,
      source: 'cloudsql',
    };
  } catch (error) {
    console.error('Catalog query failed, serving offline catalog:', error);
    return getFallbackCatalog();
  }
}

export function getFallbackCatalog() {
  const storeRowsBase = SEED_STORES.map((s, idx) => ({
    id: idx + 1,
    ...s,
  }));
  const slugToId = new Map(storeRowsBase.map((s) => [s.slug, s.id]));

  const branchesByStoreId = new Map<number, Array<{
    id: number;
    storeId: number;
    name: string;
    region: string;
    address: string;
    hours: string;
    features: string[];
    isOpenLate: boolean;
    hasDriveThrough: boolean;
  }>>();

  SEED_BRANCHES.forEach((b, idx) => {
    const storeId = slugToId.get(b.storeSlug);
    if (!storeId) return;
    const list = branchesByStoreId.get(storeId) || [];
    list.push({
      id: idx + 1,
      storeId,
      name: b.name,
      region: b.region,
      address: b.address,
      hours: b.hours,
      features: b.features,
      isOpenLate: Boolean(b.isOpenLate),
      hasDriveThrough: Boolean(b.hasDriveThrough),
    });
    branchesByStoreId.set(storeId, list);
  });

  const storeRows = storeRowsBase.map((s) => ({
    ...s,
    branches: branchesByStoreId.get(s.id) || [],
  }));

  const itemRows = SEED_MENU_ITEMS.map((m, idx) => ({
    id: idx + 1,
    storeId: slugToId.get(m.storeSlug) ?? 1,
    canonicalSku: m.canonicalSku,
    name: m.name,
    description: m.description,
    priceKes: m.priceKes,
    unitLabel: m.unitLabel,
    categoryTag: m.categoryTag,
    dietaryTags: m.dietaryTags,
    spiceOptions: m.spiceOptions,
    addonsJson: m.addonsJson,
    calories: m.calories,
    isAvailable: m.isAvailable ?? m.priceKes > 0,
  }));
  const quoteRows = SEED_PRICE_QUOTES.map((q, idx) => ({
    id: idx + 1,
    ...q,
    capturedAt: new Date().toISOString(),
  }));
  const historyRows = SEED_PRICE_HISTORY.map((h, idx) => ({
    id: idx + 1,
    ...h,
  }));
  return {
    stores: storeRows,
    menuItems: itemRows,
    priceQuotes: quoteRows,
    priceHistory: historyRows,
    source: 'local-cache',
  };
}

const ALLOWED_TABLES = new Set([
  'stores',
  'store_branches',
  'menu_items',
  'price_quotes',
  'price_history',
]);
const DISALLOWED_SQL_KEYWORDS =
  /\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|exec|execute|union|into|copy|pg_sleep|pg_read_file|pg_catalog|information_schema)\b/i;

export function validateReadOnlySelectSql(rawSql: string): { valid: boolean; cleanSql: string; reason?: string } {
  const cleanSql = rawSql
    .replace(/```sql/gi, '')
    .replace(/```/g, '')
    .trim()
    .replace(/;+$/, '')
    .trim();

  if (!cleanSql) {
    return { valid: false, cleanSql: '', reason: 'Empty SQL statement.' };
  }
  if (cleanSql.includes(';') || cleanSql.includes('--') || cleanSql.includes('/*')) {
    return { valid: false, cleanSql, reason: 'Multiple statements or comments are not permitted.' };
  }
  if (!/^select\b/i.test(cleanSql)) {
    return { valid: false, cleanSql, reason: 'Only SELECT queries are permitted.' };
  }
  if (DISALLOWED_SQL_KEYWORDS.test(cleanSql)) {
    return { valid: false, cleanSql, reason: 'Disallowed SQL keyword detected.' };
  }

  // Ensure referenced FROM/JOIN tables are strictly in ALLOWED_TABLES
  const tableRefs = [...cleanSql.matchAll(/\b(?:from|join)\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi)].map(
    (m) => m[1].toLowerCase()
  );
  if (tableRefs.length === 0 || tableRefs.some((t) => !ALLOWED_TABLES.has(t))) {
    return {
      valid: false,
      cleanSql,
      reason: 'Query may only reference stores, store_branches, menu_items, price_quotes, or price_history.',
    };
  }

  const finalSql = /\blimit\b/i.test(cleanSql) ? cleanSql : `${cleanSql} LIMIT 25`;
  return { valid: true, cleanSql: finalSql };
}

export async function runValidatedReadOnlySql(sqlText: string) {
  const check = validateReadOnlySelectSql(sqlText);
  if (!check.valid) {
    throw new Error(check.reason || 'Invalid read-only SQL query');
  }
  if (!isSqlConfigured()) {
    throw new Error('Cloud SQL not configured in this environment.');
  }
  await ensureCatalogSeeded();
  try {
    const res = await pool.query(check.cleanSql);
    return { rows: res.rows, sql: check.cleanSql };
  } catch (error) {
    console.error('Validated read-only SQL failed:', error);
    throw new Error('SQL execution failed.', { cause: error });
  }
}

export async function createOrderRecord(payload: {
  orderCode: string;
  userUid: string;
  storeId: number;
  storeName: string;
  itemsJson: string;
  subtotalKes: number;
  deliveryFeeKes: number;
  discountKes: number;
  tipKes: number;
  totalKes: number;
  fulfillmentType: string;
  paymentMethod: string;
  promoCode: string;
  etaMinutes: number;
}) {
  if (!isSqlConfigured()) {
    return {
      id: Date.now(),
      ...payload,
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    };
  }
  try {
    const [inserted] = await db
      .insert(orders)
      .values({
        orderCode: payload.orderCode,
        userUid: payload.userUid,
        storeId: payload.storeId,
        storeName: payload.storeName,
        itemsJson: payload.itemsJson,
        subtotalKes: payload.subtotalKes,
        deliveryFeeKes: payload.deliveryFeeKes,
        discountKes: payload.discountKes,
        tipKes: payload.tipKes,
        totalKes: payload.totalKes,
        fulfillmentType: payload.fulfillmentType,
        paymentMethod: payload.paymentMethod,
        promoCode: payload.promoCode,
        status: 'confirmed',
        etaMinutes: payload.etaMinutes,
      })
      .returning();
    return inserted;
  } catch (error) {
    console.error('Create order failed:', error);
    throw new Error('Unable to record order.', { cause: error });
  }
}

export async function getUserOrders(userUid: string) {
  if (!isSqlConfigured()) return [];
  try {
    return await db
      .select()
      .from(orders)
      .where(eq(orders.userUid, userUid))
      .orderBy(desc(orders.createdAt));
  } catch (error) {
    console.error('Fetch user orders failed:', error);
    throw new Error('Unable to fetch order history.', { cause: error });
  }
}

export async function updateOrderStatus(orderCode: string, status: string) {
  if (!isSqlConfigured()) return;
  try {
    await db.update(orders).set({ status }).where(eq(orders.orderCode, orderCode));
  } catch (error) {
    console.error('Update order status failed:', error);
  }
}
