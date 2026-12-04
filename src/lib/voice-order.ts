import type { MenuItem, Store } from '../types/kula';

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

export interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

export interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((ev: Event) => void) | null;
  onend: ((ev: Event) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export async function ensureMicrophonePermission(): Promise<{
  granted: boolean;
  alreadyGranted: boolean;
  error?: string;
}> {
  if (typeof navigator === 'undefined') {
    return { granted: false, alreadyGranted: false, error: 'Navigator unavailable.' };
  }

  try {
    if (navigator.permissions?.query) {
      const status = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      if (status.state === 'granted') {
        return { granted: true, alreadyGranted: true };
      }
      if (status.state === 'denied') {
        return {
          granted: false,
          alreadyGranted: false,
          error: 'Microphone access is blocked in your browser settings. Please allow microphone access and try again.',
        };
      }
    }
  } catch {
    // Permissions API for microphone is not supported on all browsers; fall back to getUserMedia
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    return { granted: true, alreadyGranted: false };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // Release hardware stream immediately so Web Speech API can claim the mic cleanly
    stream.getTracks().forEach((t) => t.stop());
    return { granted: true, alreadyGranted: false };
  } catch {
    return {
      granted: false,
      alreadyGranted: false,
      error: 'Microphone permission is required for Voice Order.',
    };
  }
}

export interface ParsedVoiceOrderItem {
  id: string;
  menuItem: MenuItem;
  store: Store;
  quantity: number;
  clause: string;
  confidence: number;
}

export interface VoiceOrderParseResult {
  items: ParsedVoiceOrderItem[];
  unmatchedClauses: string[];
}

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  couple: 2,
  pair: 2,
  dozen: 12,
};

const STORE_ALIASES: Array<{ keywords: string[]; slug: string }> = [
  { keywords: ['galitos', "galito's", 'galito'], slug: 'galitos' },
  { keywords: ['kfc'], slug: 'kfc-kenya' },
  { keywords: ['chicken inn'], slug: 'chicken-inn' },
  { keywords: ['swahili plate', 'swahili'], slug: 'swahili-plate' },
  { keywords: ['java house', 'java'], slug: 'java-house' },
  { keywords: ['artcaffe', 'art cafe'], slug: 'artcaffe' },
  { keywords: ['pizza inn'], slug: 'pizza-inn' },
  { keywords: ['debonairs', 'debonair'], slug: 'debonairs-pizza' },
  { keywords: ['burger king'], slug: 'burger-king-kenya' },
  { keywords: ['cafe javas', "cj's", 'cjs', 'cj'], slug: 'cjs-restaurant' },
  { keywords: ['carrefour'], slug: 'carrefour-kenya' },
  { keywords: ['naivas'], slug: 'naivas-supermarket' },
  { keywords: ['quickmart', 'quick mart'], slug: 'quickmart-supermarket' },
  { keywords: ['chandarana', 'foodplus'], slug: 'chandarana-foodplus' },
  { keywords: ['cleanshelf', 'clean shelf'], slug: 'cleanshelf-supermarket' },
  { keywords: ['goodlife'], slug: 'goodlife-pharmacy' },
  { keywords: ['haltons', 'halton'], slug: 'haltons-pharmacy' },
  { keywords: ['shell select', 'shell'], slug: 'shell-select' },
  { keywords: ['greenspoon', 'green spoon'], slug: 'greenspoon-kenya' },
  { keywords: ['healthy u'], slug: 'healthy-u' },
  { keywords: ['zucchini'], slug: 'zucchini-greengrocers' },
  { keywords: ['bbrood', 'b brood'], slug: 'bbrood-kenya' },
  { keywords: ['nairobi street kitchen', 'street kitchen', 'nsk'], slug: 'nairobi-street-kitchen' },
  { keywords: ['kebabish'], slug: 'kebabish-grill' },
  { keywords: ['big square'], slug: 'big-square' },
  { keywords: ['ocean basket'], slug: 'ocean-basket' },
  { keywords: ['oaks and corks', 'oaks & corks', 'oaks'], slug: 'oaks-and-corks' },
  { keywords: ['lintons', 'linton'], slug: 'lintons-toiletries' },
];

const SYNONYMS: Record<string, string[]> = {
  fries: ['chips'],
  chips: ['fries', 'crisps'],
  crisps: ['chips', 'pringles', 'tropical'],
  soda: ['pepsi', 'coke', 'coca-cola', 'drink'],
  coke: ['coca-cola', 'soda'],
  cola: ['coca-cola'],
  pilaf: ['pilau'],
  biriani: ['biryani'],
  maize: ['unga', 'jogoo'],
  unga: ['maize', 'jogoo'],
  flour: ['unga', 'jogoo'],
  avo: ['avocado', 'avocados'],
  avocado: ['avocados', 'hass'],
  coffee: ['cappuccino', 'espresso', 'flat white', 'pour-over', 'latte'],
  painkiller: ['panadol'],
  headache: ['panadol'],
  hydration: ['electrolyte'],
  electrolytes: ['electrolyte'],
  water: ['dasani', 'keringet', 'mineral'],
  bread: ['loaf', 'supa loaf', 'sourdough'],
  sourdough: ['levain', 'loaf', 'bread'],
  juice: ['mango', 'passionfruit', 'cold-pressed'],
  energy: ['red bull'],
  chocolate: ['cadbury', 'dairy milk'],
  nuts: ['cashews', 'trail mix', 'almonds'],
  toothpaste: ['colgate', 'sensodyne', 'oral'],
  shower: ['body wash'],
  soap: ['dove', 'body wash', 'bath'],
  deodorant: ['nivea', 'antiperspirant', 'spray'],
  toilet: ['tissue', 'velvex', 'bamboo'],
  tissue: ['velvex', 'toilet'],
  detergent: ['omo', 'ariel', 'washing', 'laundry'],
  laundry: ['omo', 'ariel', 'detergent'],
  wipes: ['huggies', 'dettol'],
  sanitizer: ['dettol'],
  milkshake: ['shake', 'oreo', 'krusher'],
  shake: ['milkshake', 'oreo'],
  tacos: ['birria'],
  ramen: ['noodles', 'tonkotsu', 'katsu'],
  naan: ['butter chicken', 'tandoori'],
  seafood: ['prawns', 'calamari', 'fish', 'sushi'],
  peri: ['peri-peri'],
  zinger: ['kfc', 'spicy'],
  whopper: ['burger king', 'beef'],
};

const STOP_WORDS = new Set([
  'add',
  'order',
  'get',
  'give',
  'me',
  'please',
  'pls',
  'want',
  'like',
  'would',
  'buy',
  'put',
  'cart',
  'basket',
  'into',
  'to',
  'my',
  'the',
  'of',
  'for',
  'with',
  'from',
  'at',
  'some',
  'and',
  'also',
  'then',
  'plus',
]);

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(raw: string): string[] {
  return normalizeText(raw)
    .split(/\s+/)
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t));
}

function detectStoreSlug(clause: string): string | null {
  const norm = normalizeText(clause);
  for (const entry of STORE_ALIASES) {
    for (const kw of entry.keywords) {
      const kwNorm = normalizeText(kw);
      const regex = new RegExp(`\\b${kwNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
      if (regex.test(norm)) {
        return entry.slug;
      }
    }
  }
  return null;
}

function extractQuantity(clause: string): { quantity: number; remainder: string } {
  let working = normalizeText(clause);
  // Strip conversational lead-in verbs
  working = working.replace(
    /^(?:can i get|could i get|i would like|id like|i want|please add|please order|add|order|get me|give me|bring me|get|grab|put|buy)\s+/i,
    ''
  );

  // Match numeric quantity ONLY when NOT immediately attached to product size/unit (2L, 2kg, 8pc, 400g, 15 eggs/tray)
  const numMatch = working.match(
    /^(\d{1,2})\s*(?:x\s+)?(?!(?:l|liter|litre|liters|litres|kg|g|ml|pc|pcs|piece|pieces|pack|pk|tray)\b)(.+)$/i
  );
  if (numMatch) {
    const qty = Math.max(1, Math.min(20, Number(numMatch[1])));
    // Avoid mistaking "2 piecer" or "8 piece" for quantity
    if (!/^(?:piecer|pc|pcs)\b/i.test(numMatch[2].trim())) {
      return { quantity: qty, remainder: numMatch[2].trim() };
    }
  }

  // Spoken word quantities
  const wordMatch = working.match(
    /^(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|couple of|pair of|dozen)\s+(.+)$/i
  );
  if (wordMatch) {
    const key = wordMatch[1].replace(/\s+of$/i, '').toLowerCase();
    const qty = NUMBER_WORDS[key] || 1;
    if (!/^(?:piecer|pc|pcs)\b/i.test(wordMatch[2].trim())) {
      return { quantity: qty, remainder: wordMatch[2].trim() };
    }
  }

  return { quantity: 1, remainder: working };
}

function scoreMenuItem(
  clauseRemainder: string,
  preferredStoreSlug: string | null,
  item: MenuItem,
  store: Store | undefined
): number {
  if (!store || !item.isAvailable) return -1;

  const rawTokens = tokenize(clauseRemainder);
  // Remove store words from tokens so store preference doesn't bias against item tokens
  const storeTokens = new Set(tokenize(store.name));
  const queryTokens = rawTokens.filter((t) => !storeTokens.has(t) || rawTokens.length <= 1);
  if (queryTokens.length === 0) return -1;

  const itemNameNorm = normalizeText(item.name);
  const itemHay = normalizeText(
    `${item.name} ${item.categoryTag} ${item.description} ${item.unitLabel}`
  );

  let matchedTokenCount = 0;
  let score = 0;

  for (const tok of queryTokens) {
    const candidates = [tok, ...(SYNONYMS[tok] || [])];
    // Handle simple plural/singular stripping
    if (tok.endsWith('s') && tok.length > 3) {
      candidates.push(tok.slice(0, -1));
    } else if (tok.length > 2) {
      candidates.push(`${tok}s`);
    }

    let bestTokScore = 0;
    for (const c of candidates) {
      if (itemNameNorm.includes(c)) {
        bestTokScore = Math.max(bestTokScore, c === tok ? 14 : 10);
      } else if (itemHay.includes(c)) {
        bestTokScore = Math.max(bestTokScore, c === tok ? 7 : 5);
      }
    }
    if (bestTokScore > 0) {
      matchedTokenCount += 1;
      score += bestTokScore;
    }
  }

  if (matchedTokenCount === 0) return -1;

  // Coverage bonus: rewarding matching higher share of spoken words
  const coverage = matchedTokenCount / queryTokens.length;
  score += coverage * 18;

  // Store preference boost
  if (preferredStoreSlug) {
    if (store.slug === preferredStoreSlug) {
      score += 36;
    } else {
      score -= 12;
    }
  }

  return score;
}

function findBestMatchForClause(
  clause: string,
  menuItems: MenuItem[],
  storeById: Map<number, Store>,
  fallbackStoreSlug: string | null
): { item: MenuItem; store: Store; quantity: number; confidence: number } | null {
  const { quantity, remainder } = extractQuantity(clause);
  const localStoreSlug = detectStoreSlug(clause) || fallbackStoreSlug;

  let best: { item: MenuItem; store: Store; score: number } | null = null;
  for (const item of menuItems) {
    const store = storeById.get(item.storeId);
    if (!store) continue;
    const score = scoreMenuItem(remainder, localStoreSlug, item, store);
    if (score > 14 && (!best || score > best.score)) {
      best = { item, store, score };
    }
  }

  if (!best) return null;
  return {
    item: best.item,
    store: best.store,
    quantity,
    confidence: Math.min(0.99, Number((best.score / 65).toFixed(2))),
  };
}

export function parseVoiceOrderTranscript(
  transcript: string,
  menuItems: MenuItem[],
  stores: Store[]
): VoiceOrderParseResult {
  const clean = transcript.trim();
  if (!clean || menuItems.length === 0 || stores.length === 0) {
    return { items: [], unmatchedClauses: [] };
  }

  const storeById = new Map(stores.map((s) => [s.id, s]));
  const globalStoreSlug = detectStoreSlug(clean);

  // Split multi-item utterances carefully on commas, "and", "plus", "then"
  const rawParts = clean
    .split(/\s*(?:,|\band\b|\bplus\b|\bthen\b|&)\s*/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  // Re-merge fragments when a connector belonged inside a single dish name (e.g. "Wings & Chips")
  const mergedClauses: string[] = [];
  for (const part of rawParts) {
    if (mergedClauses.length === 0) {
      mergedClauses.push(part);
      continue;
    }
    const prev = mergedClauses[mergedClauses.length - 1];
    const prevMatch = findBestMatchForClause(prev, menuItems, storeById, globalStoreSlug);
    const partMatch = findBestMatchForClause(part, menuItems, storeById, globalStoreSlug);

    // If the right-hand part doesn't look like its own item (e.g. "fries", "chips", "soda", "chapati"), merge back
    const isSideWordOnly =
      /^(?:fries|chips|soda|pepsi|coke|drink|rice|ugali|coleslaw)$/i.test(normalizeText(part));
    if (!partMatch || isSideWordOnly || !prevMatch) {
      mergedClauses[mergedClauses.length - 1] = `${prev} ${part}`;
    } else {
      mergedClauses.push(part);
    }
  }

  const matchedMap = new Map<string, ParsedVoiceOrderItem>();
  const unmatchedClauses: string[] = [];

  for (const clause of mergedClauses) {
    const hit = findBestMatchForClause(clause, menuItems, storeById, globalStoreSlug);
    if (!hit) {
      unmatchedClauses.push(clause);
      continue;
    }
    const key = `${hit.store.id}::${hit.item.id}`;
    const existing = matchedMap.get(key);
    if (existing) {
      existing.quantity = Math.min(20, existing.quantity + hit.quantity);
      existing.clause = `${existing.clause}, ${clause}`;
    } else {
      matchedMap.set(key, {
        id: key,
        menuItem: hit.item,
        store: hit.store,
        quantity: hit.quantity,
        clause,
        confidence: hit.confidence,
      });
    }
  }

  return {
    items: Array.from(matchedMap.values()),
    unmatchedClauses,
  };
}
