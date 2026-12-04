export interface SeedStore {
  slug: string;
  name: string;
  category: 'restaurant' | 'supermarket' | 'pharmacy' | 'essentials';
  cuisineOrAisle: string;
  rating: number;
  reviewCount: number;
  etaMinutes: number;
  deliveryFeeKes: number;
  freeDeliveryThresholdKes: number;
  dietaryTags: string;
  imageUrl: string;
  isFeatured: boolean;
  locationName: string;
  dealBanner: string;
  operator?: string;
  centralContact?: string;
  departmentsJson?: string;
}

export interface SeedStoreBranch {
  storeSlug: string;
  name: string;
  region: string;
  address: string;
  hours: string;
  features: string[];
  isOpenLate?: boolean;
  hasDriveThrough?: boolean;
}

export interface SeedMenuItem {
  storeSlug: string;
  canonicalSku: string;
  name: string;
  description: string;
  priceKes: number;
  unitLabel: string;
  categoryTag: string;
  dietaryTags: string;
  spiceOptions: string;
  addonsJson: string;
  calories: number;
  isAvailable?: boolean;
}

export interface SeedPriceQuote {
  canonicalSku: string;
  itemName: string;
  categoryGroup: 'supermarket_staple' | 'fast_food_combo' | 'fresh_produce' | 'beverage';
  merchantName: string;
  merchantType: 'supermarket' | 'fast_food';
  priceKes: number;
  unitSize: string;
  unitPriceNormalized: number;
  inStock: boolean;
  sourceMethod: string;
}

export interface SeedPriceHistoryPoint {
  canonicalSku: string;
  itemName: string;
  merchantName: string;
  merchantType: 'supermarket' | 'fast_food';
  priceKes: number;
  recordedAt: string;
}
