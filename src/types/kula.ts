export type ThemeMode = 'light' | 'dark' | 'system' | 'custom';

export interface CustomThemeConfig {
  id: string;
  name: string;
  base: 'light' | 'dark';
  bg: string;
  surface: string;
  card: string;
  text: string;
  accent: string;
}

export type AppTab = 'discover' | 'compare' | 'concierge' | 'orders' | 'vscode';

export type StoreCategory = 'all' | 'restaurant' | 'supermarket' | 'pharmacy' | 'essentials';

export interface StoreBranch {
  id: number;
  storeId: number;
  name: string;
  region: string;
  address: string;
  hours: string;
  features: string[];
  isOpenLate?: boolean;
  hasDriveThrough?: boolean;
}

export interface Store {
  id: number;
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
  branches?: StoreBranch[];
}

export interface AddonOption {
  name: string;
  priceKes: number;
}

export interface MenuItem {
  id: number;
  storeId: number;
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
  isAvailable: boolean;
}

export interface PriceQuote {
  id: number;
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
  capturedAt?: string;
}

export interface PriceHistoryPoint {
  id: number;
  canonicalSku: string;
  itemName: string;
  merchantName: string;
  merchantType: 'supermarket' | 'fast_food';
  priceKes: number;
  recordedAt: string;
}

export interface CartItem {
  cartKey: string;
  menuItemId: number;
  storeId: number;
  storeName: string;
  name: string;
  unitPriceKes: number;
  quantity: number;
  spiceLevel?: string;
  selectedAddons: AddonOption[];
}

export type OrderStatus = 'confirmed' | 'preparing' | 'picked_up' | 'arriving' | 'delivered';

export interface ActiveOrder {
  orderCode: string;
  userId?: string;
  storeId: number;
  storeName: string;
  neighborhood?: string;
  courierName?: string;
  items: CartItem[];
  subtotalKes: number;
  deliveryFeeKes: number;
  discountKes: number;
  tipKes: number;
  totalKes: number;
  fulfillmentType: 'delivery' | 'pickup';
  paymentMethod: 'mpesa' | 'card';
  status: OrderStatus | string;
  stageLabel?: string;
  liveStep?: number;
  progress?: number;
  etaMinutes: number;
  distanceRemainingKm?: number;
  createdAt: string;
  updatedAt?: string;
}

export type OrderSentiment = 'positive' | 'neutral' | 'negative';

export interface OrderFeedback {
  orderCode: string;
  rating: number;
  sentiment: OrderSentiment;
  comment: string;
  createdAt: string;
  updatedAt?: string;
}

export interface OrderHistoryItem {
  orderCode: string;
  storeId?: number;
  storeName: string;
  neighborhood?: string;
  courierName?: string;
  itemCount?: number;
  itemsSummary?: string;
  items?: CartItem[];
  totalKes: number;
  fulfillmentType?: 'delivery' | 'pickup';
  paymentMethod?: 'mpesa' | 'card';
  status: OrderStatus | string;
  stageLabel?: string;
  progress?: number;
  etaMinutes?: number;
  feedback?: OrderFeedback;
  createdAt: string;
  updatedAt?: string;
}

export interface ColabStatus {
  url: string;
  connected: boolean;
  models: string[];
  lastCheckedAt?: string;
  error?: string;
}

export interface SavedBasket {
  id: string;
  userId: string;
  title: string;
  skus: string[];
  preferredMerchant?: string;
}
