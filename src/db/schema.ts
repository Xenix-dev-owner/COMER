import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const stores = pgTable('stores', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull(), // restaurant | supermarket | pharmacy | essentials
  cuisineOrAisle: text('cuisine_or_aisle').notNull(),
  rating: real('rating').notNull(),
  reviewCount: integer('review_count').notNull().default(120),
  etaMinutes: integer('eta_minutes').notNull(),
  deliveryFeeKes: integer('delivery_fee_kes').notNull(),
  freeDeliveryThresholdKes: integer('free_delivery_threshold_kes').notNull().default(2000),
  dietaryTags: text('dietary_tags').notNull().default(''),
  imageUrl: text('image_url').notNull(),
  isFeatured: boolean('is_featured').notNull().default(false),
  locationName: text('location_name').notNull().default('Kilimani, Nairobi'),
  dealBanner: text('deal_banner').default(''),
  operator: text('operator').default(''),
  centralContact: text('central_contact').default(''),
  departmentsJson: text('departments_json').default('[]'),
});

export const storeBranches = pgTable('store_branches', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .references(() => stores.id)
    .notNull(),
  name: text('name').notNull(),
  region: text('region').notNull(),
  address: text('address').notNull(),
  hours: text('hours').notNull(),
  featuresJson: text('features_json').notNull().default('[]'),
  isOpenLate: boolean('is_open_late').notNull().default(false),
  hasDriveThrough: boolean('has_drive_through').notNull().default(false),
});

export const menuItems = pgTable('menu_items', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .references(() => stores.id)
    .notNull(),
  canonicalSku: text('canonical_sku').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  priceKes: integer('price_kes').notNull(),
  unitLabel: text('unit_label').notNull().default('1 order'),
  categoryTag: text('category_tag').notNull(),
  dietaryTags: text('dietary_tags').notNull().default(''),
  spiceOptions: text('spice_options').notNull().default('Mild,Medium,Hot'),
  addonsJson: text('addons_json').notNull().default('[]'),
  calories: integer('calories').notNull().default(420),
  isAvailable: boolean('is_available').notNull().default(true),
});

export const priceQuotes = pgTable('price_quotes', {
  id: serial('id').primaryKey(),
  canonicalSku: text('canonical_sku').notNull(),
  itemName: text('item_name').notNull(),
  categoryGroup: text('category_group').notNull(), // supermarket_staple | fast_food_combo | fresh_produce | beverage
  merchantName: text('merchant_name').notNull(),
  merchantType: text('merchant_type').notNull(), // supermarket | fast_food
  priceKes: integer('price_kes').notNull(),
  unitSize: text('unit_size').notNull(),
  unitPriceNormalized: real('unit_price_normalized').notNull(),
  inStock: boolean('in_stock').notNull().default(true),
  sourceMethod: text('source_method').notNull().default('visual_automation'),
  capturedAt: timestamp('captured_at').defaultNow(),
});

export const priceHistory = pgTable('price_history', {
  id: serial('id').primaryKey(),
  canonicalSku: text('canonical_sku').notNull(),
  itemName: text('item_name').notNull(),
  merchantName: text('merchant_name').notNull(),
  merchantType: text('merchant_type').notNull(), // supermarket | fast_food
  priceKes: integer('price_kes').notNull(),
  recordedAt: text('recorded_at').notNull(), // YYYY-MM-DD
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderCode: text('order_code').notNull().unique(),
  userUid: text('user_uid').notNull(),
  storeId: integer('store_id').notNull(),
  storeName: text('store_name').notNull(),
  itemsJson: text('items_json').notNull(),
  subtotalKes: integer('subtotal_kes').notNull(),
  deliveryFeeKes: integer('delivery_fee_kes').notNull(),
  discountKes: integer('discount_kes').notNull().default(0),
  tipKes: integer('tip_kes').notNull().default(0),
  totalKes: integer('total_kes').notNull(),
  fulfillmentType: text('fulfillment_type').notNull().default('delivery'),
  paymentMethod: text('payment_method').notNull().default('mpesa'),
  promoCode: text('promo_code').default(''),
  status: text('status').notNull().default('confirmed'),
  etaMinutes: integer('eta_minutes').notNull().default(25),
  createdAt: timestamp('created_at').defaultNow(),
});

export const storesRelations = relations(stores, ({ many }) => ({
  menuItems: many(menuItems),
  branches: many(storeBranches),
}));

export const storeBranchesRelations = relations(storeBranches, ({ one }) => ({
  store: one(stores, {
    fields: [storeBranches.storeId],
    references: [stores.id],
  }),
}));

export const menuItemsRelations = relations(menuItems, ({ one }) => ({
  store: one(stores, {
    fields: [menuItems.storeId],
    references: [stores.id],
  }),
}));
