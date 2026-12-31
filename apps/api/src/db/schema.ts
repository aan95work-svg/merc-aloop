
import { sql } from 'drizzle-orm';
import {
  AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// Shared timestamp configuration.
const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

// Account status.
export const profileStatusEnum = pgEnum('profile_status', [
  'active',
  'suspended',
  'deactivated',
]);

// Reseller application review status.
export const resellerApplicationStatusEnum = pgEnum(
  'reseller_application_status',
  ['pending', 'approved', 'rejected'],
);

// Manual reseller wallet deposit review status.
export const walletDepositRequestStatusEnum = pgEnum(
  'wallet_deposit_request_status',
  ['pending', 'approved', 'rejected'],
);

// Manual reseller wallet withdrawal lifecycle.
export const walletWithdrawalStatusEnum = pgEnum(
  'wallet_withdrawal_status',
  [
    'pending',
    'under_review',
    'approved',
    'processing',
    'on_hold',
    'completed',
    'rejected',
  ],
);


export const shopStatusEnum = pgEnum('shop_status', [
  'active',
  'suspended',
  'closed',
]);

// Country delivery serviceability.
export const countryServiceabilityStatusEnum = pgEnum(
  'country_serviceability_status',
  ['enabled', 'paused', 'coming_soon'],
);

// Partner business status.
export const partnerStoreStatusEnum = pgEnum('partner_store_status', [
  'pending_review',
  'active',
  'suspended',
  'closed',
]);

// Partner physical location status.
export const partnerLocationStatusEnum = pgEnum(
  'partner_location_status',
  ['active', 'inactive'],
);

// Product catalogue statuses.
export const categoryStatusEnum = pgEnum('category_status', [
  'active',
  'inactive',
]);

export const productStatusEnum = pgEnum('product_status', [
  'draft',
  'active',
  'archived',
]);

export const productVariantStatusEnum = pgEnum(
  'product_variant_status',
  ['active', 'inactive'],
);

// Manually recorded partner product availability.
export const partnerProductAvailabilityStatusEnum = pgEnum(
  'partner_product_availability_status',
  [
    'unverified',
    'available',
    'limited',
    'unavailable',
    'confirmation_required',
  ],
);

// Reseller entitlement purchase lifecycle.
export const resellerEntitlementPurchaseStatusEnum = pgEnum(
  'reseller_entitlement_purchase_status',
  [
    'pending_payment',
    'completed',
    'failed',
    'cancelled',
  ],
);

// Immutable entitlement quantity movement types.
export const resellerEntitlementMovementTypeEnum = pgEnum(
  'reseller_entitlement_movement_type',
  [
    'purchase',
    'reserve',
    'release',
    'consume',
    'adjustment_increase',
    'adjustment_decrease',
  ],
);

// Financial account classification.
export const financialAccountTypeEnum = pgEnum(
  'financial_account_type',
  [
    'asset',
    'liability',
    'equity',
    'revenue',
    'expense',
  ],
);

// Reseller wallet lifecycle.
export const walletAccountStatusEnum = pgEnum(
  'wallet_account_status',
  [
    'active',
    'frozen',
    'closed',
  ],
);

// Ledger transaction lifecycle.
export const ledgerTransactionStatusEnum = pgEnum(
  'ledger_transaction_status',
  [
    'draft',
    'posted',
  ],
);

// Types of financial operations recorded in the ledger.
export const ledgerTransactionTypeEnum = pgEnum(
  'ledger_transaction_type',
  [
    'wallet_deposit',
    'wallet_withdrawal',
    'entitlement_purchase',
    'sale_settlement',
    'platform_fee',
    'refund',
    'adjustment',
    'reversal',
  ],
);

// Direction of an individual double-entry ledger line.
export const ledgerEntryDirectionEnum = pgEnum(
  'ledger_entry_direction',
  [
    'debit',
    'credit',
  ],
);

// User profiles.
export const profiles = pgTable(
  'profiles',
  {
    id: uuid('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    displayName: text('display_name'),
    phone: text('phone'),
    countryCode: text('country_code'),
    status: profileStatusEnum('status').notNull().default('active'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('profiles_status_idx').on(table.status),
  ],
);

// Roles.
export const roles = pgTable('roles', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  isSystemRole: boolean('is_system_role').notNull().default(false),
  createdAt: createdAt(),
});

// Permissions.
export const permissions = pgTable('permissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  permissionKey: text('permission_key').notNull().unique(),
  description: text('description'),
  createdAt: createdAt(),
});

// Role-to-permission assignments.
export const rolePermissions = pgTable(
  'role_permissions',
  {
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),

    permissionId: uuid('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),

    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({
      columns: [table.roleId, table.permissionId],
    }),
  ],
);

// Individual user-to-permission assignments.
export const userPermissions = pgTable(
  'user_permissions',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    permissionId: uuid('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'restrict' }),

    assignedBy: uuid('assigned_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),

    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({
      columns: [table.userId, table.permissionId],
    }),

    index('user_permissions_permission_id_idx').on(
      table.permissionId,
    ),

    index('user_permissions_assigned_by_idx').on(
      table.assignedBy,
    ),
  ],
);

// User-to-role assignments.
export const userRoles = pgTable(
  'user_roles',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'restrict' }),

    assignedAt: createdAt(),
    assignedBy: uuid('assigned_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    primaryKey({
      columns: [table.userId, table.roleId],
    }),
    index('user_roles_role_id_idx').on(table.roleId),
  ],
);

// One shop per reseller in the MVP.
export const shops = pgTable(
  'shops',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    ownerUserId: uuid('owner_user_id')
      .notNull()
      .unique()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    status: shopStatusEnum('status').notNull().default('active'),

    storefrontConfig: jsonb('storefront_config')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('shops_status_idx').on(table.status),
  ],
);

// Administrative audit trail.
export const adminAuditLogs = pgTable(
  'admin_audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    actorUserId: uuid('actor_user_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),

    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id'),
    requestId: text('request_id'),

    beforeData: jsonb('before_data').$type<Record<string, unknown>>(),
    afterData: jsonb('after_data').$type<Record<string, unknown>>(),

    reason: text('reason'),
    createdAt: createdAt(),
  },
  (table) => [
    index('admin_audit_logs_actor_idx').on(table.actorUserId),
    index('admin_audit_logs_target_idx').on(
      table.targetType,
      table.targetId,
    ),
    index('admin_audit_logs_created_at_idx').on(table.createdAt),
  ],
);

// Master list of countries.
export const countries = pgTable(
  'countries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    iso2Code: text('iso2_code').notNull().unique(),
    iso3Code: text('iso3_code').notNull().unique(),
    name: text('name').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('countries_name_idx').on(table.name),
  ],
);

// Reseller applications submitted by customers.
export const resellerApplications = pgTable(
  'reseller_applications',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    countryId: uuid('country_id')
      .notNull()
      .references(() => countries.id, { onDelete: 'restrict' }),

    city: text('city').notNull(),

    businessName: text('business_name'),
    sellingExperience: text('selling_experience'),
    applicationReason: text('application_reason'),

    status: resellerApplicationStatusEnum('status')
      .notNull()
      .default('pending'),

    reviewedBy: uuid('reviewed_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),

    reviewedAt: timestamp('reviewed_at', {
      withTimezone: true,
    }),

    reviewReason: text('review_reason'),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      'reseller_applications_city_not_empty_check',
      sql`length(trim(${table.city})) > 0`,
    ),

    index('reseller_applications_user_idx').on(table.userId),

    index('reseller_applications_country_idx').on(table.countryId),

    index('reseller_applications_status_created_idx').on(
      table.status,
      table.createdAt,
    ),

    index('reseller_applications_reviewer_idx').on(table.reviewedBy),

    uniqueIndex('reseller_applications_one_pending_per_user_idx')
      .on(table.userId)
      .where(sql`${table.status} = 'pending'`),
  ],
);

// Countries where MercaLoop can accept customer deliveries.
export const countryServiceability = pgTable(
  'country_serviceability',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    countryId: uuid('country_id')
      .notNull()
      .unique()
      .references(() => countries.id, { onDelete: 'restrict' }),

    status: countryServiceabilityStatusEnum('status')
      .notNull()
      .default('coming_soon'),

    notes: text('notes'),

    updatedBy: uuid('updated_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('country_serviceability_status_idx').on(table.status),
  ],
);

// Independent local fulfilment businesses.
export const partnerStores = pgTable(
  'partner_stores',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    businessName: text('business_name'),

    status: partnerStoreStatusEnum('status')
      .notNull()
      .default('pending_review'),

    internalNotes: text('internal_notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('partner_stores_status_idx').on(table.status),
    index('partner_stores_name_idx').on(table.name),
  ],
);

// Physical locations belonging to partner stores.
export const partnerStoreLocations = pgTable(
  'partner_store_locations',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    partnerStoreId: uuid('partner_store_id')
      .notNull()
      .references(() => partnerStores.id, { onDelete: 'restrict' }),

    countryId: uuid('country_id')
      .notNull()
      .references(() => countries.id, { onDelete: 'restrict' }),

    locationName: text('location_name'),
    addressLine1: text('address_line_1').notNull(),
    addressLine2: text('address_line_2'),
    city: text('city').notNull(),
    region: text('region'),
    postalCode: text('postal_code'),

    contactName: text('contact_name'),
    contactPhone: text('contact_phone'),
    contactEmail: text('contact_email'),

    isPrimary: boolean('is_primary').notNull().default(false),

    status: partnerLocationStatusEnum('status')
      .notNull()
      .default('active'),

    internalNotes: text('internal_notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('partner_store_locations_store_idx').on(table.partnerStoreId),
    index('partner_store_locations_country_idx').on(table.countryId),
    index('partner_store_locations_status_idx').on(table.status),

    uniqueIndex('partner_store_locations_primary_idx')
      .on(table.partnerStoreId)
      .where(sql`${table.isPrimary} = true`),
  ],
);

// Product categories, including nested subcategories.
export const categories = pgTable(
  'categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    parentCategoryId: uuid('parent_category_id').references(
      (): AnyPgColumn => categories.id,
      { onDelete: 'restrict' },
    ),

    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description'),
    imageUrl: text('image_url'),

    status: categoryStatusEnum('status')
      .notNull()
      .default('active'),

    sortOrder: integer('sort_order').notNull().default(0),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('categories_parent_idx').on(table.parentCategoryId),
    index('categories_status_idx').on(table.status),
    index('categories_sort_order_idx').on(table.sortOrder),
  ],
);

// Product brands.
export const brands = pgTable(
  'brands',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description'),
    logoUrl: text('logo_url'),
    websiteUrl: text('website_url'),

    isActive: boolean('is_active').notNull().default(true),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('brands_name_idx').on(table.name),
    index('brands_active_idx').on(table.isActive),
  ],
);

// Main catalogue products.
export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),

    brandId: uuid('brand_id').references(() => brands.id, {
      onDelete: 'set null',
    }),

    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),

    shortDescription: text('short_description'),
    description: text('description'),

    status: productStatusEnum('status')
      .notNull()
      .default('draft'),

    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),

    createdBy: uuid('created_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('products_category_idx').on(table.categoryId),
    index('products_brand_idx').on(table.brandId),
    index('products_status_idx').on(table.status),
    index('products_name_idx').on(table.name),
  ],
);

// Product variants: size, colour, material, package, etc.
export const productVariants = pgTable(
  'product_variants',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),

    sku: text('sku').notNull().unique(),
    name: text('name').notNull(),

    attributes: jsonb('attributes')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),

    isDefault: boolean('is_default').notNull().default(false),

    status: productVariantStatusEnum('status')
      .notNull()
      .default('active'),

    sortOrder: integer('sort_order').notNull().default(0),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('product_variants_product_idx').on(table.productId),
    index('product_variants_status_idx').on(table.status),

    uniqueIndex('product_variants_default_idx')
      .on(table.productId)
      .where(sql`${table.isDefault} = true`),
  ],
);

// Product and variant images.
export const productImages = pgTable(
  'product_images',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),

    variantId: uuid('variant_id').references(() => productVariants.id, {
      onDelete: 'restrict',
    }),

    imageUrl: text('image_url').notNull(),
    altText: text('alt_text'),

    sourceUrl: text('source_url'),
    creator: text('creator'),
    licenseName: text('license_name'),
    licenseUrl: text('license_url'),
    attributionText: text('attribution_text'),
    commercialUseStatus: text('commercial_use_status')
      .notNull()
      .default('review_required'),

    sortOrder: integer('sort_order').notNull().default(0),

    createdAt: createdAt(),
  },
  (table) => [
    index('product_images_product_idx').on(table.productId),
    index('product_images_variant_idx').on(table.variantId),
    index('product_images_sort_order_idx').on(
      table.productId,
      table.sortOrder,
    ),
  ],
);

// Manually maintained availability of a product variant
// at a specific partner physical location.
export const partnerProductAvailability = pgTable(
  'partner_product_availability',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    partnerStoreLocationId: uuid('partner_store_location_id')
      .notNull()
      .references(() => partnerStoreLocations.id, {
        onDelete: 'restrict',
      }),

    productVariantId: uuid('product_variant_id')
      .notNull()
      .references(() => productVariants.id, {
        onDelete: 'restrict',
      }),

    status: partnerProductAvailabilityStatusEnum('status')
      .notNull()
      .default('unverified'),

    lastCheckedAt: timestamp('last_checked_at', {
      withTimezone: true,
    }),

    lastCheckedBy: uuid('last_checked_by').references(
      () => profiles.id,
      { onDelete: 'set null' },
    ),

    internalNotes: text('internal_notes'),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('partner_product_availability_location_variant_idx').on(
      table.partnerStoreLocationId,
      table.productVariantId,
    ),

    index('partner_product_availability_status_idx').on(table.status),

    index('partner_product_availability_checked_at_idx').on(
      table.lastCheckedAt,
    ),

    index('partner_product_availability_variant_idx').on(
      table.productVariantId,
    ),
  ],
);

// Country-specific wholesale prices for product variants.
export const productVariantCountryPrices = pgTable(
  'product_variant_country_prices',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    productVariantId: uuid('product_variant_id')
      .notNull()
      .references(() => productVariants.id, {
        onDelete: 'restrict',
      }),

    countryId: uuid('country_id')
      .notNull()
      .references(() => countries.id, {
        onDelete: 'restrict',
      }),

    priceUsdt: numeric('price_usdt', {
      precision: 20,
      scale: 8,
    }).notNull(),

    effectiveFrom: timestamp('effective_from', {
      withTimezone: true,
    }).notNull(),

    effectiveUntil: timestamp('effective_until', {
      withTimezone: true,
    }),

    createdBy: uuid('created_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),

    createdAt: createdAt(),

    internalNotes: text('internal_notes'),
  },
  (table) => [
    check(
      'product_variant_country_prices_positive_check',
      sql`${table.priceUsdt} > 0`,
    ),

    check(
      'product_variant_country_prices_dates_check',
      sql`${table.effectiveUntil} IS NULL OR ${table.effectiveUntil} > ${table.effectiveFrom}`,
    ),

    uniqueIndex('product_variant_country_prices_start_idx').on(
      table.productVariantId,
      table.countryId,
      table.effectiveFrom,
    ),

    uniqueIndex('product_variant_country_prices_open_idx')
      .on(table.productVariantId, table.countryId)
      .where(sql`${table.effectiveUntil} IS NULL`),

    index('product_variant_country_prices_country_idx').on(
      table.countryId,
    ),

    index('product_variant_country_prices_effective_idx').on(
      table.effectiveFrom,
      table.effectiveUntil,
    ),
  ],
);

// Reseller entitlement purchase checkout.
export const resellerEntitlementPurchases = pgTable(
  'reseller_entitlement_purchases',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    resellerUserId: uuid('reseller_user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    purchaseNumber: text('purchase_number').notNull().unique(),

    status: resellerEntitlementPurchaseStatusEnum('status')
      .notNull()
      .default('pending_payment'),

    idempotencyKey: text('idempotency_key').notNull(),

    totalAmountUsdt: numeric('total_amount_usdt', {
      precision: 20,
      scale: 8,
    }).notNull(),

    completedAt: timestamp('completed_at', {
      withTimezone: true,
    }),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      'reseller_entitlement_purchases_total_positive_check',
      sql`${table.totalAmountUsdt} > 0`,
    ),

    uniqueIndex('reseller_entitlement_purchases_reseller_idempotency_idx')
      .on(table.resellerUserId, table.idempotencyKey),

    index('reseller_entitlement_purchases_reseller_idx').on(
      table.resellerUserId,
    ),

    index('reseller_entitlement_purchases_status_idx').on(table.status),

    index('reseller_entitlement_purchases_created_at_idx').on(
      table.createdAt,
    ),
  ],
);

// Individual product and destination-country lines in a checkout.
export const resellerEntitlementPurchaseItems = pgTable(
  'reseller_entitlement_purchase_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    purchaseId: uuid('purchase_id')
      .notNull()
      .references(() => resellerEntitlementPurchases.id, {
        onDelete: 'restrict',
      }),

    productVariantId: uuid('product_variant_id')
      .notNull()
      .references(() => productVariants.id, {
        onDelete: 'restrict',
      }),

    countryId: uuid('country_id')
      .notNull()
      .references(() => countries.id, {
        onDelete: 'restrict',
      }),

    countryPriceId: uuid('country_price_id').references(
      () => productVariantCountryPrices.id,
      { onDelete: 'restrict' },
    ),

    quantity: integer('quantity').notNull(),

    unitPriceUsdt: numeric('unit_price_usdt', {
      precision: 20,
      scale: 8,
    }).notNull(),

    lineTotalUsdt: numeric('line_total_usdt', {
      precision: 20,
      scale: 8,
    }).notNull(),

    createdAt: createdAt(),
  },
  (table) => [
    check(
      'reseller_entitlement_purchase_items_quantity_positive_check',
      sql`${table.quantity} > 0`,
    ),

    check(
      'reseller_entitlement_purchase_items_unit_price_positive_check',
      sql`${table.unitPriceUsdt} > 0`,
    ),

    check(
      'reseller_entitlement_purchase_items_line_total_check',
      sql`${table.lineTotalUsdt} = ${table.quantity} * ${table.unitPriceUsdt}`,
    ),

    index('reseller_entitlement_purchase_items_purchase_idx').on(
      table.purchaseId,
    ),

    index('reseller_entitlement_purchase_items_variant_country_idx').on(
      table.productVariantId,
      table.countryId,
    ),

    index('reseller_entitlement_purchase_items_price_idx').on(
      table.countryPriceId,
    ),
  ],
);

// One entitlement lot is created for each completed purchase item.
export const resellerEntitlementLots = pgTable(
  'reseller_entitlement_lots',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    purchaseItemId: uuid('purchase_item_id')
      .notNull()
      .unique()
      .references(() => resellerEntitlementPurchaseItems.id, {
        onDelete: 'restrict',
      }),

    resellerUserId: uuid('reseller_user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    productVariantId: uuid('product_variant_id')
      .notNull()
      .references(() => productVariants.id, {
        onDelete: 'restrict',
      }),

    countryId: uuid('country_id')
      .notNull()
      .references(() => countries.id, {
        onDelete: 'restrict',
      }),

    purchasedQuantity: integer('purchased_quantity').notNull(),

    availableQuantity: integer('available_quantity')
      .notNull()
      .default(0),

    reservedQuantity: integer('reserved_quantity')
      .notNull()
      .default(0),

    consumedQuantity: integer('consumed_quantity')
      .notNull()
      .default(0),

    adjustedQuantity: integer('adjusted_quantity')
      .notNull()
      .default(0),

    unitCostUsdt: numeric('unit_cost_usdt', {
      precision: 20,
      scale: 8,
    }).notNull(),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      'reseller_entitlement_lots_purchased_quantity_check',
      sql`${table.purchasedQuantity} > 0`,
    ),

    check(
      'reseller_entitlement_lots_available_quantity_check',
      sql`${table.availableQuantity} >= 0`,
    ),

    check(
      'reseller_entitlement_lots_reserved_quantity_check',
      sql`${table.reservedQuantity} >= 0`,
    ),

    check(
      'reseller_entitlement_lots_consumed_quantity_check',
      sql`${table.consumedQuantity} >= 0`,
    ),

    check(
      'reseller_entitlement_lots_unit_cost_positive_check',
      sql`${table.unitCostUsdt} > 0`,
    ),

    check(
      'reseller_entitlement_lots_quantity_balance_check',
      sql`
        ${table.availableQuantity}
        + ${table.reservedQuantity}
        + ${table.consumedQuantity}
        = ${table.purchasedQuantity} + ${table.adjustedQuantity}
      `,
    ),

    index('reseller_entitlement_lots_reseller_idx').on(
      table.resellerUserId,
    ),

    index('reseller_entitlement_lots_variant_country_idx').on(
      table.productVariantId,
      table.countryId,
    ),

    index('reseller_entitlement_lots_available_idx').on(
      table.resellerUserId,
      table.countryId,
      table.productVariantId,
      table.availableQuantity,
    ),
  ],
);

// Append-only history of entitlement quantity changes.
export const resellerEntitlementMovements = pgTable(
  'reseller_entitlement_movements',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    lotId: uuid('lot_id')
      .notNull()
      .references(() => resellerEntitlementLots.id, {
        onDelete: 'restrict',
      }),

    movementType: resellerEntitlementMovementTypeEnum(
      'movement_type',
    ).notNull(),

    quantity: integer('quantity').notNull(),

    idempotencyKey: text('idempotency_key').notNull().unique(),

    referenceType: text('reference_type'),
    referenceId: text('reference_id'),

    actorUserId: uuid('actor_user_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),

    reason: text('reason'),

    createdAt: createdAt(),
  },
  (table) => [
    check(
      'reseller_entitlement_movements_quantity_positive_check',
      sql`${table.quantity} > 0`,
    ),

    check(
      'reseller_entitlement_movements_adjustment_reason_check',
      sql`
        ${table.movementType} NOT IN (
          'adjustment_increase',
          'adjustment_decrease'
        )
        OR (
          ${table.reason} IS NOT NULL
          AND length(trim(${table.reason})) > 0
        )
      `,
    ),

    index('reseller_entitlement_movements_lot_created_idx').on(
      table.lotId,
      table.createdAt,
    ),

    index('reseller_entitlement_movements_reference_idx').on(
      table.referenceType,
      table.referenceId,
    ),

    index('reseller_entitlement_movements_actor_idx').on(
      table.actorUserId,
    ),
  ],
);

// -----------------------------------------------------------------------------
// WALLET AND DOUBLE-ENTRY ACCOUNTING
// -----------------------------------------------------------------------------

// Chart of accounts.
export const financialAccounts = pgTable(
  'financial_accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    code: text('code').notNull().unique(),
    name: text('name').notNull(),

    accountType: financialAccountTypeEnum('account_type').notNull(),

    currency: text('currency').notNull().default('USDT'),

    isSystemAccount: boolean('is_system_account')
      .notNull()
      .default(false),

    isActive: boolean('is_active').notNull().default(true),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      'financial_accounts_currency_check',
      sql`${table.currency} = 'USDT'`,
    ),

    index('financial_accounts_type_idx').on(table.accountType),
    index('financial_accounts_active_idx').on(table.isActive),
  ],
);

// One USDT wallet per reseller in the MVP.
export const walletAccounts = pgTable(
  'wallet_accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    financialAccountId: uuid('financial_account_id')
      .notNull()
      .unique()
      .references(() => financialAccounts.id, {
        onDelete: 'restrict',
      }),

    currency: text('currency').notNull().default('USDT'),

    status: walletAccountStatusEnum('status')
      .notNull()
      .default('active'),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      'wallet_accounts_currency_check',
      sql`${table.currency} = 'USDT'`,
    ),

    index('wallet_accounts_status_idx').on(table.status),
  ],
);

// A financial operation.
export const ledgerTransactions = pgTable(
  'ledger_transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    transactionNumber: text('transaction_number')
      .notNull()
      .unique(),

    transactionType: ledgerTransactionTypeEnum(
      'transaction_type',
    ).notNull(),

    status: ledgerTransactionStatusEnum('status')
      .notNull()
      .default('draft'),

    idempotencyKey: text('idempotency_key')
      .notNull()
      .unique(),

    referenceType: text('reference_type'),
    referenceId: text('reference_id'),

    description: text('description'),

    createdBy: uuid('created_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),

    postedAt: timestamp('posted_at', {
      withTimezone: true,
    }),

    createdAt: createdAt(),
  },
  (table) => [
    index('ledger_transactions_type_idx').on(table.transactionType),
    index('ledger_transactions_status_idx').on(table.status),

    index('ledger_transactions_reference_idx').on(
      table.referenceType,
      table.referenceId,
    ),

    index('ledger_transactions_created_at_idx').on(table.createdAt),
  ],
);

// Individual debit and credit lines.
export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => ledgerTransactions.id, {
        onDelete: 'restrict',
      }),

    financialAccountId: uuid('financial_account_id')
      .notNull()
      .references(() => financialAccounts.id, {
        onDelete: 'restrict',
      }),

    direction: ledgerEntryDirectionEnum('direction').notNull(),

    amount: numeric('amount', {
      precision: 20,
      scale: 8,
    }).notNull(),

    currency: text('currency').notNull().default('USDT'),

    createdAt: createdAt(),
  },
  (table) => [
    check(
      'ledger_entries_amount_positive_check',
      sql`${table.amount} > 0`,
    ),

    check(
      'ledger_entries_currency_check',
      sql`${table.currency} = 'USDT'`,
    ),

    index('ledger_entries_transaction_idx').on(table.transactionId),

    index('ledger_entries_account_idx').on(table.financialAccountId),

    index('ledger_entries_account_created_idx').on(
      table.financialAccountId,
      table.createdAt,
    ),
  ],
);

// Reseller-submitted wallet deposits.
// A request never credits the wallet until an authorized admin verifies it.
export const walletDepositRequests = pgTable(
  'wallet_deposit_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    requestNumber: text('request_number').notNull().unique(),

    resellerUserId: uuid('reseller_user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    walletAccountId: uuid('wallet_account_id')
      .notNull()
      .references(() => walletAccounts.id, { onDelete: 'restrict' }),

    // Final USDT amount credited after admin approval.
    // This remains null while a crypto deposit is pending.
    amountUsdt: numeric('amount_usdt', {
      precision: 20,
      scale: 8,
    }),

    paymentMethod: text('payment_method').notNull(),
    paymentReference: text('payment_reference'),

    // Asset and amount submitted by the reseller.
    // BTC and ETH are converted to USDT manually by an admin.
    paymentAsset: text('payment_asset'),

    paymentAmount: numeric('payment_amount', {
      precision: 20,
      scale: 8,
    }),

    // Network selected for the payment.
    paymentNetwork: text('payment_network'),

    // Snapshot of the receiving address used for this request.
    // Later address changes do not affect existing requests.
    receivingAddress: text('receiving_address'),

    // Original local-currency bank payment details.
    localAmount: numeric('local_amount', {
      precision: 20,
      scale: 8,
    }),

    localCurrency: text('local_currency'),

    exchangeRateUsdt: numeric('exchange_rate_usdt', {
      precision: 20,
      scale: 12,
    }),

    // Private Supabase Storage object path.
    proofStoragePath: text('proof_storage_path').notNull(),

    status: walletDepositRequestStatusEnum('status')
      .notNull()
      .default('pending'),

    idempotencyKey: text('idempotency_key').notNull(),

    reviewedBy: uuid('reviewed_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),

    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewReason: text('review_reason'),

    ledgerTransactionId: uuid('ledger_transaction_id')
      .unique()
      .references(() => ledgerTransactions.id, { onDelete: 'restrict' }),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      'wallet_deposit_requests_amount_positive_check',
      sql`${table.amountUsdt} IS NULL OR ${table.amountUsdt} > 0`,
    ),

    check(
      'wallet_deposit_requests_payment_asset_check',
      sql`${table.paymentAsset} IS NULL OR ${table.paymentAsset} IN ('USDT', 'BTC', 'ETH')`,
    ),

    check(
      'wallet_deposit_requests_payment_amount_check',
      sql`${table.paymentAmount} IS NULL OR ${table.paymentAmount} > 0`,
    ),

    check(
      'wallet_deposit_requests_local_amount_positive_check',
      sql`${table.localAmount} IS NULL OR ${table.localAmount} > 0`,
    ),

    check(
      'wallet_deposit_requests_local_currency_format_check',
      sql`${table.localCurrency} IS NULL OR ${table.localCurrency} ~ '^[A-Z]{3}$'`,
    ),

    check(
      'wallet_deposit_requests_local_payment_details_check',
      sql`
        (
          ${table.localAmount} IS NULL
          AND ${table.localCurrency} IS NULL
        )
        OR
        (
          ${table.localAmount} IS NOT NULL
          AND ${table.localCurrency} IS NOT NULL
        )
      `,
    ),

    check(
      'wallet_deposit_requests_exchange_rate_positive_check',
      sql`${table.exchangeRateUsdt} IS NULL OR ${table.exchangeRateUsdt} > 0`,
    ),

    check(
      'wallet_deposit_requests_payment_method_not_empty_check',
      sql`length(trim(${table.paymentMethod})) > 0`,
    ),

    check(
      'wallet_deposit_requests_payment_reference_not_empty_check',
      sql`${table.paymentReference} IS NULL OR length(trim(${table.paymentReference})) > 0`,
    ),

    check(
      'wallet_deposit_requests_proof_path_not_empty_check',
      sql`length(trim(${table.proofStoragePath})) > 0`,
    ),

    check(
      'wallet_deposit_requests_review_state_check',
      sql`
        (
          ${table.status} = 'pending'
          AND ${table.reviewedBy} IS NULL
          AND ${table.reviewedAt} IS NULL
          AND ${table.ledgerTransactionId} IS NULL
        )
        OR
        (
          ${table.status} = 'approved'
          AND ${table.reviewedBy} IS NOT NULL
          AND ${table.reviewedAt} IS NOT NULL
          AND ${table.ledgerTransactionId} IS NOT NULL
          AND ${table.amountUsdt} IS NOT NULL
          AND ${table.amountUsdt} > 0
          AND (
            ${table.localAmount} IS NULL
            OR ${table.exchangeRateUsdt} IS NOT NULL
          )
        )
        OR
        (
          ${table.status} = 'rejected'
          AND ${table.reviewedBy} IS NOT NULL
          AND ${table.reviewedAt} IS NOT NULL
          AND ${table.ledgerTransactionId} IS NULL
          AND ${table.reviewReason} IS NOT NULL
          AND length(trim(${table.reviewReason})) > 0
        )
      `,
    ),

    uniqueIndex('wallet_deposit_requests_reseller_idempotency_idx').on(
      table.resellerUserId,
      table.idempotencyKey,
    ),

    uniqueIndex('wallet_deposit_requests_method_reference_idx')
      .on(table.paymentMethod, table.paymentReference)
      .where(sql`${table.paymentReference} IS NOT NULL`),

    index('wallet_deposit_requests_reseller_created_idx').on(
      table.resellerUserId,
      table.createdAt,
    ),

    index('wallet_deposit_requests_status_created_idx').on(
      table.status,
      table.createdAt,
    ),

    index('wallet_deposit_requests_reviewer_idx').on(table.reviewedBy),
  ],
);

// Receiving-address configuration.
// Each change creates a new row; old addresses remain in history.
export const walletDepositAddresses = pgTable(
  'wallet_deposit_addresses',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    paymentAsset: text('payment_asset').notNull(),
    paymentNetwork: text('payment_network').notNull(),

    walletAddress: text('wallet_address').notNull(),

    isActive: boolean('is_active').notNull().default(true),

    createdBy: uuid('created_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),

    createdAt: createdAt(),

    deactivatedAt: timestamp('deactivated_at', {
      withTimezone: true,
    }),
  },
  (table) => [
    check(
      'wallet_deposit_addresses_asset_check',
      sql`${table.paymentAsset} IN ('USDT', 'BTC', 'ETH')`,
    ),

    check(
      'wallet_deposit_addresses_network_check',
      sql`
        (
          (${table.paymentAsset} = 'USDT' AND ${table.paymentNetwork} IN ('TRC20', 'BEP20'))
          OR (${table.paymentAsset} = 'BTC' AND ${table.paymentNetwork} = 'BITCOIN')
          OR (${table.paymentAsset} = 'ETH' AND ${table.paymentNetwork} = 'ETHEREUM')
        )
      `,
    ),

    check(
      'wallet_deposit_addresses_address_not_empty',
      sql`length(trim(${table.walletAddress})) > 0`,
    ),

    check(
      'wallet_deposit_addresses_state_check',
      sql`
        (
          ${table.isActive} = true
          AND ${table.deactivatedAt} IS NULL
        )
        OR
        (
          ${table.isActive} = false
          AND ${table.deactivatedAt} IS NOT NULL
        )
      `,
    ),

    uniqueIndex('wallet_deposit_addresses_one_active_idx')
      .on(table.paymentAsset, table.paymentNetwork)
      .where(sql`${table.isActive} = true`),

    index('wallet_deposit_addresses_history_idx').on(
      table.paymentAsset,
      table.paymentNetwork,
      table.createdAt,
    ),
  ],
);

// -----------------------------------------------------------------------------
// WALLET WITHDRAWALS
// -----------------------------------------------------------------------------

// Reseller withdrawal requests.
// Funds are reserved when submitted and paid only after manual admin confirmation.
export const walletWithdrawalRequests = pgTable(
  'wallet_withdrawal_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    requestNumber: text('request_number').notNull().unique(),

    resellerUserId: uuid('reseller_user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    walletAccountId: uuid('wallet_account_id')
      .notNull()
      .references(() => walletAccounts.id, { onDelete: 'restrict' }),

    amountUsdt: numeric('amount_usdt', {
      precision: 20,
      scale: 8,
    }).notNull(),

    withdrawalMethod: text('withdrawal_method').notNull(),

    // Crypto withdrawal details.
    cryptoNetwork: text('crypto_network'),
    destinationWalletAddress: text('destination_wallet_address'),

    // International bank withdrawal details.
    bankCountryId: uuid('bank_country_id').references(
      () => countries.id,
      { onDelete: 'restrict' },
    ),

    beneficiaryName: text('beneficiary_name'),
    bankName: text('bank_name'),
    bankAccountNumber: text('bank_account_number'),
    bankIban: text('bank_iban'),
    bankSwiftBic: text('bank_swift_bic'),
    bankAddress: text('bank_address'),
    bankAdditionalDetails: text('bank_additional_details'),

    status: walletWithdrawalStatusEnum('status')
      .notNull()
      .default('pending'),

    idempotencyKey: text('idempotency_key').notNull(),

    // Ledger transaction reserving the requested funds.
    reservationLedgerTransactionId: uuid(
      'reservation_ledger_transaction_id',
    )
      .notNull()
      .unique()
      .references(() => ledgerTransactions.id, {
        onDelete: 'restrict',
      }),

    // Ledger transaction returning funds after rejection.
    releaseLedgerTransactionId: uuid(
      'release_ledger_transaction_id',
    )
      .unique()
      .references(() => ledgerTransactions.id, {
        onDelete: 'restrict',
      }),

    // Ledger transaction recording the completed payout.
    payoutLedgerTransactionId: uuid(
      'payout_ledger_transaction_id',
    )
      .unique()
      .references(() => ledgerTransactions.id, {
        onDelete: 'restrict',
      }),

    reviewedBy: uuid('reviewed_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),

    reviewedAt: timestamp('reviewed_at', {
      withTimezone: true,
    }),

    reviewReason: text('review_reason'),

    // Actual payment confirmation details.
    payoutTransactionHash: text('payout_transaction_hash'),
    payoutReference: text('payout_reference'),

    payoutLocalAmount: numeric('payout_local_amount', {
      precision: 20,
      scale: 8,
    }),

    payoutLocalCurrency: text('payout_local_currency'),

    payoutExchangeRate: numeric('payout_exchange_rate', {
      precision: 20,
      scale: 12,
    }),

    payoutProofStoragePath: text('payout_proof_storage_path'),

    completedBy: uuid('completed_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),

    completedAt: timestamp('completed_at', {
      withTimezone: true,
    }),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      'wallet_withdrawal_amount_positive_check',
      sql`${table.amountUsdt} > 0`,
    ),

    check(
      'wallet_withdrawal_method_check',
      sql`${table.withdrawalMethod} IN ('crypto', 'bank_transfer')`,
    ),

    check(
      'wallet_withdrawal_crypto_details_check',
      sql`
        (
          ${table.withdrawalMethod} = 'crypto'
          AND ${table.cryptoNetwork} IN ('TRC20', 'BEP20')
          AND ${table.destinationWalletAddress} IS NOT NULL
          AND length(trim(${table.destinationWalletAddress})) > 0
          AND ${table.bankCountryId} IS NULL
          AND ${table.beneficiaryName} IS NULL
          AND ${table.bankName} IS NULL
          AND ${table.bankAccountNumber} IS NULL
          AND ${table.bankIban} IS NULL
          AND ${table.bankSwiftBic} IS NULL
          AND ${table.bankAddress} IS NULL
          AND ${table.bankAdditionalDetails} IS NULL
        )
        OR
        (
          ${table.withdrawalMethod} = 'bank_transfer'
          AND ${table.cryptoNetwork} IS NULL
          AND ${table.destinationWalletAddress} IS NULL
          AND ${table.bankCountryId} IS NOT NULL
          AND ${table.beneficiaryName} IS NOT NULL
          AND length(trim(${table.beneficiaryName})) > 0
          AND ${table.bankName} IS NOT NULL
          AND length(trim(${table.bankName})) > 0
          AND (
            (
              ${table.bankAccountNumber} IS NOT NULL
              AND length(trim(${table.bankAccountNumber})) > 0
            )
            OR
            (
              ${table.bankIban} IS NOT NULL
              AND length(trim(${table.bankIban})) > 0
            )
          )
        )
      `,
    ),

    check(
      'wallet_withdrawal_bank_swift_format_check',
      sql`
        ${table.bankSwiftBic} IS NULL
        OR ${table.bankSwiftBic} ~ '^[A-Za-z0-9]{8}([A-Za-z0-9]{3})?$'
      `,
    ),

    check(
      'wallet_withdrawal_local_amount_check',
      sql`${table.payoutLocalAmount} IS NULL OR ${table.payoutLocalAmount} > 0`,
    ),

    check(
      'wallet_withdrawal_local_currency_check',
      sql`${table.payoutLocalCurrency} IS NULL OR ${table.payoutLocalCurrency} ~ '^[A-Z]{3}$'`,
    ),

    check(
      'wallet_withdrawal_exchange_rate_check',
      sql`${table.payoutExchangeRate} IS NULL OR ${table.payoutExchangeRate} > 0`,
    ),

    check(
      'wallet_withdrawal_review_state_check',
      sql`
        (
          ${table.status} = 'pending'
          AND ${table.reviewedBy} IS NULL
          AND ${table.reviewedAt} IS NULL
          AND ${table.releaseLedgerTransactionId} IS NULL
          AND ${table.payoutLedgerTransactionId} IS NULL
          AND ${table.completedBy} IS NULL
          AND ${table.completedAt} IS NULL
        )
        OR
        (
          ${table.status} IN (
            'under_review',
            'approved',
            'processing',
            'on_hold'
          )
          AND ${table.reviewedBy} IS NOT NULL
          AND ${table.reviewedAt} IS NOT NULL
          AND ${table.releaseLedgerTransactionId} IS NULL
          AND ${table.payoutLedgerTransactionId} IS NULL
          AND ${table.completedBy} IS NULL
          AND ${table.completedAt} IS NULL
        )
        OR
        (
          ${table.status} = 'rejected'
          AND ${table.reviewedBy} IS NOT NULL
          AND ${table.reviewedAt} IS NOT NULL
          AND ${table.reviewReason} IS NOT NULL
          AND length(trim(${table.reviewReason})) > 0
          AND ${table.releaseLedgerTransactionId} IS NOT NULL
          AND ${table.payoutLedgerTransactionId} IS NULL
          AND ${table.completedBy} IS NULL
          AND ${table.completedAt} IS NULL
        )
        OR
        (
          ${table.status} = 'completed'
          AND ${table.reviewedBy} IS NOT NULL
          AND ${table.reviewedAt} IS NOT NULL
          AND ${table.payoutLedgerTransactionId} IS NOT NULL
          AND ${table.releaseLedgerTransactionId} IS NULL
          AND ${table.completedBy} IS NOT NULL
          AND ${table.completedAt} IS NOT NULL
        )
      `,
    ),

    check(
      'wallet_withdrawal_completion_payment_details_check',
      sql`
        ${table.status} <> 'completed'
        OR
        (
          ${table.withdrawalMethod} = 'crypto'
          AND ${table.payoutTransactionHash} IS NOT NULL
          AND length(trim(${table.payoutTransactionHash})) > 0
          AND ${table.payoutLocalAmount} IS NULL
          AND ${table.payoutLocalCurrency} IS NULL
          AND ${table.payoutExchangeRate} IS NULL
        )
        OR
        (
          ${table.withdrawalMethod} = 'bank_transfer'
          AND ${table.payoutLocalAmount} IS NOT NULL
          AND ${table.payoutLocalCurrency} IS NOT NULL
          AND ${table.payoutExchangeRate} IS NOT NULL
        )
      `,
    ),

    uniqueIndex('wallet_withdrawal_reseller_idempotency_idx').on(
      table.resellerUserId,
      table.idempotencyKey,
    ),

    uniqueIndex('wallet_withdrawal_crypto_tx_hash_idx')
      .on(table.payoutTransactionHash)
      .where(sql`${table.payoutTransactionHash} IS NOT NULL`),

    index('wallet_withdrawal_reseller_created_idx').on(
      table.resellerUserId,
      table.createdAt,
    ),

    index('wallet_withdrawal_status_created_idx').on(
      table.status,
      table.createdAt,
    ),

    index('wallet_withdrawal_reviewer_idx').on(table.reviewedBy),

    index('wallet_withdrawal_bank_country_idx').on(table.bankCountryId),
  ],
);

// Confidential supplier quotations. Never expose these records to resellers.
export const supplierCostQuotes = pgTable(
  'supplier_cost_quotes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productVariantId: uuid('product_variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict' }),
    supplierName: text('supplier_name').notNull(),
    quotedAmount: numeric('quoted_amount', { precision: 20, scale: 8 }).notNull(),
    currencyCode: text('currency_code').notNull(),
    usdEquivalent: numeric('usd_equivalent', { precision: 20, scale: 8 }).notNull(),
    quoteDate: date('quote_date', { mode: 'string' }).notNull().defaultNow(),
    validUntil: date('valid_until', { mode: 'string' }),
    sourceReference: text('source_reference'),
    sourceUrl: text('source_url'),
    notes: text('notes'),
    recordedBy: uuid('recorded_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (table) => [
    check('supplier_cost_quotes_amount_positive', sql`${table.quotedAmount} > 0`),
    check('supplier_cost_quotes_usd_positive', sql`${table.usdEquivalent} > 0`),
    check(
      'supplier_cost_quotes_currency_code',
      sql`${table.currencyCode} ~ '^[A-Z]{3}$'`,
    ),
    check(
      'supplier_cost_quotes_valid_dates',
      sql`${table.validUntil} IS NULL OR ${table.validUntil} >= ${table.quoteDate}`,
    ),
    index('supplier_cost_quotes_variant_date_idx').on(
      table.productVariantId,
      table.quoteDate,
      table.createdAt,
    ),
    index('supplier_cost_quotes_supplier_idx').on(table.supplierName),
  ],
);

// Reseller storefront selling prices. These are separate from supplier costs
// and the platform's country-specific wholesale prices.
export const shopProductPrices = pgTable(
  'shop_product_prices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'restrict' }),
    productVariantId: uuid('product_variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict' }),
    countryId: uuid('country_id')
      .notNull()
      .references(() => countries.id, { onDelete: 'restrict' }),
    sellingPriceUsdt: numeric('selling_price_usdt', {
      precision: 20,
      scale: 8,
    }).notNull(),
    createdBy: uuid('created_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check('shop_product_prices_positive', sql`${table.sellingPriceUsdt} > 0`),
    uniqueIndex('shop_product_prices_shop_variant_country_unique').on(
      table.shopId,
      table.productVariantId,
      table.countryId,
    ),
    index('shop_product_prices_variant_country_idx').on(
      table.productVariantId,
      table.countryId,
    ),
  ],
);



// CUSTOMER ORDERS - 0017
import * as pgCoreOrders from 'drizzle-orm/pg-core';

export const customerOrderStatusEnum = pgCoreOrders.pgEnum(
  'customer_order_status',
  ['pending_payment_review', 'paid', 'dispatched', 'in_transit', 'delivered', 'completed', 'cancelled'],
);

export const customerOrderPaymentStatusEnum = pgCoreOrders.pgEnum(
  'customer_order_payment_status',
  ['pending', 'verified', 'rejected'],
);

export const customerOrderPaymentMethodEnum = pgCoreOrders.pgEnum(
  'customer_order_payment_method',
  ['bank_transfer', 'usdt'],
);

export const customerOrderAllocationStatusEnum = pgCoreOrders.pgEnum(
  'customer_order_allocation_status',
  ['reserved', 'released', 'consumed'],
);

export const customerOrders = pgCoreOrders.pgTable(
  'customer_orders',
  {
    id: pgCoreOrders.uuid('id').defaultRandom().primaryKey(),
    orderNumber: pgCoreOrders.text('order_number').notNull().unique(),

    shopId: pgCoreOrders.uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'restrict' }),

    customerUserId: pgCoreOrders.uuid('customer_user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    resellerUserId: pgCoreOrders.uuid('reseller_user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    status: customerOrderStatusEnum('status')
      .notNull()
      .default('pending_payment_review'),

    subtotalUsdt: pgCoreOrders.numeric('subtotal_usdt', {
      precision: 20,
      scale: 8,
    }).notNull(),

    deliveryChargeUsdt: pgCoreOrders.numeric('delivery_charge_usdt', {
      precision: 20,
      scale: 8,
    }).notNull().default('0'),

    totalUsdt: pgCoreOrders.numeric('total_usdt', {
      precision: 20,
      scale: 8,
    }).notNull(),

    currency: pgCoreOrders.text('currency').notNull().default('USDT'),

    recipientName: pgCoreOrders.text('recipient_name').notNull(),
    recipientPhone: pgCoreOrders.text('recipient_phone').notNull(),

    deliveryCountryId: pgCoreOrders.uuid('delivery_country_id')
      .references(() => countries.id, { onDelete: 'restrict' }),

    deliveryCountryName: pgCoreOrders.text('delivery_country_name').notNull(),
    streetAddress: pgCoreOrders.text('street_address').notNull(),
    addressLine2: pgCoreOrders.text('address_line_2'),
    city: pgCoreOrders.text('city').notNull(),
    stateProvince: pgCoreOrders.text('state_province'),
    postalCode: pgCoreOrders.text('postal_code'),
    deliveryInstructions: pgCoreOrders.text('delivery_instructions'),

    idempotencyKey: pgCoreOrders.text('idempotency_key').notNull().unique(),

    paidAt: pgCoreOrders.timestamp('paid_at', { withTimezone: true }),
    dispatchedAt: pgCoreOrders.timestamp('dispatched_at', { withTimezone: true }),
    courierName: pgCoreOrders.text('courier_name'),
    trackingNumber: pgCoreOrders.text('tracking_number'),
    trackingUrl: pgCoreOrders.text('tracking_url'),
    dispatchNote: pgCoreOrders.text('dispatch_note'),
    inTransitAt: pgCoreOrders.timestamp('in_transit_at', { withTimezone: true }),
    deliveredAt: pgCoreOrders.timestamp('delivered_at', { withTimezone: true }),
    cancelledAt: pgCoreOrders.timestamp('cancelled_at', { withTimezone: true }),

    reviewedBy: pgCoreOrders.uuid('reviewed_by')
      .references(() => profiles.id, { onDelete: 'restrict' }),

    reviewedAt: pgCoreOrders.timestamp('reviewed_at', { withTimezone: true }),
    cancellationReason: pgCoreOrders.text('cancellation_reason'),

    settlementLedgerTransactionId: pgCoreOrders.uuid(
      'settlement_ledger_transaction_id',
    ).unique().references(() => ledgerTransactions.id, {
      onDelete: 'restrict',
    }),

    createdAt: pgCoreOrders.timestamp('created_at', {
      withTimezone: true,
    }).notNull().defaultNow(),

    updatedAt: pgCoreOrders.timestamp('updated_at', {
      withTimezone: true,
    }).notNull().defaultNow(),
  },
  (table) => [
    pgCoreOrders.index('customer_orders_customer_idx')
      .on(table.customerUserId, table.createdAt),

    pgCoreOrders.index('customer_orders_reseller_idx')
      .on(table.resellerUserId, table.status, table.createdAt),

    pgCoreOrders.index('customer_orders_shop_idx')
      .on(table.shopId, table.createdAt),
  ],
);

export const customerOrderItems = pgCoreOrders.pgTable(
  'customer_order_items',
  {
    id: pgCoreOrders.uuid('id').defaultRandom().primaryKey(),

    orderId: pgCoreOrders.uuid('order_id')
      .notNull()
      .references(() => customerOrders.id, { onDelete: 'restrict' }),

    productId: pgCoreOrders.uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),

    productVariantId: pgCoreOrders.uuid('product_variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict' }),

    countryId: pgCoreOrders.uuid('country_id')
      .notNull()
      .references(() => countries.id, { onDelete: 'restrict' }),

    productNameSnapshot: pgCoreOrders.text('product_name_snapshot').notNull(),
    variantNameSnapshot: pgCoreOrders.text('variant_name_snapshot').notNull(),
    skuSnapshot: pgCoreOrders.text('sku_snapshot').notNull(),
    destinationCountryNameSnapshot: pgCoreOrders.text(
      'destination_country_name_snapshot',
    ).notNull(),

    quantity: pgCoreOrders.integer('quantity').notNull(),

    unitPriceUsdt: pgCoreOrders.numeric('unit_price_usdt', {
      precision: 20,
      scale: 8,
    }).notNull(),

    lineTotalUsdt: pgCoreOrders.numeric('line_total_usdt', {
      precision: 20,
      scale: 8,
    }).notNull(),

    createdAt: pgCoreOrders.timestamp('created_at', {
      withTimezone: true,
    }).notNull().defaultNow(),
  },
  (table) => [
    pgCoreOrders.index('customer_order_items_order_idx').on(table.orderId),
  ],
);

export const customerOrderPayments = pgCoreOrders.pgTable(
  'customer_order_payments',
  {
    id: pgCoreOrders.uuid('id').defaultRandom().primaryKey(),

    orderId: pgCoreOrders.uuid('order_id')
      .notNull()
      .unique()
      .references(() => customerOrders.id, { onDelete: 'restrict' }),

    paymentMethod: customerOrderPaymentMethodEnum('payment_method').notNull(),

    status: customerOrderPaymentStatusEnum('status')
      .notNull()
      .default('pending'),

    paymentReference: pgCoreOrders.text('payment_reference'),
    paymentAsset: pgCoreOrders.text('payment_asset'),
    paymentNetwork: pgCoreOrders.text('payment_network'),

    paymentAmount: pgCoreOrders.numeric('payment_amount', {
      precision: 20,
      scale: 8,
    }),

    paymentLocalAmount: pgCoreOrders.numeric('payment_local_amount', {
      precision: 20,
      scale: 8,
    }),

    paymentLocalCurrency: pgCoreOrders.text('payment_local_currency'),

    exchangeRateUsdt: pgCoreOrders.numeric('exchange_rate_usdt', {
      precision: 20,
      scale: 8,
    }),

    amountUsdt: pgCoreOrders.numeric('amount_usdt', {
      precision: 20,
      scale: 8,
    }),

    proofStoragePath: pgCoreOrders.text('proof_storage_path').notNull(),

    reviewedBy: pgCoreOrders.uuid('reviewed_by')
      .references(() => profiles.id, { onDelete: 'restrict' }),

    reviewedAt: pgCoreOrders.timestamp('reviewed_at', {
      withTimezone: true,
    }),

    reviewReason: pgCoreOrders.text('review_reason'),

    ledgerTransactionId: pgCoreOrders.uuid('ledger_transaction_id')
      .unique()
      .references(() => ledgerTransactions.id, { onDelete: 'restrict' }),

    createdAt: pgCoreOrders.timestamp('created_at', {
      withTimezone: true,
    }).notNull().defaultNow(),

    updatedAt: pgCoreOrders.timestamp('updated_at', {
      withTimezone: true,
    }).notNull().defaultNow(),
  },
  (table) => [
    pgCoreOrders.index('customer_order_payments_status_idx')
      .on(table.status, table.createdAt),
  ],
);

export const customerOrderStockAllocations = pgCoreOrders.pgTable(
  'customer_order_stock_allocations',
  {
    id: pgCoreOrders.uuid('id').defaultRandom().primaryKey(),

    orderItemId: pgCoreOrders.uuid('order_item_id')
      .notNull()
      .references(() => customerOrderItems.id, { onDelete: 'restrict' }),

    lotId: pgCoreOrders.uuid('lot_id')
      .notNull()
      .references(() => resellerEntitlementLots.id, {
        onDelete: 'restrict',
      }),

    quantity: pgCoreOrders.integer('quantity').notNull(),

    status: customerOrderAllocationStatusEnum('status')
      .notNull()
      .default('reserved'),

    reserveMovementId: pgCoreOrders.uuid('reserve_movement_id')
      .unique()
      .references(() => resellerEntitlementMovements.id, {
        onDelete: 'restrict',
      }),

    releaseMovementId: pgCoreOrders.uuid('release_movement_id')
      .unique()
      .references(() => resellerEntitlementMovements.id, {
        onDelete: 'restrict',
      }),

    consumeMovementId: pgCoreOrders.uuid('consume_movement_id')
      .unique()
      .references(() => resellerEntitlementMovements.id, {
        onDelete: 'restrict',
      }),

    createdAt: pgCoreOrders.timestamp('created_at', {
      withTimezone: true,
    }).notNull().defaultNow(),

    updatedAt: pgCoreOrders.timestamp('updated_at', {
      withTimezone: true,
    }).notNull().defaultNow(),
  },
  (table) => [
    pgCoreOrders.index('customer_order_allocations_item_idx')
      .on(table.orderItemId),

    pgCoreOrders.index('customer_order_allocations_lot_idx')
      .on(table.lotId, table.status),
  ],
);

// ============================================================
// MERCALOOP MESSAGING - 0021
// Product conversations and private customer support.
// ============================================================

export const messagingConversationTypeEnum = pgEnum(
  'messaging_conversation_type',
  ['product_chat', 'support'],
);

export const messagingConversationStatusEnum = pgEnum(
  'messaging_conversation_status',
  ['open', 'pending', 'resolved'],
);

export const messagingRequesterTypeEnum = pgEnum(
  'messaging_requester_type',
  ['customer', 'reseller'],
);

export const messagingParticipantRoleEnum = pgEnum(
  'messaging_participant_role',
  ['customer', 'reseller', 'support_agent'],
);

export const messagingConversations = pgTable(
  'messaging_conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    type: messagingConversationTypeEnum('type').notNull(),

    status: messagingConversationStatusEnum('status')
      .notNull()
      .default('open'),

    requesterUserId: uuid('requester_user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    requesterType: messagingRequesterTypeEnum('requester_type')
      .notNull(),

    resellerUserId: uuid('reseller_user_id')
      .references(() => profiles.id, { onDelete: 'restrict' }),

    shopId: uuid('shop_id')
      .references(() => shops.id, { onDelete: 'restrict' }),

    productId: uuid('product_id')
      .references(() => products.id, { onDelete: 'restrict' }),

    productVariantId: uuid('product_variant_id')
      .references(() => productVariants.id, { onDelete: 'restrict' }),

    orderId: uuid('order_id')
      .references(() => customerOrders.id, { onDelete: 'restrict' }),

    subject: text('subject'),

    lastMessageAt: timestamp('last_message_at', {
      withTimezone: true,
    }),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('messaging_conversations_requester_idx')
      .on(table.requesterUserId, table.status, table.updatedAt),

    index('messaging_conversations_reseller_idx')
      .on(table.resellerUserId, table.status, table.updatedAt),

    index('messaging_conversations_shop_idx')
      .on(table.shopId, table.createdAt),

    index('messaging_conversations_type_status_idx')
      .on(table.type, table.status, table.updatedAt),

    index('messaging_conversations_order_idx')
      .on(table.orderId),
  ],
);

export const messagingConversationParticipants = pgTable(
  'messaging_conversation_participants',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => messagingConversations.id, {
        onDelete: 'cascade',
      }),

    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    role: messagingParticipantRoleEnum('role').notNull(),

    lastReadAt: timestamp('last_read_at', {
      withTimezone: true,
    }),

    joinedAt: timestamp('joined_at', {
      withTimezone: true,
    }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('messaging_participants_conversation_user_unique')
      .on(table.conversationId, table.userId),

    index('messaging_participants_user_idx')
      .on(table.userId, table.lastReadAt),
  ],
);

export const messagingMessages = pgTable(
  'messaging_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => messagingConversations.id, {
        onDelete: 'cascade',
      }),

    senderUserId: uuid('sender_user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),

    body: text('body').notNull(),

    createdAt: createdAt(),
  },
  (table) => [
    index('messaging_messages_conversation_created_idx')
      .on(table.conversationId, table.createdAt),

    index('messaging_messages_sender_idx')
      .on(table.senderUserId, table.createdAt),

    check(
      'messaging_messages_body_length_check',
      sql`char_length(trim(${table.body})) BETWEEN 1 AND 5000`,
    ),
  ],
);
