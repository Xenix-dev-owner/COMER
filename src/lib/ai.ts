import { GoogleGenAI } from '@google/genai';
import net from 'node:net';

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const PRIVATE_HOSTNAME_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^fc/i,
  /^fd/i,
  /\.local$/i,
  /\.internal$/i,
];

export function validateColabTunnelUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid Colab tunnel URL format.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Colab tunnel URL must use HTTPS.');
  }

  const host = parsed.hostname.toLowerCase();
  if (net.isIP(host) !== 0) {
    throw new Error('Direct IP addresses are not permitted for Colab tunnel URLs.');
  }
  if (PRIVATE_HOSTNAME_PATTERNS.some((re) => re.test(host))) {
    throw new Error('Private or loopback hosts are not permitted.');
  }
  // Allow trycloudflare.com tunnels or ngrok / public HTTPS endpoints
  return parsed.origin;
}

export async function callColabOllamaChat(
  colabUrl: string,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  model = 'qwen3:8b'
): Promise<string> {
  const safeOrigin = validateColabTunnelUrl(colabUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(`${safeOrigin}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        messages,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Colab Ollama returned HTTP ${response.status}`);
    }
    const json = (await response.json()) as { message?: { content?: string } };
    return json.message?.content?.trim() ?? '';
  } finally {
    clearTimeout(timeout);
  }
}

export async function callColabEmbeddings(colabUrl: string, input: string): Promise<number[] | null> {
  try {
    const safeOrigin = validateColabTunnelUrl(colabUrl);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(`${safeOrigin}/api/embeddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'nomic-embed-text',
          prompt: input,
        }),
        signal: controller.signal,
      });
      if (!response.ok) return null;
      const json = (await response.json()) as { embedding?: number[] };
      return Array.isArray(json.embedding) ? json.embedding : null;
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return null;
  }
}
