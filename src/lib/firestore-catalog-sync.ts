import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import { SEED_BRANCHES, SEED_MENU_ITEMS, SEED_STORES } from '../db/seed-data.ts';
import type { SeedMenuItem, SeedStore, SeedStoreBranch } from '../db/seed-types.ts';

export const TARGET_CORE_STORE_SLUGS = [
  'kfc-kenya',
  'cjs-restaurant',
  'galitos',
  'pizza-inn',
  'dominos-pizza',
  'creamy-inn',
  'naivas-supermarket',
  'carrefour-kenya',
  'quickmart-supermarket',
] as const;

const STORE_ALIAS_MAP: Record<string, string> = {
  kfc: 'kfc-kenya',
  'kfc-kenya': 'kfc-kenya',
  'kfc kenya': 'kfc-kenya',
  cj: 'cjs-restaurant',
  cjs: 'cjs-restaurant',
  "cj's": 'cjs-restaurant',
  'cafe javas': 'cjs-restaurant',
  'cjs-restaurant': 'cjs-restaurant',
  galito: 'galitos',
  galitos: 'galitos',
  "galito's": 'galitos',
  'pizza inn': 'pizza-inn',
  'pizza-inn': 'pizza-inn',
  dominos: 'dominos-pizza',
  "domino's": 'dominos-pizza',
  'dominos-pizza': 'dominos-pizza',
  "domino's pizza": 'dominos-pizza',
  "domino's pizza kenya": 'dominos-pizza',
  'creamy inn': 'creamy-inn',
  'creamy-inn': 'creamy-inn',
  'creamy inn kenya': 'creamy-inn',
  naivas: 'naivas-supermarket',
  'naivas supermarket': 'naivas-supermarket',
  'naivas-supermarket': 'naivas-supermarket',
  carrefour: 'carrefour-kenya',
  'carrefour kenya': 'carrefour-kenya',
  'carrefour-kenya': 'carrefour-kenya',
  quickmart: 'quickmart-supermarket',
  'quickmart supermarket': 'quickmart-supermarket',
  'quickmart-supermarket': 'quickmart-supermarket',
};

export interface NormalizedAddon {
  name: string;
  priceKes: number;
  priceFormatted: string;
  currency: 'KES';
}

export interface StoreCategorySummary {
  categoryTag: string;
  categorySlug: string;
  order: number;
  itemCount: number;
  minPriceKes: number;
  maxPriceKes: number;
  minPriceFormatted: string;
  maxPriceFormatted: string;
  currency: 'KES';
}

export interface FirestoreStoreDocument {
  slug: string;
  name: string;
  category: 'restaurant' | 'supermarket' | 'pharmacy' | 'essentials';
  cuisineOrAisle: string;
  rating: number;
  reviewCount: number;
  etaMinutes: number;
  currency: 'KES';
  deliveryFeeKes: number;
  deliveryFeeDisplay: string;
  freeDeliveryThresholdKes: number;
  freeDeliveryThresholdDisplay: string;
  dietaryTags: string[];
  imageUrl: string;
  isFeatured: boolean;
  locationName: string;
  dealBanner: string;
  operator: string;
  centralContact: string;
  departments: string[];
  branches: Array<{
    name: string;
    region: string;
    address: string;
    hours: string;
    features: string[];
    isOpenLate: boolean;
    hasDriveThrough: boolean;
  }>;
  menuCategories: StoreCategorySummary[];
  menuItemCount: number;
}

export interface FirestoreMenuItemDocument {
  itemId: string;
  storeSlug: string;
  storeName: string;
  canonicalSku: string;
  name: string;
  description: string;
  categoryTag: string;
  categorySlug: string;
  categoryOrder: number;
  currency: 'KES';
  priceKes: number;
  priceFormatted: string;
  unitLabel: string;
  dietaryTags: string[];
  spiceOptions: string[];
  addons: NormalizedAddon[];
  calories: number;
  isAvailable: boolean;
}

export interface CatalogMigrationBundle {
  stores: FirestoreStoreDocument[];
  menuItems: FirestoreMenuItemDocument[];
  groupedByStore: Array<{
    storeSlug: string;
    storeName: string;
    branchCount: number;
    menuItemCount: number;
    categories: StoreCategorySummary[];
  }>;
  summary: {
    storeCount: number;
    menuItemCount: number;
    categoryGroupCount: number;
    currency: 'KES';
    targetProjectId: string;
    targetDatabaseId: string;
  };
}

export interface CustomMenuOverrideInput {
  stores?: Partial<SeedStore>[];
  branches?: SeedStoreBranch[];
  menuItems?: Array<
    Partial<SeedMenuItem> & {
      storeSlug: string;
      name: string;
      priceKes?: number;
      price?: number;
      categoryTag?: string;
      category?: string;
    }
  >;
}

export function formatKes(amount: unknown): string {
  const num = parseKesPrice(amount);
  return `KES ${num.toLocaleString('en-KE')}`;
}

export function parseKesPrice(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(500000, Math.max(0, Math.round(raw)));
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/kes|ksh|,|\s+/gi, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) {
      return Math.min(500000, Math.max(0, Math.round(parsed)));
    }
  }
  return 0;
}

export function sanitizeId(raw: string, maxLength = 128): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return (cleaned || 'item').slice(0, maxLength);
}

export function slugifyCategory(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return (cleaned || 'general').slice(0, 100);
}

function truncateText(raw: string | undefined | null, maxLen: number, fallback = ''): string {
  const value = String(raw ?? fallback).trim();
  return value.length > maxLen ? value.slice(0, maxLen) : value;
}

function splitCsvBounded(raw: string | string[] | undefined | null, maxItems = 20, maxItemLen = 60): string[] {
  const parts = Array.isArray(raw)
    ? raw.map((s) => String(s).trim())
    : String(raw || '')
        .split(',')
        .map((s) => s.trim());
  const unique: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    const clipped = part.slice(0, maxItemLen);
    if (!unique.includes(clipped)) unique.push(clipped);
    if (unique.length >= maxItems) break;
  }
  return unique;
}

function parseDepartments(rawJson: string | undefined, categories: StoreCategorySummary[]): string[] {
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        const list = parsed
          .map((d) => truncateText(String(d), 80))
          .filter(Boolean)
          .slice(0, 30);
        if (list.length > 0) return list;
      }
    } catch {
      // Fallback to category names below
    }
  }
  return categories.map((c) => truncateText(c.categoryTag, 80)).slice(0, 30);
}

function parseAddons(rawJson: string | undefined): NormalizedAddon[] {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const results: NormalizedAddon[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as { name?: unknown; priceKes?: unknown; price?: unknown };
      const name = truncateText(String(obj.name || ''), 80);
      if (!name) continue;
      const priceKes = parseKesPrice(obj.priceKes ?? obj.price ?? 0);
      results.push({
        name,
        priceKes,
        priceFormatted: formatKes(priceKes),
        currency: 'KES',
      });
      if (results.length >= 25) break;
    }
    return results;
  } catch {
    return [];
  }
}

export function resolveStoreSlugs(requested?: string[], includeAllStores = false): string[] {
  if (includeAllStores) {
    return SEED_STORES.map((s) => s.slug);
  }
  if (!requested || requested.length === 0) {
    return [...TARGET_CORE_STORE_SLUGS];
  }
  const available = new Set(SEED_STORES.map((s) => s.slug));
  const resolved: string[] = [];
  for (const raw of requested) {
    const key = raw.trim().toLowerCase();
    const mapped = STORE_ALIAS_MAP[key] || sanitizeId(key, 80);
    if (available.has(mapped) && !resolved.includes(mapped)) {
      resolved.push(mapped);
    }
  }
  return resolved;
}

export function buildCatalogMigrationBundle(options?: {
  storeSlugs?: string[];
  includeAllStores?: boolean;
  customOverride?: CustomMenuOverrideInput;
}): CatalogMigrationBundle {
  const includeAllStores = Boolean(options?.includeAllStores);
  const selectedSlugs = new Set(resolveStoreSlugs(options?.storeSlugs, includeAllStores));

  const mergedStoresMap = new Map<string, SeedStore>(
    SEED_STORES.map((s) => [s.slug, { ...s }])
  );

  if (options?.customOverride?.stores) {
    for (const customStore of options.customOverride.stores) {
      const slug = sanitizeId(String(customStore.slug || customStore.name || ''), 80).toLowerCase();
      if (!slug) continue;
      const existing = mergedStoresMap.get(slug);
      mergedStoresMap.set(slug, {
        slug,
        name: customStore.name || existing?.name || slug,
        category: customStore.category || existing?.category || 'restaurant',
        cuisineOrAisle: customStore.cuisineOrAisle || existing?.cuisineOrAisle || 'Nairobi Merchant',
        rating: typeof customStore.rating === 'number' ? customStore.rating : existing?.rating ?? 4.7,
        reviewCount: typeof customStore.reviewCount === 'number' ? customStore.reviewCount : existing?.reviewCount ?? 100,
        etaMinutes: typeof customStore.etaMinutes === 'number' ? customStore.etaMinutes : existing?.etaMinutes ?? 25,
        deliveryFeeKes: parseKesPrice(customStore.deliveryFeeKes ?? existing?.deliveryFeeKes ?? 100),
        freeDeliveryThresholdKes: parseKesPrice(
          customStore.freeDeliveryThresholdKes ?? existing?.freeDeliveryThresholdKes ?? 1500
        ),
        dietaryTags: customStore.dietaryTags ?? existing?.dietaryTags ?? 'Halal',
        imageUrl: customStore.imageUrl || existing?.imageUrl || '/backgrounds/default-store.svg',
        isFeatured: customStore.isFeatured ?? existing?.isFeatured ?? false,
        locationName: customStore.locationName || existing?.locationName || 'Nairobi, Kenya',
        dealBanner: customStore.dealBanner ?? existing?.dealBanner ?? '',
        operator: customStore.operator ?? existing?.operator ?? '',
        centralContact: customStore.centralContact ?? existing?.centralContact ?? '',
        departmentsJson: customStore.departmentsJson ?? existing?.departmentsJson,
      });
      selectedSlugs.add(slug);
    }
  }

  const allBranches = [...SEED_BRANCHES, ...(options?.customOverride?.branches || [])];
  const branchesByStore = new Map<string, SeedStoreBranch[]>();
  for (const branch of allBranches) {
    const storeSlug = STORE_ALIAS_MAP[branch.storeSlug.toLowerCase()] || branch.storeSlug;
    if (!selectedSlugs.has(storeSlug)) continue;
    const list = branchesByStore.get(storeSlug) || [];
    list.push(branch);
    branchesByStore.set(storeSlug, list);
  }

  const overrideItems: SeedMenuItem[] = (options?.customOverride?.menuItems || []).map((item, idx) => {
    const storeSlug =
      STORE_ALIAS_MAP[item.storeSlug.toLowerCase()] || sanitizeId(item.storeSlug, 80).toLowerCase();
    const categoryTag = truncateText(item.categoryTag || item.category || 'Popular Menu', 100);
    const skuBase = item.canonicalSku || `SKU-${storeSlug.toUpperCase()}-${idx + 1}`;
    return {
      storeSlug,
      canonicalSku: truncateText(skuBase, 96),
      name: truncateText(item.name, 180),
      description: truncateText(item.description || item.name, 600),
      priceKes: parseKesPrice(item.priceKes ?? item.price ?? 0),
      unitLabel: truncateText(item.unitLabel || '1 item', 80),
      categoryTag,
      dietaryTags: item.dietaryTags || 'Halal',
      spiceOptions: item.spiceOptions || '',
      addonsJson: item.addonsJson || '[]',
      calories: Math.min(20000, Math.max(0, Math.round(Number(item.calories || 450)))),
    };
  });

  const mergedItemsMap = new Map<string, SeedMenuItem>();
  for (const item of [...SEED_MENU_ITEMS, ...overrideItems]) {
    if (!selectedSlugs.has(item.storeSlug)) continue;
    const itemId = sanitizeId(`${item.storeSlug}__${item.canonicalSku.toLowerCase()}`, 128);
    mergedItemsMap.set(itemId, item);
  }

  const itemsByStore = new Map<string, Array<{ itemId: string; raw: SeedMenuItem }>>();
  for (const [itemId, raw] of mergedItemsMap.entries()) {
    const list = itemsByStore.get(raw.storeSlug) || [];
    list.push({ itemId, raw });
    itemsByStore.set(raw.storeSlug, list);
  }

  const storeDocs: FirestoreStoreDocument[] = [];
  const menuItemDocs: FirestoreMenuItemDocument[] = [];
  const groupedByStore: CatalogMigrationBundle['groupedByStore'] = [];
  let totalCategoryGroups = 0;

  for (const slug of selectedSlugs) {
    const seedStore = mergedStoresMap.get(slug);
    if (!seedStore) continue;

    const rawStoreItems = itemsByStore.get(slug) || [];

    // Category-based grouping preserving natural menu section appearance order
    const categoryBuckets = new Map<
      string,
      {
        categoryTag: string;
        categorySlug: string;
        order: number;
        items: Array<{ itemId: string; raw: SeedMenuItem }>;
      }
    >();

    for (const entry of rawStoreItems) {
      const categoryTag = truncateText(entry.raw.categoryTag || 'General Menu', 100);
      const categorySlug = slugifyCategory(categoryTag);
      const existingBucket = categoryBuckets.get(categorySlug);
      if (existingBucket) {
        existingBucket.items.push(entry);
      } else {
        categoryBuckets.set(categorySlug, {
          categoryTag,
          categorySlug,
          order: categoryBuckets.size,
          items: [entry],
        });
      }
    }

    const menuCategories: StoreCategorySummary[] = [];
    let categoryRank = 0;

    for (const bucket of categoryBuckets.values()) {
      if (menuCategories.length >= 40) break;
      const prices = bucket.items.map((x) => parseKesPrice(x.raw.priceKes));
      const positivePrices = prices.filter((p) => p > 0);
      const minPriceKes = positivePrices.length ? Math.min(...positivePrices) : 0;
      const maxPriceKes = prices.length ? Math.max(...prices) : 0;

      menuCategories.push({
        categoryTag: bucket.categoryTag,
        categorySlug: bucket.categorySlug,
        order: bucket.order,
        itemCount: bucket.items.length,
        minPriceKes,
        maxPriceKes,
        minPriceFormatted: formatKes(minPriceKes),
        maxPriceFormatted: formatKes(maxPriceKes),
        currency: 'KES',
      });

      for (const entry of bucket.items) {
        const priceKes = parseKesPrice(entry.raw.priceKes);
        menuItemDocs.push({
          itemId: entry.itemId,
          storeSlug: slug,
          storeName: truncateText(seedStore.name, 120),
          canonicalSku: truncateText(entry.raw.canonicalSku, 96),
          name: truncateText(entry.raw.name, 180),
          description: truncateText(entry.raw.description, 600),
          categoryTag: bucket.categoryTag,
          categorySlug: bucket.categorySlug,
          categoryOrder: Math.min(1000, categoryRank),
          currency: 'KES',
          priceKes,
          priceFormatted: formatKes(priceKes),
          unitLabel: truncateText(entry.raw.unitLabel || '1 item', 80),
          dietaryTags: splitCsvBounded(entry.raw.dietaryTags, 20, 60),
          spiceOptions: splitCsvBounded(entry.raw.spiceOptions, 20, 60),
          addons: parseAddons(entry.raw.addonsJson),
          calories: Math.min(20000, Math.max(0, Math.round(Number(entry.raw.calories || 0)))),
          isAvailable: entry.raw.isAvailable ?? priceKes > 0,
        });
        categoryRank += 1;
      }
    }

    totalCategoryGroups += menuCategories.length;

    const deliveryFeeKes = Math.min(20000, parseKesPrice(seedStore.deliveryFeeKes));
    const freeDeliveryThresholdKes = Math.min(100000, parseKesPrice(seedStore.freeDeliveryThresholdKes));
    const storeBranches = (branchesByStore.get(slug) || []).slice(0, 40).map((b) => ({
      name: truncateText(b.name, 120),
      region: truncateText(b.region, 80),
      address: truncateText(b.address, 200),
      hours: truncateText(b.hours, 80),
      features: (b.features || []).map((f) => truncateText(f, 50)).filter(Boolean).slice(0, 15),
      isOpenLate: Boolean(b.isOpenLate),
      hasDriveThrough: Boolean(b.hasDriveThrough),
    }));

    const storeDoc: FirestoreStoreDocument = {
      slug,
      name: truncateText(seedStore.name, 120),
      category: seedStore.category,
      cuisineOrAisle: truncateText(seedStore.cuisineOrAisle, 240),
      rating: Math.min(5, Math.max(0, Number(seedStore.rating || 4.5))),
      reviewCount: Math.min(1000000, Math.max(0, Math.round(Number(seedStore.reviewCount || 0)))),
      etaMinutes: Math.min(180, Math.max(1, Math.round(Number(seedStore.etaMinutes || 20)))),
      currency: 'KES',
      deliveryFeeKes,
      deliveryFeeDisplay: formatKes(deliveryFeeKes),
      freeDeliveryThresholdKes,
      freeDeliveryThresholdDisplay: formatKes(freeDeliveryThresholdKes),
      dietaryTags: splitCsvBounded(seedStore.dietaryTags, 20, 60),
      imageUrl: truncateText(seedStore.imageUrl, 300, '/backgrounds/default-store.svg'),
      isFeatured: Boolean(seedStore.isFeatured),
      locationName: truncateText(seedStore.locationName, 200),
      dealBanner: truncateText(seedStore.dealBanner, 240),
      operator: truncateText(seedStore.operator, 120),
      centralContact: truncateText(seedStore.centralContact, 64),
      departments: parseDepartments(seedStore.departmentsJson, menuCategories),
      branches: storeBranches,
      menuCategories,
      menuItemCount: rawStoreItems.length,
    };

    storeDocs.push(storeDoc);
    groupedByStore.push({
      storeSlug: storeDoc.slug,
      storeName: storeDoc.name,
      branchCount: storeDoc.branches.length,
      menuItemCount: storeDoc.menuItemCount,
      categories: menuCategories,
    });
  }

  return {
    stores: storeDocs,
    menuItems: menuItemDocs,
    groupedByStore,
    summary: {
      storeCount: storeDocs.length,
      menuItemCount: menuItemDocs.length,
      categoryGroupCount: totalCategoryGroups,
      currency: 'KES',
      targetProjectId: firebaseConfig.projectId,
      targetDatabaseId: firebaseConfig.firestoreDatabaseId,
    },
  };
}

// Firestore REST API Value Serialization (preserves int vs double for strict firestore.rules)
type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields: Record<string, FirestoreValue> } };

function toFirestoreValue(val: unknown, forceDouble = false): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'number') {
    if (!forceDouble && Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map((item) => toFirestoreValue(item, false)),
      },
    };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      fields[k] = toFirestoreValue(v, k === 'rating');
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function toFirestoreFields(
  obj: Record<string, unknown>,
  doubleKeys: Set<string> = new Set(['rating'])
): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    fields[k] = toFirestoreValue(v, doubleKeys.has(k));
  }
  return fields;
}

function firestoreApiBase(): string {
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  return `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${dbId}/documents`;
}

async function fetchExistingCreatedAtMap(
  collectionId: 'stores' | 'menuItems',
  idToken?: string
): Promise<Map<string, string>> {
  const existingMap = new Map<string, string>();
  const url = `${firestoreApiBase()}:runQuery`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (idToken) headers.Authorization = `Bearer ${idToken}`;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'currency' },
            op: 'EQUAL',
            value: { stringValue: 'KES' },
          },
        },
        select: {
          fields: [{ fieldPath: 'createdAt' }],
        },
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore runQuery (${collectionId}) failed (${res.status}): ${errText}`);
  }

  const rows = (await res.json()) as Array<{
    document?: {
      name: string;
      fields?: { createdAt?: { timestampValue?: string } };
    };
  }>;

  for (const row of rows) {
    const docName = row.document?.name;
    const createdAt = row.document?.fields?.createdAt?.timestampValue;
    if (docName && createdAt) {
      const id = docName.split('/').pop();
      if (id) existingMap.set(id, createdAt);
    }
  }
  return existingMap;
}

async function commitWriteBatch(
  writes: Array<{
    update: { name: string; fields: Record<string, FirestoreValue> };
    updateTransforms: Array<{ fieldPath: string; setToServerValue: 'REQUEST_TIME' }>;
  }>,
  idToken: string
): Promise<number> {
  if (writes.length === 0) return 0;
  const url = `${firestoreApiBase()}:commit`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ writes }),
  });

  if (!res.ok) {
    const bodyText = await res.text();
    throw new Error(`Firestore batch commit failed (${res.status}): ${bodyText}`);
  }
  const data = (await res.json()) as { writeResults?: unknown[] };
  return data.writeResults?.length ?? writes.length;
}

export interface FirestoreSyncResult {
  dryRun: boolean;
  upsertedStores: number;
  upsertedMenuItems: number;
  createdStores: number;
  updatedStores: number;
  createdMenuItems: number;
  updatedMenuItems: number;
  batchesCommitted: number;
  summary: CatalogMigrationBundle['summary'];
  groupedByStore: CatalogMigrationBundle['groupedByStore'];
}

export async function upsertCatalogToFirestore(options: {
  idToken?: string;
  dryRun?: boolean;
  storeSlugs?: string[];
  includeAllStores?: boolean;
  customOverride?: CustomMenuOverrideInput;
}): Promise<FirestoreSyncResult> {
  const bundle = buildCatalogMigrationBundle({
    storeSlugs: options.storeSlugs,
    includeAllStores: options.includeAllStores,
    customOverride: options.customOverride,
  });

  if (options.dryRun) {
    return {
      dryRun: true,
      upsertedStores: 0,
      upsertedMenuItems: 0,
      createdStores: 0,
      updatedStores: 0,
      createdMenuItems: 0,
      updatedMenuItems: 0,
      batchesCommitted: 0,
      summary: bundle.summary,
      groupedByStore: bundle.groupedByStore,
    };
  }

  if (!options.idToken) {
    throw new Error(
      'Verified Firebase ID token is required to commit Firestore catalog writes under security rules.'
    );
  }

  const dbPathPrefix = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;

  const [existingStoresCreatedAt, existingItemsCreatedAt] = await Promise.all([
    fetchExistingCreatedAtMap('stores', options.idToken),
    fetchExistingCreatedAtMap('menuItems', options.idToken),
  ]);

  let createdStores = 0;
  let updatedStores = 0;
  let createdMenuItems = 0;
  let updatedMenuItems = 0;
  let batchesCommitted = 0;

  // Step 1: Upsert all parent stores FIRST so menuItem create rules (`exists(/stores/$(storeSlug))`) pass
  const storeWrites = bundle.stores.map((store) => {
    const existingCreatedAt = existingStoresCreatedAt.get(store.slug);
    const fields = toFirestoreFields(store as unknown as Record<string, unknown>);
    const updateTransforms: Array<{ fieldPath: string; setToServerValue: 'REQUEST_TIME' }> = [
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
    ];

    if (existingCreatedAt) {
      fields.createdAt = { timestampValue: existingCreatedAt };
      updatedStores += 1;
    } else {
      updateTransforms.push({ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' });
      createdStores += 1;
    }

    return {
      update: {
        name: `${dbPathPrefix}/stores/${store.slug}`,
        fields,
      },
      updateTransforms,
    };
  });

  const CHUNK_SIZE = 200;
  for (let i = 0; i < storeWrites.length; i += CHUNK_SIZE) {
    await commitWriteBatch(storeWrites.slice(i, i + CHUNK_SIZE), options.idToken);
    batchesCommitted += 1;
  }

  // Step 2: Upsert all category-grouped menuItems in bounded chunks
  const itemWrites = bundle.menuItems.map((item) => {
    const existingCreatedAt = existingItemsCreatedAt.get(item.itemId);
    const fields = toFirestoreFields(item as unknown as Record<string, unknown>, new Set());
    const updateTransforms: Array<{ fieldPath: string; setToServerValue: 'REQUEST_TIME' }> = [
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
    ];

    if (existingCreatedAt) {
      fields.createdAt = { timestampValue: existingCreatedAt };
      updatedMenuItems += 1;
    } else {
      updateTransforms.push({ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' });
      createdMenuItems += 1;
    }

    return {
      update: {
        name: `${dbPathPrefix}/menuItems/${item.itemId}`,
        fields,
      },
      updateTransforms,
    };
  });

  for (let i = 0; i < itemWrites.length; i += CHUNK_SIZE) {
    await commitWriteBatch(itemWrites.slice(i, i + CHUNK_SIZE), options.idToken);
    batchesCommitted += 1;
  }

  return {
    dryRun: false,
    upsertedStores: bundle.stores.length,
    upsertedMenuItems: bundle.menuItems.length,
    createdStores,
    updatedStores,
    createdMenuItems,
    updatedMenuItems,
    batchesCommitted,
    summary: bundle.summary,
    groupedByStore: bundle.groupedByStore,
  };
}
