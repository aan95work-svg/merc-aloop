# MercaLoop — Database Schema and Implementation Plan

**Status:** Revised database design aligned with the prepaid reseller-entitlement model, manual partner-store fulfilment, wallet accounting and financial approval workflows.

**Updated:** 26 November 2026

**Implementation status:** Seven migrations have been applied and verified in the MercaLoop Supabase database. The implemented database foundation contains 26 tables. The remaining tables and workflows in this document are planned and must not be treated as implemented.

---

## 1. Database principles

- PostgreSQL is the source of truth.
- Use UUID primary keys for internal entities. Keep the human-readable MercaLoop UID separate and unique.
- Use `NUMERIC`/decimal types for monetary amounts with explicit precision and scale for USDT. Never use floating-point types for money.
- Store timestamps in UTC.
- Add `created_at` and `updated_at` where relevant. Preserve immutable historical snapshots for prices and financial events.
- Use foreign keys, unique constraints, check constraints and indexes for data integrity.
- All financial, reseller-entitlement, reservation and settlement mutations must be transactional and idempotent.
- Use soft deactivation for users, products, partners and configurations when historical references must remain valid.
- Never cascade-delete financial ledger history.
- **Critical separation:** Reseller prepaid selling entitlements are not physical partner-store stock. Never combine these into one quantity or imply that the reseller physically possesses the products.
- Financial approvals must be enforced by the NestJS backend. Hiding buttons in the admin interface is not sufficient authorization.
- Posted ledger transactions and completed entitlement movements must be immutable.
- Every sensitive financial action must have an auditable record.

## 2. Current implementation status

### 2.1 Implemented database migrations

The following seven migrations have already been generated, manually applied through Supabase SQL Editor and verified.

| Migration | Main purpose | Status |
|---|---|---|
| `0000_young_hiroim.sql` | Identity, profiles, roles, permissions, shops and admin audit logs | Applied |
| `0001_greedy_trish_tilby.sql` | Countries, serviceability and partner stores/locations | Applied |
| `0002_purple_mathemanic.sql` | Brands, categories, products, variants and images | Applied |
| `0003_melted_thunderball.sql` | Manual partner product availability | Applied |
| `0004_yummy_jamie_braddock.sql` | Country-specific product variant prices | Applied |
| `0005_material_vanisher.sql` | Reseller entitlement purchases, purchase items, lots and movements | Applied |
| `0006_lonely_scalphunter.sql` | Financial accounts, wallets and immutable ledger | Applied |

These migrations created the following 26 tables:

**Identity and shops**
- `profiles`
- `roles`
- `permissions`
- `role_permissions`
- `user_roles`
- `shops`
- `admin_audit_logs`

**Countries and partner network**
- `countries`
- `country_serviceability`
- `partner_stores`
- `partner_store_locations`

**Product catalogue**
- `brands`
- `categories`
- `products`
- `product_variants`
- `product_images`

**Partner availability and pricing**
- `partner_product_availability`
- `product_variant_country_prices`

**Reseller entitlements**
- `reseller_entitlement_purchases`
- `reseller_entitlement_purchase_items`
- `reseller_entitlement_lots`
- `reseller_entitlement_movements`

**Wallet and accounting**
- `financial_accounts`
- `wallet_accounts`
- `ledger_transactions`
- `ledger_entries`

### 2.2 Implemented database protections

The database already includes important protections:

- Custom protection for immutable ledger transactions and entries.
- Ledger posting validation requiring at least two entries and balanced, nonzero debit and credit totals.
- Protection against editing or deleting entitlement movement records.
- Validation of entitlement lot creation against completed purchases.
- Unique constraints and indexes for important records.
- A custom foreign key from `profiles.id` to Supabase `auth.users.id`.

The existing ledger and entitlement triggers have been verified as enabled.

Important distinctions:

- The Drizzle schema describes the tables and ordinary constraints, but some custom SQL protections are maintained separately in the applied migrations.
- The custom `profiles.id` foreign key to `auth.users.id` is maintained through SQL and is not represented as an ordinary Drizzle reference.
- The current schema does not establish every business rule described in this document. Some require backend services, additional database constraints or triggers.
- A unique constraint on `profiles.uid` exists, but immutability of that value still needs an explicit database or backend safeguard.
- The current price constraints prevent duplicate effective start times and multiple open-ended prices for a variant/country. They do not independently guarantee that all effective date periods are non-overlapping.

### 2.3 Important implementation distinction

The following are not yet complete just because their underlying tables or foundations exist:

- Full deposit approval and wallet funding workflows.
- Complete entitlement purchase integration with wallet debits.
- Entitlement reservation and consumption services.
- Customer orders and payments.
- Delivery verification and settlement calculations.
- Manual reseller settlement approvals.
- Manual partner payment approvals.
- Manual customer refund approvals.
- Complete financial audit and authorization workflows.
- Production authentication, authorization and Row Level Security policies.

Do not create duplicate versions of tables that already exist. Review the current Drizzle schema and applied migrations before designing any new migration.

---

## 3. Identity and access

### `profiles` — Implemented

Actual fields:

- `id` UUID primary key, references Supabase `auth.users.id` through the custom SQL foreign key.
- `uid` unique, required, human-readable MercaLoop identifier.
- `display_name`.
- `phone`.
- `country_code`.
- `status`.
- `created_at`.
- `updated_at`.

The current database has a unique constraint on `uid`.

**Future safeguard:** The application or database must prevent unauthorized changes to an established MercaLoop UID. The current Drizzle schema does not independently enforce UID immutability.

### `roles`, `permissions`, `role_permissions`, `user_roles` — Implemented

Roles and permissions are stored separately.

Actual structures:

**`roles`**
- `id`
- `name`
- `slug`
- `description`
- `is_system_role`
- `created_at`

**`permissions`**
- `id`
- `name`
- `permission_key`
- `description`
- `created_at`

**`role_permissions`**
- `role_id`
- `permission_id`
- `created_at`

**`user_roles`**
- `user_id`
- `role_id`
- `assigned_at`
- `assigned_by`

The platform needs these role categories:

- Super Admin.
- Admin and operations staff.
- Reseller.
- Customer.

A partner-store owner/contact does not need a MercaLoop platform account in the MVP.

A user may have multiple roles only when explicitly permitted by product rules.

**Super Admin responsibilities:**

- Manage administrative users.
- Assign and revoke administrative roles.
- Assign and revoke individual financial approval permissions.
- Control which authorized administrators can perform sensitive financial actions.
- Review financial audit history.

**Important:** A normal Admin role must not automatically grant every financial approval permission.

### 3.1 Separate financial permissions

The following permissions must be independent of one another:

| Permission | Allowed action |
|---|---|
| Partner Payment Approval | Approve payments owed to partners |
| Reseller Settlement Approval | Approve reseller wallet settlements |
| Customer Refund Approval | Approve customer refunds |

Additional permissions will be required for other sensitive actions, including:

- Deposit verification and approval.
- Wallet adjustments.
- Payment investigation and verification.
- Settlement holds and rejections.
- Other financial configuration and administrative actions.

The exact permission records and identifiers must be defined when implementing the authorization workflow. Do not assume that one financial permission grants another.

**Authorization requirements:**

- Super Admin controls who receives each permission.
- Permissions must be checked on the server for every protected action.
- A user cannot approve their own financial action unless a separately approved policy explicitly allows it.
- The frontend must not be treated as the security boundary.
- Unauthorized actions must be rejected and recorded where appropriate.

### `admin_audit_logs` — Implemented, with future extensions as required

Actual fields:

- `id`
- `actor_user_id`
- `action`
- `target_type`
- `target_id`
- `request_id`
- `before_data`
- `after_data`
- `reason`
- `created_at`

The current table supports basic administrative audit records.

The audit system must also record, through appropriate structured fields or safe metadata:

- Acting admin/user ID.
- Action.
- Target type and target ID.
- Timestamp.
- Request/correlation ID where available.
- Safe before/after metadata.
- Reason.
- Related order, settlement, payment, refund or transaction reference where applicable.
- Relevant amount and currency for financial operations.

Every sensitive financial action must record who performed it, what happened, when it happened and why.

Never store passwords, tokens, private keys, seed phrases or other secrets in audit metadata.

Additional fields or related audit records may be required when financial workflows are implemented. Do not assume they already exist.

---

## 4. Shops, countries and partner network

### `shops` — Implemented

Actual fields:

- `id` UUID primary key.
- `owner_user_id` references `profiles.id`.
- `slug` unique.
- `name`.
- `status`.
- `storefront_config`.
- `created_at`.
- `updated_at`.

The current schema enforces one shop per owner through a unique constraint on `owner_user_id`.

The slug has a unique constraint. Normalization rules, such as converting to lowercase and removing invalid characters, must be enforced by the application or an additional database safeguard.

MVP constraint: one shop per reseller unless multiple shops are explicitly approved later.

### `countries`, `country_serviceability` — Implemented

**`countries`** contains:

- `id`
- `iso2_code`
- `iso3_code`
- `name`
- `created_at`
- `updated_at`

**`country_serviceability`** contains:

- `id`
- `country_id`
- `status`
- `notes`
- `updated_by`
- `created_at`
- `updated_at`

The database supports:

- Country ISO codes.
- Display name.
- Enablement and serviceability status.
- Admin-configured destination coverage.

Optional future extensions may include regions, cities and postal zones.

A destination must not be enabled merely because the website is accessible there.

Checkout must validate destination serviceability before accepting an order.

### `partner_stores`, `partner_store_locations` — Implemented

Partner stores are independent local businesses owned by friends, family or other approved partners.

**`partner_stores` actual fields:**

- `id`
- `name`
- `slug`
- `business_name`
- `status`
- `internal_notes`
- `created_at`
- `updated_at`

**`partner_store_locations` actual fields:**

- `id`
- `partner_store_id`
- `country_id`
- `location_name`
- `address_line_1`
- `address_line_2`
- `city`
- `region`
- `postal_code`
- `contact_name`
- `contact_phone`
- `contact_email`
- `is_primary`
- `status`
- `internal_notes`
- `created_at`
- `updated_at`

The database supports multiple locations per partner store and a partial unique index allowing only one primary location per partner store.

Private addresses and location information must be restricted to authorized operations staff.

Operating schedules, delivery instructions and additional partner contact management may be added later if required.

### Planned: `partner_contacts`

- `id` UUID primary key.
- `partner_store_id` reference.
- Optional `partner_store_location_id` reference.
- Contact name, phone and email.
- Preferred contact method.
- Status and internal notes.

Access must be restricted to authorized operations/admin staff.

The current location table already contains basic contact fields. Create a separate contact table only if multiple contacts or independent contact management are actually required.

### `partner_product_availability` — Implemented

Actual fields:

- `id`
- `partner_store_location_id`
- `product_variant_id`
- `status`
- `last_checked_at`
- `last_checked_by`
- `internal_notes`
- `created_at`
- `updated_at`

The status values are:

- `unverified`
- `available`
- `limited`
- `unavailable`
- `confirmation_required`

Important distinctions:

- There is no reported quantity field in the current table.
- `last_checked_at` is a single timestamp, not separate partner-reported and admin-verified timestamps.
- `last_checked_by` identifies the profile recorded as the checker.
- The table does not independently record a full availability history.

Partner availability information is manually maintained and may become stale.

It is not live API data and must not be treated as guaranteed physical stock.

Manual, order-specific confirmation is required before fulfilment is committed.

If quantity reporting or a detailed verification history becomes necessary, review the existing design before adding fields or a related history table.

### Optional future: `partner_stock_movements`

Add only if MercaLoop decides to maintain a formal physical stock ledger for partner locations.

Keep it completely separate from reseller entitlement movements.

Do not automatically decrement partner-store stock in the MVP without a reliable partner confirmation process.

---

## 5. Central product catalogue

### `brands`, `categories`, `products`, `product_variants`, `product_images` — Implemented

The existing catalogue supports:

- Brands.
- Product categories and optional parent categories.
- Products and descriptions.
- Product variants and SKUs.
- Product and variant images.
- Status and timestamps.

Important relationships:

- Products reference categories.
- Products may reference brands.
- Variants reference products.
- Images reference products and may optionally reference a variant.

Future application safeguards must prevent:

- Circular category hierarchies.
- Invalid product/variant relationships.
- Images being attached to unrelated products or variants.
- Duplicate SKUs where uniqueness is required.

The current database has a unique SKU constraint and a partial unique index for one default variant per product.

### `product_variant_country_prices` — Implemented

This table stores country-specific product variant prices in USDT.

Actual fields:

- `id`
- `product_variant_id`
- `country_id`
- `price_usdt`
- `effective_from`
- `effective_until`
- `created_by`
- `created_at`
- `internal_notes`

Price records have effective periods and historical records must be preserved.

The current database includes:

- Positive price validation.
- Effective end date must be later than the start date when supplied.
- Unique effective start time for a product variant and country.
- A partial unique index allowing only one open-ended price for a product variant and country.

Rules:

- Historical reseller purchase lots must preserve the actual wholesale unit price paid.
- Future catalogue price changes must never rewrite historical purchase costs.
- The backend must prevent overlapping effective price periods.
- When creating a new open-ended price, the previous open-ended price must be closed safely within a transaction.
- Never delete historical price records simply because a new price becomes active.

**Important:** The current unique indexes do not independently prevent every possible overlap between effective date ranges. Add transactional application checks and, if appropriate, a database exclusion constraint or equivalent protection before production pricing workflows.

---

## 6. Reseller prepaid inventory entitlements

The reseller prepays for the commercial right and quantity to list and sell a product through MercaLoop.

The actual physical products remain with local partner stores.

These database tables track reseller selling entitlements, not physical custody.

### `reseller_entitlement_purchases` — Implemented

Actual fields:

- `id`
- `reseller_user_id`
- `purchase_number`
- `status`
- `idempotency_key`
- `total_amount_usdt`
- `completed_at`
- `created_at`
- `updated_at`

The purchase status values are:

- `pending_payment`
- `completed`
- `failed`
- `cancelled`

Represents one prepaid purchase of product quantities.

The table has:

- Unique purchase number.
- Unique idempotency key per reseller.
- Positive total amount validation.

The current table does not contain separate actor/source metadata or a ledger transaction reference.

A completed purchase must have the appropriate wallet ledger transaction. The relationship and consistency must be enforced by the future purchase service and approved database design.

### `reseller_entitlement_purchase_items` — Implemented

Actual fields:

- `id`
- `purchase_id`
- `product_variant_id`
- `country_id`
- `country_price_id`
- `quantity`
- `unit_price_usdt`
- `line_total_usdt`
- `created_at`

Each item records:

- Product variant.
- Destination country.
- Optional country price reference.
- Purchased quantity.
- Historical wholesale unit price snapshot.
- Line total.

The database checks:

- Quantity is positive.
- Unit price is positive.
- Line total equals quantity multiplied by unit price.

Each purchase item creates its corresponding historical entitlement lot after successful purchase completion.

Historical wholesale prices must never be overwritten by later catalogue price changes.

The total purchase amount must be reconciled against the sum of purchase item totals by the purchase service.

### `reseller_entitlement_lots` — Implemented

Actual fields:

- `id`
- `purchase_item_id`
- `reseller_user_id`
- `product_variant_id`
- `country_id`
- `purchased_quantity`
- `available_quantity`
- `reserved_quantity`
- `consumed_quantity`
- `adjusted_quantity`
- `unit_cost_usdt`
- `created_at`
- `updated_at`

Each lot represents a separate prepaid purchase quantity and historical cost.

Multiple lots may exist for the same reseller, product variant and destination country when the reseller purchases at different prices.

The current table includes:

- One unique lot per purchase item.
- Positive purchased quantity validation.
- Non-negative available, reserved and consumed quantity validation.
- Positive unit cost validation.
- A quantity-balance constraint.

The current quantity relationship is:

`available_quantity + reserved_quantity + consumed_quantity = purchased_quantity + adjusted_quantity`

The `adjusted_quantity` field is part of the balance calculation. Its permitted values and adjustment behaviour must be enforced by the entitlement service and reviewed before production.

Important differences from the planned business terminology:

- The current table uses `consumed_quantity`, not `sold_quantity`.
- There is no separate lot status field.
- There is no separate purchase timestamp on the lot.
- Purchase timing can be obtained through the related purchase record.

Rules:

- The reseller, product variant and country must match the referenced purchase item.
- Available, reserved and consumed quantities are transactionally maintained.
- Every quantity change must create the corresponding immutable entitlement movement in the same transaction.
- A lot quantity must never be changed without its corresponding movement record.
- Lot counters must be reconcilable against the complete movement history.
- Purchase, reservation, release, consumption and authorized adjustment operations must use appropriate transaction and row-locking protections.
- Negative available or reserved quantities are not permitted.

**TBD:** Inventory lot consumption and cost-allocation policy, such as FIFO, before profit reporting is implemented.

### Planned: `reseller_product_entitlements`

The current purchase and lot foundations exist, but the aggregate entitlement model must be reviewed against the implemented schema before adding this table.

If implemented as a separate table, it should contain:

- `id` UUID primary key.
- `reseller_user_id` reference.
- `product_variant_id` reference.
- Destination country or an explicitly defined country relationship.
- Status.
- `created_at`, `updated_at`.
- Appropriate unique constraint for the chosen reseller/product/country model.

It represents the reseller's aggregate commercial entitlement to list and sell a product variant in an eligible destination country.

It does not represent physical partner-store stock.

Available, reserved and consumed quantities must be derived from or reconciled against the underlying lots and immutable movements.

Do not create this table until the team confirms that an aggregate record is necessary. Existing lots already contain reseller, product variant and country information.

### Planned: `shop_listings`

- `id` UUID primary key.
- `shop_id` reference.
- Reseller entitlement or another approved entitlement reference.
- `retail_price` using NUMERIC.
- Currency.
- Visibility/status.
- `created_at`, `updated_at`.
- Appropriate unique constraint for the selected shop and entitlement relationship.

Backend must verify that the entitlement belongs to the owner of the shop.

Listing quantity must be calculated from or constrained by the reseller's available entitlement.

An independently editable listing quantity must never exceed available entitlement.

A listing does not guarantee partner stock in every destination country.

Checkout must validate destination coverage, and partner confirmation follows manually.

Never expose wholesale unit cost or internal partner information publicly.

Before migration, decide whether listings should reference an aggregate entitlement or derive availability directly from entitlement lots.

### `reseller_entitlement_movements` — Implemented

The current movement type values are:

- `purchase`
- `reserve`
- `release`
- `consume`
- `adjustment_increase`
- `adjustment_decrease`

Actual fields:

- `id`
- `lot_id`
- `movement_type`
- `quantity`
- `idempotency_key`
- `reference_type`
- `reference_id`
- `actor_user_id`
- `reason`
- `created_at`

Important differences:

- The movement table stores `lot_id`, not separate reseller and product variant columns.
- Reseller, product variant and country details are obtained through the related lot.
- The current movement enum does not include a return movement type.
- The current table does not contain a separate purchase reference column; references are represented by `reference_type` and `reference_id`.

The current database includes immutable movement records and lot-creation protections.

Rules:

- A purchase movement increases available entitlement.
- A reservation transfers quantity from available to reserved.
- A release transfers quantity from reserved back to available.
- A sale/consumption movement transfers quantity from reserved to consumed.
- Authorized adjustments require appropriate movement types and reasons.
- Return handling must not be treated as implemented until an approved return movement and quantity policy are designed.
- Every movement and corresponding lot counter update must happen in the same database transaction.
- Movement idempotency keys must prevent repeated processing.
- Completed movement records must never be silently edited or deleted.

### Optional future: `reseller_inventory_balances`

An aggregate/cache keyed by reseller, product variant and destination country may be added for faster display.

If implemented, it must be transactionally updated and reconcilable against inventory lots and immutable entitlement movements.

A cached balance must never become the sole source of truth.

Never use this table to represent partner-store physical stock.

---

## 7. Wallet, deposits and accounting

### `wallet_accounts` — Implemented

Actual fields:

- `id`
- `user_id`
- `financial_account_id`
- `currency`
- `status`
- `created_at`
- `updated_at`

The current schema enforces:

- One wallet per user.
- One wallet per linked financial account.
- USDT as the supported currency.
- Wallet status values: `active`, `frozen`, `closed`.

The wallet balance must be calculated from posted ledger entries.

A cached balance may be introduced later, but it must never be the sole source of financial truth.

Frozen and closed wallets may remain readable, but money movements must respect their status.

The wallet service must enforce that only users with the reseller role can create or access reseller wallets.

### `financial_accounts` — Implemented

The current database supports financial account records with:

- `id`
- `code`
- `name`
- `account_type`
- `currency`
- `is_system_account`
- `is_active`
- `created_at`
- `updated_at`

Supported account types:

- `asset`
- `liability`
- `equity`
- `revenue`
- `expense`

The current schema restricts currency to USDT.

The final chart of accounts still requires review.

Potential account categories include:

- Reseller wallet liabilities.
- Platform payment/crypto clearing.
- Deposit clearing.
- Customer payment clearing.
- Order proceeds clearing.
- Partner payable/clearing.
- Fee revenue.
- Deferred platform income or contract liability.
- Other approved accounting accounts.

Do not finalize account codes or revenue recognition rules without reviewing the accounting design.

### `ledger_transactions`, `ledger_entries` — Implemented

The ledger is the source of truth for wallet balances and financial movements.

**`ledger_transactions` actual fields:**

- `id`
- `transaction_number`
- `transaction_type`
- `status`
- `idempotency_key`
- `reference_type`
- `reference_id`
- `description`
- `created_by`
- `posted_at`
- `created_at`

Supported transaction types:

- `wallet_deposit`
- `wallet_withdrawal`
- `entitlement_purchase`
- `sale_settlement`
- `platform_fee`
- `refund`
- `adjustment`
- `reversal`

Supported statuses:

- `draft`
- `posted`

**`ledger_entries` actual fields:**

- `id`
- `transaction_id`
- `financial_account_id`
- `direction`
- `amount`
- `currency`
- `created_at`

The current schema supports debit/credit directions and USDT amounts.

Rules:

- Transactions must balance for each currency.
- A transaction must have at least two entries.
- Draft transactions may be created and completed through the approved posting process.
- Posted transactions and entries must be immutable.
- Corrections must use new compensating transactions.
- All money-moving operations must be idempotent.
- Wallet balances must be calculated from posted ledger entries.
- Never directly overwrite a wallet balance.

The database triggers protect posted ledger transactions and entries and validate balanced posting.

### 7.1 Reseller prepaid purchase accounting

**Selected approach: Option 1 — Deferred platform income / contract liability.**

When a reseller prepays for entitlement quantities:

- The wallet is debited once for the approved purchase cost.
- The purchase is recorded.
- The corresponding entitlement lots and purchase movements are created.
- The accounting treatment records the applicable amount as deferred platform income/contract liability for unused entitlements, subject to the approved accounting mapping.
- The wholesale cost is preserved in the purchase item and lot history.

When the entitlement is used or the applicable earning condition occurs, the relevant deferred amount may be recognized as platform income according to the approved accounting policy.

Important:

- Do not automatically recognize all prepaid purchase money as earned income merely because the reseller paid.
- Do not deduct the wholesale purchase cost again when a customer order is settled.
- Do not use reseller wholesale price as an assumed partner compensation amount.
- Recognition rules must be reviewed by an accountant before production.

This is a provisional accounting design, not a final accounting opinion.

### 7.2 Customer sale and reseller settlement accounting

The reseller's customer sale proceeds are handled separately from the original entitlement purchase.

The intended settlement amount is:

**Eligible customer sale proceeds − separately configured and disclosed reseller fees/adjustments = reseller wallet credit.**

The original prepaid wholesale cost must not be deducted again.

Settlement must be calculated only for eligible delivered quantities supported by independently verified customer payments.

Partial delivery, partial payment and partial settlement must be supported.

A settlement must never credit the same sold quantity or payment allocation twice.

### Planned: `deposit_methods`

- `id` UUID primary key.
- Asset.
- Network/chain.
- Token identifier/contract where relevant.
- Display label.
- Receiving address.
- QR/storage reference.
- Instructions.
- Minimum and maximum deposit limits.
- Enabled/disabled status.
- Sort order.

Asset and network must be stored separately.

Examples:

- USDT + Tron/TRC20.
- USDT + BNB Smart Chain/BEP20.
- USDT + Ethereum/ERC20.

Never store private keys or seed phrases.

### Planned: `crypto_deposit_requests`

- `id` UUID primary key.
- User reference.
- Deposit method reference.
- Requested amount.
- Submitted transaction ID (TXID).
- Observed amount, network and receiving address when independently verified.
- Confirmation details.
- Status.
- Reviewer and review timestamp.
- Ledger transaction reference.

Enforce duplicate TXID prevention for the same network where appropriate.

User submission or screenshot alone must never trigger wallet credit.

Only an authorized deposit-verification process after actual receipt verification may create a wallet credit.

### Planned: `bank_deposit_requests`

- `id` UUID primary key.
- User reference.
- Fiat currency and amount.
- Bank reference.
- Submitted details.
- Verified received amount.
- Applied exchange rate.
- Fee.
- Approved USDT amount.
- Status.
- Reviewer and review timestamps.
- Ledger transaction reference.

A receipt upload is supporting information only, not proof that funds arrived.

Only authorized admin approval after actual receipt verification may create a wallet credit.

### Planned: `wallet_adjustments`

- `id` UUID primary key.
- Wallet reference.
- Authorized adjustment reason.
- Amount and currency.
- Actor.
- Approval details where required.
- Linked ledger transaction.

Never silently overwrite a wallet balance.

---

## 8. Commerce, reservations and partner fulfilment

The following commerce tables are planned and are not part of the seven applied migrations.

### Planned: `carts`, `cart_items`

`carts`:

- `id` UUID primary key.
- Customer/session reference.
- `shop_id` reference.
- Status and timestamps.

`cart_items`:

- `id` UUID primary key.
- `cart_id` reference.
- `shop_listing_id` reference.
- Product variant.
- Quantity.
- Current retail price snapshot.
- Currency.

### Planned: `orders`, `order_items`

`orders`:

- `id` UUID primary key.
- Unique order number.
- Customer reference where customer accounts are enabled.
- `shop_id` reference.
- Reseller reference.
- Destination country, address and delivery details.
- Status.
- Subtotal, fees and total.
- Currency.
- Created and updated timestamps.

`order_items`:

- `id` UUID primary key.
- `order_id` reference.
- Product/variant references.
- Reseller entitlement reference.
- Product name and SKU snapshots.
- Quantity.
- Retail unit price snapshot.
- Line total.
- Currency.

Prevent sale quantities exceeding available reseller entitlements.

### Planned: `inventory_reservations`

- `id` UUID primary key.
- `order_item_id` reference.
- `reseller_entitlement_lot_id` reference.
- Quantity.
- Status.
- Expiry/release details.
- Unique idempotency key.

One order item may reserve from multiple reseller entitlement lots.

These reservations lock reseller selling entitlements.

They do not automatically reserve a partner store's physical stock.

Creating, releasing or consuming a reservation must create the corresponding entitlement movement in the same database transaction.

### Planned: `partner_order_assignments`

- `id` UUID primary key.
- `order_item_id` reference.
- `partner_store_id` reference.
- `partner_store_location_id` reference.
- Assigned quantity.
- Assignment status.
- Assigned-by admin.
- Contacted timestamp.
- Partner stock/fulfilment confirmation timestamp and method.
- Notes/reference.

Allow multiple assignments for one order item to support split fulfilment across partner stores.

Assignment is created or updated by an authorized admin after manually contacting the partner.

No supplier API, partner portal or automatic stock synchronization is assumed in the MVP.

Enforce that total active assigned quantity cannot exceed the remaining order-item quantity.

### Planned: `customer_payments`

- `id` UUID primary key.
- `order_id` reference.
- Payment method.
- Asset/currency.
- Amount.
- Provider/reference/TXID.
- Status.
- Independently verified receipt details.
- Reviewer and timestamps.

Submitted, pending, verified/received, failed and refunded states must be distinguishable.

A screenshot or customer-submitted reference alone must not be treated as verified payment.

### Planned: `payment_allocations`

- `id` UUID primary key.
- `payment_id` reference.
- Order reference.
- Optional order item reference.
- Allocated amount/currency.
- Eligible quantity where relevant.
- Status.
- Reviewer/source.

Supports multiple and partial customer payments.

Prevent the same verified payment value from being allocated more than once.

Allocations must reconcile to independently verified received payment amounts.

### Planned: `fulfilments`

- `id` UUID primary key.
- `order_id` reference.
- Destination.
- Status.
- Delivery evidence/reference.
- Delivered timestamp.
- Customer receipt confirmation timestamp and source.
- Confirming actor and admin verification.

A fulfilment may cover one or more order items.

**Delivery confirmation rule:**

- Prefer customer confirmation of receipt.
- If the customer does not respond, an authorized admin may manually verify delivery using available evidence.
- The admin verification must record the actor, timestamp, reason and evidence/reference.
- Do not treat an unverified delivery status as sufficient for financial settlement.

### Planned: `fulfilment_items`

- `id` UUID primary key.
- `fulfilment_id` reference.
- `order_item_id` reference.
- `partner_order_assignment_id` reference.
- Product variant.
- Delivered quantity.
- Item delivery status.
- Evidence/reference.

Supports partial delivery and split partner fulfilment.

---

## 9. Reseller settlements and financial approval

Reseller settlements are not automatic.

The database must support a separate manual approval process before any reseller wallet credit is posted.

### Planned: `order_settlements`

- `id` UUID primary key.
- `order_id` reference.
- Reseller reference.
- Gross eligible customer proceeds.
- Separately configured fees/adjustments.
- Reseller credit amount.
- Status.
- Ledger transaction reference.
- Submitted timestamp and actor.
- Approval/rejection/hold details.

The settlement workflow must support at least:

- Pending review.
- Approved.
- Held for investigation.
- Rejected.
- Credited/posted after successful ledger posting.

Exact enum names must be decided during implementation.

### Planned: `order_settlement_items`

- `id` UUID primary key.
- `order_settlement_id` reference.
- `order_item_id` reference.
- `fulfilment_item_id` reference.
- `inventory_reservation_id` reference.
- Eligible delivered-and-paid quantity.
- Retail unit price snapshot.
- Gross proceeds.
- Separately configured fees/adjustments.
- Reseller credit.
- Ledger transaction linkage.
- Unique/idempotent settlement allocation for each eligible quantity/event.

Prevent repeated credits for the same sold units.

Partial settlement must be supported.

Settled quantity must not exceed delivered quantity or the quantity supported by verified and allocated customer payments.

### Planned: `order_settlement_payment_allocations`

- `id` UUID primary key.
- `order_settlement_item_id` reference.
- `payment_allocation_id` reference.
- Amount applied to this settlement item.
- Currency.
- Created timestamp.

Connect eligible customer payments to the exact reseller settlement amount.

Prevent the same payment allocation amount from being used more than once.

All allocated amounts must reconcile to verified customer payments.

### 9.1 Required reseller settlement workflow

1. Confirm the relevant order quantities have been delivered.
2. Obtain customer receipt confirmation, or authorized admin manual delivery verification if the customer does not respond.
3. Independently verify the customer's actual payment.
4. Allocate verified customer payment to eligible delivered quantities.
5. Calculate the eligible reseller proceeds.
6. Deduct only separately configured and disclosed reseller fees or adjustments.
7. Submit the settlement for manual approval.
8. An admin with the separate Reseller Settlement Approval permission reviews the settlement.
9. The admin may approve, hold for investigation or reject with a recorded reason.
10. Only an approved settlement may create its wallet credit through a posted ledger transaction.

**Critical financial rules:**

- A held settlement must not credit the reseller.
- A rejected settlement must not credit the reseller.
- A settlement must not credit the reseller before approval.
- The original prepaid wholesale entitlement cost must not be deducted a second time.
- Partial settlement must be supported.
- Retries must not create duplicate wallet credits.
- Approval and ledger posting must be linked and auditable.

### 9.2 Settlement approval security

Only an admin with the Reseller Settlement Approval permission may approve a settlement.

The backend must verify this permission on every approval request.

Record:

- Acting admin.
- Settlement ID.
- Related order.
- Amount and currency.
- Previous and new status.
- Action and timestamp.
- Reason.
- Related ledger transaction, if approved and posted.

The Super Admin controls who receives this permission.

---

## 10. Partner compensation and payments

Partner compensation is separate from reseller entitlement pricing.

A reseller's wholesale purchase price must never automatically determine what a partner receives.

Partner compensation terms remain TBD.

Before implementing partner payouts, agree whether a partner receives:

- A fixed per-unit amount.
- An agreed invoice amount.
- A share of an agreed amount.
- Another approved compensation arrangement.

Also determine when payment becomes due.

### Planned: `partner_compensation_terms`

- Approved terms by partner/product/location.
- Amount or agreed calculation method.
- Effective dates.
- Approval and status.
- Authorized approving actor.

### Planned: `partner_payables`

- Amount MercaLoop owes a partner for confirmed fulfilment.
- Source order and fulfilment references.
- Compensation terms reference.
- Status and due date.
- Reconciliation details.

### Planned: `partner_payments`

- Actual payment.
- Partner payable reference.
- Method and payment reference.
- Amount and currency.
- Approval details.
- Payment date.
- Reconciliation state.
- Linked ledger transaction where applicable.

### 10.1 Required partner payment workflow

Partner payment must not be automatic.

Before a partner payment can be approved:

1. The relevant delivery must be confirmed by the customer or manually verified by an authorized admin if the customer does not respond.
2. The customer's payment must be independently verified.
3. The partner compensation amount must be calculated using separately approved compensation terms.
4. The payment must be submitted for manual review.
5. An admin with the separate Partner Payment Approval permission must approve it.
6. The actual payment must be recorded with its payment reference and reconciliation status.

**Important:**

- Do not infer partner compensation from the reseller's wholesale price.
- Do not mix partner payable records with reseller wallet credits.
- Do not treat a reseller settlement approval as partner payment approval.
- Do not treat partner payment approval as reseller settlement approval.
- An approved partner payment and the actual transfer of funds must be distinguishable in the records.
- Retries must not result in duplicate partner payments.

### 10.2 Partner payment approval security

Only an admin with the Partner Payment Approval permission may approve partner payments.

The backend must check this permission for every approval request.

Record:

- Acting admin.
- Partner payment/payable ID.
- Related order and fulfilment.
- Amount and currency.
- Action and timestamp.
- Reason.
- Payment reference and linked ledger transaction where applicable.

The Super Admin controls who receives this permission.

---

## 11. Refunds, disputes and order status history

### Planned: `refunds`, `disputes`, `order_status_events`

These records must support:

- Customer refund requests.
- Manual refund review.
- Refund approval or rejection.
- Refund reason.
- Refund amount and currency.
- Related order and payment.
- Related ledger transaction.
- Disputes and investigations.
- Cancellations and status transitions.
- Actor and timestamps.
- Audit references.

### 11.1 Required customer refund workflow

**Every customer refund requires manual review and approval.**

There must be no automatic customer refund processing in the MVP.

The workflow must:

1. Record the refund request.
2. Check the related order, payment and delivery information.
3. Calculate the amount eligible for refund.
4. Submit the request for manual review.
5. Require an admin with the separate Customer Refund Approval permission.
6. Record approval or rejection with a reason.
7. Process an approved refund using a new compensating ledger transaction where applicable.
8. Record the actual refund payment/reference and reconciliation status.

**Critical rules:**

- A refund request must not automatically credit or debit a wallet.
- A rejected refund must not create a refund ledger transaction.
- An unapproved refund must not be paid.
- Historical wallet credits and posted ledger entries must never be edited or deleted to process a refund.
- A refund must not silently claw back a reseller wallet balance.
- The impact of refunds on reseller settlements and partner payments remains TBD until a separate accounting and business policy is approved.
- Any approved financial correction must be explicitly recorded and audited.

### 11.2 Refund approval security

Only an admin with the Customer Refund Approval permission may approve customer refunds.

The backend must verify this permission on every approval request.

Record:

- Acting admin.
- Refund ID.
- Related order and payment.
- Amount and currency.
- Previous and new status.
- Action and timestamp.
- Reason.
- Linked ledger transaction and actual refund reference where applicable.

The Super Admin controls who receives this permission.

---

## 12. Chat and notifications

### Planned: `conversations`, `conversation_participants`, `messages`

- Customer/reseller conversation.
- Optional order reference.
- Participant membership.
- Message content.
- Timestamps and read state.
- Participant-level access.

Admin access must be role-restricted and audited.

Do not use customer/reseller chat as an uncontrolled channel for exposing private partner contacts or internal fulfilment notes.

### Planned: `notifications`

- `id` UUID primary key.
- User reference.
- Event type.
- Payload.
- Read/delivery status.
- Timestamp.

Do not include secrets or unnecessary personal information in notification payloads.

---

## 13. Relationships and integrity rules

- One authentication user has one profile and one immutable unique MercaLoop UID.
- One reseller owns one shop in the MVP unless multiple shops are approved later.
- A shop belongs to one reseller owner.
- Products have variants.
- Partner locations may report availability for product variants independently.
- Prepaid reseller purchases create historical purchase items, entitlement lots and immutable entitlement movements.
- Reseller purchases do not create or decrement physical partner-store stock.
- A reseller's entitlement represents the right to list and sell a product variant in an eligible destination country.
- Multiple purchase lots may contribute to the same reseller/product/country entitlement.
- Each entitlement lot belongs to one reseller, product variant and destination country.
- The reseller, product variant and country must match between purchase item, lot and related movement references.
- Shop listings refer to reseller entitlements and store retail pricing, not physical stock quantities.
- Each shop listing must belong to the reseller who owns the entitlement.
- Orders belong to one customer and one reseller shop.
- Order items reference reseller entitlements and reserve reseller entitlement lots.
- Partner order assignments connect order items to one or more partner locations.
- Partner assignments are manually recorded by authorized admins.
- Partner physical availability and reseller selling entitlements are separate data domains.
- Wallet ledger transactions may contain multiple balanced ledger entries.
- Every approved deposit, entitlement purchase, sale settlement, fee, refund or adjustment must link to the appropriate unique ledger transaction.
- Reseller settlements link to delivered quantities and independently verified/allocated customer payments.
- Partner payments link to separately approved partner compensation terms and confirmed fulfilment.
- Refunds require separate manual approval and must use compensating financial entries where applicable.
- Financial permissions are independent and must be checked by the backend.
- Every sensitive financial approval, hold, rejection and adjustment must be auditable.
- Partial settlements must never pay the same quantity twice.
- Partial partner fulfilment and payment must be supported without duplicate payments or credits.

---

## 14. Recommended indexes, constraints and security rules

### Identity and access

- Unique `profiles.uid`.
- Unique shop slug.
- Application-level normalization for shop slugs.
- Appropriate uniqueness for role slugs and permission identifiers.
- Appropriate uniqueness for user-role assignments and role-permission assignments.
- Server-side authorization for every protected operation.
- Separate permissions for partner payments, reseller settlements and customer refunds.
- Super Admin controls financial permission assignments.
- Record sensitive administrative actions in audit logs.
- Prevent unauthorized modification of established MercaLoop UIDs.

### Catalogue and entitlements

- Unique product and variant SKUs where required.
- Unique `(reseller_user_id, product_variant_id, country_id)` if an aggregate entitlement table is implemented.
- Unique shop/entitlement relationship for shop listings.
- Unique purchase-item reference on entitlement lots if one purchase item always creates exactly one lot.
- Unique idempotency keys for entitlement movements.
- Appropriate source-event constraints to prevent repeated financial and inventory operations.
- Index partner product availability by location, variant, status and last checked time.
- Prevent circular category hierarchies.
- Ensure product images and variant images belong to the correct product.

### Wallet and accounting

- Unique wallet ownership according to the supported wallet model.
- Unique ledger transaction idempotency keys.
- Check that monetary and ledger amounts are positive NUMERIC values where applicable.
- Represent debit/credit direction explicitly.
- Posted ledger transactions and entries must be immutable.
- Posted journal transactions must balance for each currency.
- Every wallet balance must reconcile to posted ledger entries.
- Wallet adjustments require explicit authorization and audit history.
- Never directly update a wallet balance.

### Orders and fulfilment

- Index orders by shop/status/created date and customer/status/created date.
- Index partner assignments by location/status/created date and order item.
- Index deposit requests by user/status/created date and TXID/network.
- Index messages by conversation and creation time.
- Prevent assignment quantities from exceeding remaining order-item quantities.
- Prevent settlement quantities from exceeding delivered and verified/paid quantities.
- Prevent duplicate settlement allocations.
- Prevent the same payment allocation from being used more than once.
- Support partial fulfilment, payment and settlement.

### Inventory concurrency

- Use row locks or equivalent concurrency control when purchasing, reserving, releasing or consuming reseller entitlement lots.
- Enforce non-negative available and reserved quantities using database constraints and transactional logic.
- Ensure the quantity relationship between purchased, available, reserved, consumed and adjusted counters is consistent.
- Every lot quantity update and its immutable movement insertion must occur in the same transaction.
- Reconciliation must detect discrepancies between lot counters and entitlement movement history.
- A cached balance must never be the sole source of truth.
- Ensure retries cannot create duplicate movements or quantity changes.

### Financial approvals and audit

- Unique or appropriately scoped idempotency keys for settlement, partner payment and refund processing.
- A held or rejected settlement must not create a reseller wallet credit.
- An unapproved partner payment must not be treated as paid.
- An unapproved refund must not be processed.
- Approval permissions must be checked on the server for every action.
- Audit records must identify the acting admin, action, timestamp, reason, amount and related record.
- Record the associated ledger transaction for approved financial movements.
- Reconciliation must be possible between orders, customer payments, settlement allocations, partner payables, partner payments and ledger entries.

### Privacy and security

- Enforce backend authorization for all private resources.
- Restrict fulfilment partner contact information to authorized operations staff.
- Never expose private wallet information, wholesale pricing, partner contacts or internal fulfilment notes through public storefront APIs.
- Supabase Row Level Security policies must complement, not replace, server-side authorization.
- Do not expose service-role keys, private keys or database credentials to frontend code.

---

## 15. Migration strategy

The following seven migrations are already applied. Never reapply them or run `drizzle-kit migrate` against the existing database as a substitute for the established manual review process.

Future migrations must be small, reviewed and tested.

### Existing migrations

1. Identity, roles, shops and audit logs.
2. Countries, serviceability and partner stores/locations.
3. Product catalogue.
4. Manual partner product availability.
5. Country-specific product variant prices.
6. Reseller entitlement purchases, purchase items, lots and movements.
7. Financial accounts, wallet accounts and immutable ledger.

### Proposed future implementation order

1. Review and complete financial permission definitions and authorization checks.
2. Review wallet status enforcement and ledger account mappings.
3. Implement manual deposit requests, verification and wallet funding.
4. Implement atomic entitlement purchase processing: wallet debit, completed purchase, lots and movements.
5. Implement entitlement availability, reservations, releases and consumption.
6. Decide the aggregate entitlement model and implement shop listings.
7. Implement carts and customer orders.
8. Implement manual partner assignments and partner confirmation records.
9. Implement customer payments and payment allocations.
10. Implement fulfilment and delivery confirmation, including authorized admin manual verification when customers do not respond.
11. Implement reseller settlements with separate manual approval and idempotent wallet credits.
12. Implement partner compensation terms, payables and partner payments only after compensation terms are agreed.
13. Implement customer refunds with separate manual approval and compensating ledger entries.
14. Implement disputes, chat, notifications, reporting and additional audit extensions.
15. Complete authentication, authorization, Row Level Security and production security reviews.

### Migration requirements

Each migration must:

- Be reviewed before execution.
- Be tested against a non-production database before deployment.
- Be checked for foreign-key and unique-constraint correctness.
- Be checked for transaction and idempotency behaviour.
- Preserve existing historical data.
- Avoid silently changing or deleting financial history.
- Confirm that the selected Supabase project is MercaLoop before applying changes.
- Be manually applied through the approved Supabase SQL review process.
- Be verified after application.
- Be registered correctly in the Drizzle migration journal.

Do not create a new migration until the current Drizzle schema, existing database structure and intended changes have been reviewed together.

---

## 16. Decisions still requiring approval

The following matters must be resolved before the related production features are enabled:

1. Final chart of accounts and exact accounting mappings.
2. Accountant review of deferred platform income and entitlement revenue recognition.
3. Partner compensation terms and payment timing.
4. Refund impact on reseller settlements and partner payments.
5. Entitlement lot consumption and cost-allocation policy.
6. Final settlement fee/adjustment rules and disclosure.
7. Final deposit verification procedures and supported payment networks.
8. Whether customer accounts are mandatory or guest checkout is supported.
9. Final settlement, partner payment and refund status transitions.
10. Production authentication, authorization and Row Level Security policies.
11. Whether an aggregate reseller entitlement table is needed or whether entitlement lots are sufficient.
12. Whether partner availability needs reported quantities or a separate availability history.

Do not invent decisions for these items or implement financial behaviour based on assumptions.

---

## 17. Production readiness principle

MercaLoop must not enable live financial operations merely because the database tables exist.

Before production money movement, the relevant workflow must have:

- Approved business rules.
- Reviewed accounting mappings.
- Server-side authorization.
- Appropriate database constraints.
- Transactional processing.
- Idempotency protection.
- Immutable ledger records.
- Manual financial approval where required.
- Complete audit history.
- Reconciliation procedures.
- Security and failure-case testing.

**The database is the source of truth. The ledger is the source of truth for wallet balances. Manual approval is mandatory for reseller settlements, partner payments and customer refunds.**

This document describes both the implemented foundation and the proposed future design. A planned table or workflow must not be described as implemented until its migration, backend service, authorization checks and tests have actually been completed.