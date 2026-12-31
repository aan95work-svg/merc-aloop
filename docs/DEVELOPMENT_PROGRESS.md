# MercaLoop — Development Progress

**Last updated:** 26 November 2026

**Project location:** `E:\MercaLoop\merc-aloop`

**GitHub repository:** `https://github.com/aan95work-svg/merc-aloop.git`

**Current branch:** `main`

**Latest confirmed commits:**
- `5ae82e2` — `chore: initialize MercaLoop project foundation`
- `3b958ee` — `docs: update development progress`

**Current development stage:** Database foundation completed, seven migrations applied and verified, initial wallet and ledger services implemented and tested. Continuing backend financial operations and security development.

---

## 1. Completed and verified locally

### Project workspace and source control

- [x] Created separate MercaLoop workspace at `E:\MercaLoop\merc-aloop`.
- [x] Confirmed MercaLoop is independent from the existing SGECORE project.
- [x] Created dedicated GitHub repository `aan95work-svg/merc-aloop`.
- [x] Cloned the repository locally.
- [x] Verified Git remote points to the MercaLoop repository.
- [x] Established the `main` branch and remote tracking.
- [x] Created root folders for applications, documentation and database migrations.
- [x] Created the initial Git commit and pushed it to GitHub.
- [x] Committed and pushed the development progress documentation update.
- [x] Established the practice of reviewing files before committing and pushing.

### Development environment

- [x] Verified Node.js version `v24.22.0`.
- [x] Verified npm version `11.19.1`.
- [x] Identified the Windows PowerShell restriction on `npm.ps1`.
- [x] Confirmed `npm.cmd` and `npx.cmd` work.
- [x] Established the rule to use `npm.cmd` and `npx.cmd` in the current PowerShell environment.
- [x] Confirmed Visual Studio Code can reopen the MercaLoop project independently.

### Frontend

- [x] Generated Next.js frontend in `apps/web`.
- [x] Installed React, TypeScript, Tailwind CSS, ESLint and App Router.
- [x] Started the frontend development server successfully.
- [x] Verified the initial Next.js page loads at `http://localhost:3000`.

The main frontend business features are still pending.

### Backend

- [x] Generated NestJS backend in `apps/api`.
- [x] Selected ESM (ES Modules).
- [x] Configured Vitest.
- [x] Confirmed the initial NestJS endpoint works.
- [x] Integrated the database module into the NestJS application.
- [x] Implemented the database connection service using Drizzle ORM and Postgres.js.
- [x] Implemented the initial LedgerModule and LedgerService.
- [x] Implemented the initial WalletModule and WalletService.
- [x] Successfully ran TypeScript checks.
- [x] Successfully built the NestJS backend after the wallet and ledger implementation.

### Dependency installation and security

- [x] Installed Drizzle ORM.
- [x] Installed Drizzle Kit.
- [x] Installed Postgres.js.
- [x] Installed dotenv.
- [x] Installed NestJS testing dependencies and Vitest.
- [x] Reviewed initial npm dependency vulnerabilities.
- [x] Added a targeted esbuild dependency override.
- [x] Removed the unnecessary optional `@nestjs/mau` deployment package.
- [x] Removed its unused deployment script.
- [x] Ran the final `npm.cmd audit` successfully with zero reported vulnerabilities.
- [x] Confirmed production dependencies reported zero vulnerabilities.

### Supabase and PostgreSQL

- [x] Created a separate MercaLoop Supabase project.
- [x] Confirmed Supabase project region as `ap-northeast-1` (Tokyo, Japan).
- [x] Selected Supabase Session Pooler as the initial PostgreSQL connection method.
- [x] Created the private API environment file `apps/api/.env`.
- [x] Stored the private database connection string locally.
- [x] Successfully tested PostgreSQL connectivity.
- [x] Integrated the database connection into the NestJS application.
- [x] Created the Drizzle TypeScript database schema.
- [x] Generated seven reviewed database migrations.
- [x] Manually applied all seven migrations using the Supabase SQL Editor.
- [x] Verified the migration-created tables and database objects.
- [x] Verified the custom financial ledger triggers are enabled.
- [x] Confirmed the database migration journal contains all seven migrations.

**Important:** Migrations were applied manually. Do not run `drizzle-kit migrate` or reapply the existing migration SQL files.

### Environment security

- [x] Reviewed the root `.gitignore`.
- [x] Confirmed `.env` is excluded from Git.
- [x] Confirmed `.env.example` is allowed by the ignore rules.
- [x] Created `apps/api/.env.example` with safe placeholder values.
- [x] Verified Git ignores `apps/api/.env`.
- [x] Verified `node_modules`, `.next` and `dist` folders are ignored.
- [x] Confirmed private database credentials are not included in committed files.

### Drizzle configuration and database schema

- [x] Configured PostgreSQL dialect.
- [x] Configured schema path as `apps/api/src/db/schema.ts`.
- [x] Configured migration output in the repository-level `database/migrations` directory.
- [x] Configured Drizzle to read `DATABASE_URL` from the private environment file.
- [x] Created the database schema TypeScript definitions.
- [x] Generated and reviewed seven migrations.
- [x] Verified TypeScript schema and generated migration consistency.
- [x] Applied and verified the seven migrations in Supabase.

---

## 2. Database implementation completed

Seven database migrations have been generated and manually applied.

| Migration | Main purpose | Status |
|---|---|---|
| `0000_young_hiroim.sql` | Profiles, roles, permissions, shops and admin audit logs | Applied |
| `0001_greedy_trish_tilby.sql` | Countries, serviceability and partner stores | Applied |
| `0002_purple_mathemanic.sql` | Brands, categories, products, variants and images | Applied |
| `0003_melted_thunderball.sql` | Partner product availability | Applied |
| `0004_yummy_jamie_braddock.sql` | Country-specific product entitlement prices | Applied |
| `0005_material_vanisher.sql` | Reseller entitlement purchases, lots and movements | Applied |
| `0006_lonely_scalphunter.sql` | Financial accounts, wallets and double-entry ledger | Applied |

### Migration 1 — Foundation and access records

Implemented:

- `profiles`
- `roles`
- `permissions`
- `role_permissions`
- `user_roles`
- `shops`
- `admin_audit_logs`

A custom foreign key connects profiles to Supabase Auth users.

### Migration 2 — Countries and partner stores

Implemented:

- `countries`
- `country_serviceability`
- `partner_stores`
- `partner_store_locations`

Includes relevant foreign keys, indexes and primary-location protections.

### Migration 3 — Product catalogue

Implemented:

- `brands`
- `categories`
- `products`
- `product_variants`
- `product_images`

Includes product relationships, SKU uniqueness and relevant indexes.

### Migration 4 — Partner availability

Implemented:

- `partner_product_availability`

Partner availability is manually maintained. No live supplier or partner stock synchronization is assumed.

### Migration 5 — Country-specific prices

Implemented:

- `product_variant_country_prices`

Uses USDT pricing, effective dates, decimal precision and constraints to protect pricing records.

### Migration 6 — Reseller entitlement inventory

Implemented:

- `reseller_entitlement_purchases`
- `reseller_entitlement_purchase_items`
- `reseller_entitlement_lots`
- `reseller_entitlement_movements`

Includes quantity constraints and custom database triggers.

The movement history is protected against update and deletion. Lot creation is checked against the completed purchase and its initial quantity.

### Migration 7 — Financial ledger and wallets

Implemented:

- `financial_accounts`
- `wallet_accounts`
- `ledger_transactions`
- `ledger_entries`

Implemented financial enums for:

- Financial account types.
- Wallet account status.
- Ledger transaction status.
- Ledger transaction type.
- Ledger entry direction.

Custom database triggers protect financial records:

- Ledger transactions can only be posted as balanced transactions.
- Posted ledger transactions cannot be changed or deleted.
- Entries belonging to posted transactions cannot be changed or deleted.
- Ledger entry changes are checked against the parent transaction.

Verified that both ledger protection triggers are enabled in Supabase.

### Database safeguards still required

- [ ] Configure and review Supabase Row Level Security policies.
- [ ] Review database permissions and service-role access.
- [ ] Add integration tests against a dedicated test database.
- [ ] Add backup and recovery testing.
- [ ] Review all custom trigger behavior and privileged database access.
- [ ] Review the final database structure before production.

---

## 3. Current backend implementation

### Database module

Implemented:

`apps/api/src/db/database.service.ts`

`apps/api/src/db/database.module.ts`

The database service:

- Reads `DATABASE_URL` from the environment.
- Connects using Postgres.js.
- Initializes Drizzle with the project schema.
- Provides the database connection to NestJS modules.
- Closes the database connection when the application shuts down.

The database module is registered globally in the application.

### Ledger module

Implemented:

`apps/api/src/ledger/ledger.module.ts`

`apps/api/src/ledger/ledger.service.ts`

Current capabilities:

- Creates a ledger transaction.
- Validates that at least two entries exist.
- Validates positive USDT amounts.
- Uses decimal-to-integer conversion for precise amount comparisons.
- Checks that debit and credit totals match.
- Checks that financial accounts exist and are active.
- Creates transaction entries.
- Posts the transaction.
- Uses database transactions for the operation.
- Uses idempotency keys to prevent duplicate processing.
- Returns an existing transaction for an identical retry.
- Rejects reuse of an idempotency key with a different transaction payload.
- Rejects reuse when an existing transaction is not posted.

The ledger service is an initial implementation. It is not yet a complete production financial system.

### Wallet module

Implemented:

`apps/api/src/wallet/wallet.service.ts`

Current capabilities:

- Validates the supplied user ID.
- Checks that a user profile exists.
- Checks that the user has the reseller role.
- Creates a USDT liability financial account for the reseller.
- Creates one wallet account per reseller.
- Uses deterministic account codes to protect against duplicate creation.
- Checks existing wallet account configuration.
- Calculates wallet balance from posted ledger entries.
- Uses liability-account credits to increase the wallet balance.
- Uses liability-account debits to decrease the wallet balance.
- Returns wallet status and balance.

Wallet creation and balance calculation are implemented and tested.

The following are still pending:

- [ ] Authenticated user identity integration.
- [ ] Wallet status enforcement for financial operations.
- [ ] Wallet spending and overdraft protection.
- [ ] Safe concurrent wallet spending.
- [ ] Deposit request and approval workflow.
- [ ] Wallet transaction history API.
- [ ] Wallet funding reconciliation.

**Security note:** The current wallet service accepts a user ID as an argument. Public endpoints must never trust a user ID submitted by the frontend. The ID must come from a verified authenticated server context.

---

## 4. Automated tests and verification

### Wallet service tests

File:

`apps/api/src/wallet/wallet.service.spec.ts`

Eight tests passed:

- Rejects an empty user ID.
- Rejects a user without a profile.
- Rejects a user without the reseller role.
- Creates a reseller wallet successfully.
- Rejects an empty user ID when reading a balance.
- Rejects balance access for a non-reseller.
- Returns not found when a wallet does not exist.
- Calculates wallet balance using the mocked posted ledger aggregate.

### Ledger service tests

File:

`apps/api/src/ledger/ledger.service.spec.ts`

Five tests passed:

- Returns an existing transaction for an identical retry.
- Rejects the same idempotency key with a different amount.
- Rejects the same idempotency key with a different financial account.
- Rejects an existing transaction that is not posted.
- Treats equivalent decimal amounts as the same payload.

### Existing application test

The initial application controller test also passes.

### Last verified automated test result

| Test file | Tests passed |
|---|---:|
| App controller | 1 |
| Wallet service | 8 |
| Ledger service | 5 |
| **Total** | **14** |

Last verified commands:

```powershell
npx.cmd vitest run src/ledger/ledger.service.spec.ts
npm.cmd test
npx.cmd tsc --noEmit
npm.cmd run build
```

All completed successfully at the last verification.

These are currently unit tests with mocked database operations. Live database integration and concurrency tests remain necessary.

---

## 5. Confirmed product and business architecture

MercaLoop operates as a global reseller marketplace.

### Reseller business model

- Resellers prepay for product quantities using an internal USDT wallet.
- They receive commercial selling entitlements, not physical stock.
- Resellers create their own branded shops.
- Resellers can list products up to their available entitlement quantity.
- Resellers set their own retail prices.
- Physical products remain with independent local partner stores.

### Local partner-store fulfilment

- A customer order is received through a reseller shop.
- MercaLoop admins manually identify a suitable partner store in the customer's delivery destination.
- Admin contacts the partner and confirms product availability.
- The partner delivers directly to the customer.
- The reseller's home country does not determine the fulfilment source.

Example:

An India-based reseller can sell to a customer in the UK. MercaLoop coordinates delivery with an appropriate UK partner store.

### MVP operational limitations

The MVP does not assume:

- Automatic supplier APIs.
- Partner stock synchronization.
- Partner portals.
- Automatic partner ordering.
- Courier integrations.

These may be considered later, but must not be treated as existing features.

### Reseller settlement — Option A

The agreed model is:

- Wholesale entitlement cost is deducted once when the reseller purchases entitlements.
- Eligible customer sale proceeds are credited after delivery verification, customer payment verification and separate manual reseller settlement approval.
- The original wholesale purchase cost is never deducted again at sale.
- Only separately configured and disclosed reseller fees or adjustments may reduce eligible proceeds.

### Delivery verification

- Customer confirmation is preferred.
- If the customer does not respond, an authorized admin may manually verify delivery and record the evidence and reason.
- Delivery and customer payment verification are separate requirements.

### Manual financial approval

- Reseller settlements require manual approval.
- Admins can approve, hold for investigation or reject with a recorded reason.
- Partner payments require separate manual approval.
- Customer refunds require manual review and approval.
- No automatic customer refunds are permitted in the MVP.
- Super Admin manages separate financial permissions.
- Financial permissions must be enforced by the backend.
- Financial actions must be recorded in the audit trail.

### Deferred entitlement income

The agreed provisional accounting approach is to record unused prepaid entitlement amounts as deferred platform income / contract liability.

Income recognition occurs later when the entitlement is used or the applicable earning condition occurs.

The exact accounting recognition event requires professional accountant review before production.

### Unresolved business decisions

- Partner compensation terms.
- Partner payment accounting details.
- Customer refund-loss allocation.
- Withdrawal rules.
- Payment conversion policies.
- Applicable legal and compliance requirements.

---

## 6. Project documentation

The following documents are maintained in the repository:

| Document | Purpose |
|---|---|
| `PROJECT_SPEC.md` | Product requirements and business rules |
| `DATABASE_SCHEMA.md` | Database tables and relationships |
| `WALLET_ACCOUNTING.md` | Wallet, entitlement and financial accounting rules |
| `ARCHITECTURE.md` | Technical architecture |
| `DEVELOPMENT_PROGRESS.md` | Current implementation progress |
| `MODEL_CHANGELOG.md` | Important project decisions and changes |

Recent documentation updates:

- [x] Updated `PROJECT_SPEC.md` with the agreed prepay and partner fulfilment model.
- [x] Documented manual reseller settlement approvals.
- [x] Documented separate partner payment approvals.
- [x] Documented manual customer refund approval.
- [x] Documented Super Admin financial permissions.
- [x] Updated `WALLET_ACCOUNTING.md` with deferred entitlement income.
- [x] Added delivery verification fallback when the customer does not respond.
- [x] Added partner payment conditions and approval records.
- [x] Added manual refund review and approval requirements.
- [x] Added financial audit and reconciliation requirements.

Remaining documentation work:

- [ ] Review consistency across all project documents.
- [ ] Update `DATABASE_SCHEMA.md` if the financial approval design requires additional tables or status fields.
- [ ] Update `ARCHITECTURE.md` as new modules are implemented.
- [ ] Update `MODEL_CHANGELOG.md` with recent accounting and approval decisions.
- [ ] Keep this progress document updated as features are completed.

---

## 7. Current project structure

```text
merc-aloop/
│
├── apps/
│   ├── web/
│   │   ├── app/
│   │   ├── public/
│   │   └── package.json
│   │
│   └── api/
│       ├── src/
│       │   ├── db/
│       │   │   ├── database.module.ts
│       │   │   ├── database.service.ts
│       │   │   └── schema.ts
│       │   ├── ledger/
│       │   │   ├── ledger.module.ts
│       │   │   ├── ledger.service.ts
│       │   │   └── ledger.service.spec.ts
│       │   ├── wallet/
│       │   │   ├── wallet.module.ts
│       │   │   ├── wallet.service.ts
│       │   │   └── wallet.service.spec.ts
│       │   ├── app.controller.ts
│       │   ├── app.module.ts
│       │   ├── app.service.ts
│       │   └── main.ts
│       ├── .env
│       ├── .env.example
│       ├── drizzle.config.ts
│       ├── package.json
│       └── vitest.config.ts
│
├── docs/
│   ├── PROJECT_SPEC.md
│   ├── DATABASE_SCHEMA.md
│   ├── WALLET_ACCOUNTING.md
│   ├── ARCHITECTURE.md
│   ├── DEVELOPMENT_PROGRESS.md
│   └── MODEL_CHANGELOG.md
│
├── database/
│   └── migrations/
│       ├── 0000_young_hiroim.sql
│       ├── 0001_greedy_trish_tilby.sql
│       ├── 0002_purple_mathemanic.sql
│       ├── 0003_melted_thunderball.sql
│       ├── 0004_yummy_jamie_braddock.sql
│       ├── 0005_material_vanisher.sql
│       ├── 0006_lonely_scalphunter.sql
│       └── meta/
│
├── .gitignore
└── README.md
```

This is the current known structure. Additional configuration and generated files may exist.

The frontend and backend have separate package files.

npm workspaces have not been configured.

---

## 8. Confirmed technical configuration

| Component | Technology | Current status |
|---|---|---|
| Frontend | Next.js 16 | Installed and tested |
| UI | React | Installed |
| Language | TypeScript | Installed |
| Styling | Tailwind CSS | Installed |
| Backend | NestJS 12 | Installed and tested |
| Runtime | Node.js 24 | Verified |
| Package manager | npm 11 | Verified |
| Database | Supabase PostgreSQL | Connected, migrations applied |
| Database region | Tokyo `ap-northeast-1` | Confirmed |
| Connection method | Supabase Session Pooler | Connected |
| ORM | Drizzle ORM | Configured |
| Migrations | Drizzle Kit | Seven migrations generated and applied manually |
| PostgreSQL driver | Postgres.js | Integrated |
| Environment loader | dotenv | Configured |
| Testing | Vitest | 14 tests passed |
| Version control | GitHub | Connected |
| Editor | Visual Studio Code | Used for development |

---

## 9. Not yet completed

### Authentication and authorization

- [ ] Configure Supabase Auth integration.
- [ ] Implement server-side access-token validation in NestJS.
- [ ] Implement secure profile creation and updates.
- [ ] Generate unique immutable MercaLoop UIDs.
- [ ] Implement role and permission management.
- [ ] Implement backend permission guards.
- [ ] Implement ownership checks.
- [ ] Review Supabase Row Level Security policies.
- [ ] Test access isolation between customers, resellers and admins.
- [ ] Implement Super Admin financial permission management.

### Financial account setup

- [ ] Review the chart of accounts with the agreed accounting model.
- [ ] Define and review system financial account codes.
- [ ] Define reseller wallet liability accounts.
- [ ] Define deposit clearing accounts.
- [ ] Define customer payment clearing accounts.
- [ ] Define deferred entitlement income / contract liability accounts.
- [ ] Define recognized platform income accounts.
- [ ] Define partner payable accounts.
- [ ] Define platform fee and refund accounts.
- [ ] Obtain accountant review of the financial mapping.
- [ ] Create reviewed and repeatable financial account seed data.

Do not invent account mappings or recognize prepaid entitlement income as earned revenue without the required review.

### Wallet operations

- [ ] Implement secure wallet spending.
- [ ] Add row locking or equivalent concurrency protection.
- [ ] Prevent wallet overdrafts.
- [ ] Enforce frozen and closed wallet restrictions on financial operations.
- [ ] Implement wallet transaction history.
- [ ] Implement wallet funding request records.
- [ ] Implement manual deposit verification and approval.
- [ ] Add deposit idempotency and reconciliation.
- [ ] Test concurrent wallet operations.

### Entitlement purchases

- [ ] Implement atomic wallet debit and entitlement purchase.
- [ ] Create completed purchase records and inventory lots.
- [ ] Create immutable entitlement movements.
- [ ] Prevent duplicate purchases and duplicate wallet debits.
- [ ] Implement entitlement quantity reservation.
- [ ] Implement release and consumption.
- [ ] Define and implement inventory lot cost allocation, such as FIFO, after business approval.
- [ ] Implement entitlement reconciliation.
- [ ] Implement deferred-income accounting entries according to accountant-approved policy.

### Order and fulfilment operations

- [ ] Implement reseller product listings.
- [ ] Implement reseller retail pricing.
- [ ] Implement customer storefronts.
- [ ] Implement checkout and order creation.
- [ ] Implement transactional entitlement reservation.
- [ ] Implement manual partner assignment.
- [ ] Implement split fulfilment.
- [ ] Implement customer receipt confirmation.
- [ ] Implement admin manual delivery verification.
- [ ] Implement independent customer payment verification.
- [ ] Implement payment allocations.
- [ ] Implement partial delivery and partial settlement eligibility.

### Financial approval workflows

- [ ] Implement reseller settlement records and items.
- [ ] Implement manual reseller settlement approval.
- [ ] Implement approve, hold and reject decisions.
- [ ] Implement separate Partner Payment Approval permission.
- [ ] Implement partner payment records and actual payment confirmation.
- [ ] Implement separate Customer Refund Approval permission.
- [ ] Implement manual refund review and approval.
- [ ] Implement financial adjustment permissions.
- [ ] Implement backend permission enforcement.
- [ ] Implement immutable financial audit records.
- [ ] Implement idempotency for all financial approval and posting commands.

### Frontend business features

- [ ] Build the customer storefront.
- [ ] Build the reseller dashboard.
- [ ] Build reseller shop management.
- [ ] Build product listing and pricing management.
- [ ] Build wallet and deposit screens.
- [ ] Build entitlement purchase and quantity screens.
- [ ] Build customer order tracking.
- [ ] Build admin dashboard.
- [ ] Build partner assignment and delivery management.
- [ ] Build payment verification screens.
- [ ] Build reseller settlement approval screens.
- [ ] Build partner payment approval screens.
- [ ] Build refund review screens.
- [ ] Build Super Admin permission management.
- [ ] Build financial and operational reporting.

### Remaining business decisions

- [ ] Define partner compensation terms.
- [ ] Define customer payment provider and verification process.
- [ ] Define customer payment conversion to USDT.
- [ ] Define reseller refund-loss allocation.
- [ ] Define withdrawal policy.
- [ ] Define supported delivery countries and coverage.
- [ ] Define inventory lot consumption/cost allocation policy.
- [ ] Obtain accountant review of deferred income and financial mappings.
- [ ] Complete applicable legal, licensing, KYC/AML, sanctions, consumer protection, privacy and tax reviews.

### Production readiness

- [ ] Configure separate development, staging and production environments.
- [ ] Select production hosting.
- [ ] Configure production secrets securely.
- [ ] Configure domain, wildcard DNS and SSL for reseller shops.
- [ ] Configure backups and recovery procedures.
- [ ] Configure monitoring and incident procedures.
- [ ] Complete security testing.
- [ ] Complete database integration and concurrency testing.
- [ ] Complete wallet and entitlement reconciliation.
- [ ] Complete order, payment and settlement reconciliation.
- [ ] Complete operational and compliance reviews.
- [ ] Obtain all required approvals before enabling live-money operations.

---

## 10. Current local development commands

### Frontend terminal

```powershell
cd E:\MercaLoop\merc-aloop\apps\web
npm.cmd run dev
```

Frontend address:

`http://localhost:3000`

### Backend terminal

```powershell
cd E:\MercaLoop\merc-aloop\apps\api
$env:PORT="4000"
npm.cmd run start:dev
```

Backend address:

`http://localhost:4000`

### Backend tests

```powershell
cd E:\MercaLoop\merc-aloop\apps\api
npm.cmd test
```

### TypeScript check

```powershell
cd E:\MercaLoop\merc-aloop\apps\api
npx.cmd tsc --noEmit
```

### Backend build

```powershell
cd E:\MercaLoop\merc-aloop\apps\api
npm.cmd run build
```

### Dependency security test

```powershell
cd E:\MercaLoop\merc-aloop\apps\api
npm.cmd audit
```

Last verified audit result:

`found 0 vulnerabilities`

### Database migration generation

Migrations are generated using Drizzle Kit, but must be reviewed before applying them.

**Never run `drizzle-kit migrate` for the existing Supabase project.** Migrations are manually reviewed and applied through the Supabase SQL Editor.

---

## 11. Git and GitHub status

GitHub repository:

`https://github.com/aan95work-svg/merc-aloop.git`

Local project:

`E:\MercaLoop\merc-aloop`

Current branch:

`main`

Confirmed commits:

- `5ae82e2` — Initial project foundation.
- `3b958ee` — Development progress documentation update.

Subsequent schema, migration, backend and documentation changes must be checked before committing.

Before every commit:

- Review `git status`.
- Confirm `.env` is ignored.
- Confirm `.env.example` contains placeholders only.
- Review changed and untracked files.
- Confirm `node_modules`, `.next`, `dist` and other generated folders are excluded.
- Never commit database credentials or private keys.

Do not assume the working tree is clean or that the latest changes have been pushed. Verify Git status before making that claim.

---

## 12. Current Supabase connection details

Project:

MercaLoop's independent Supabase project.

Region:

`ap-northeast-1` — Tokyo, Japan.

Connection method:

Session Pooler.

Database:

`postgres`.

Database role used during connection testing:

`postgres`.

Connection driver:

Postgres.js.

The database is connected and the seven initial migrations have been applied and verified.

The existing migrations must not be applied again.

The database still requires authentication integration, RLS policies, permission hardening, integration tests, backup testing and production security review.

Real database credentials must remain local and untracked.

Never paste connection strings, database passwords or service-role keys into public chats, documentation or GitHub.

---

## 13. Working agreement

- Keep MercaLoop completely separate from SGECORE and all other projects.
- Use free/open-source development tools wherever practical.
- Do not purchase paid development subscriptions unnecessarily.
- Explain technical points using simple wording.
- Work one step at a time.
- Provide one command or one logical task at a time when guiding local development.
- Wait for the user's output before proceeding.
- When modifying a file, ask for its complete current contents.
- Return the complete revised file so the user can replace it in one operation.
- Do not ask the user to manually insert individual lines when a complete-file replacement is practical.
- Verify every important change before moving forward.
- Never request or expose private database credentials in chat.
- Keep real secrets in local untracked environment files.
- Review every database migration before execution.
- Confirm the selected Supabase project is MercaLoop before applying new migrations.
- Never reapply migrations that have already been applied.
- Do not configure real-money flows during local development.
- Do not represent reseller prepaid entitlements as physical inventory at a reseller or confirmed partner-store stock.
- Do not automate partner contact, supplier orders, partner stock updates or courier integrations in the MVP.
- Never deduct the original reseller wholesale entitlement cost twice.
- Require manual approval for reseller settlements, partner payments and customer refunds.
- Enforce financial permissions on the backend, not only in the frontend.
- Record financial decisions in the audit trail.
- Do not mark features complete until they are implemented and tested.

**Core development principle:** Build MercaLoop as a secure, centrally managed global reseller marketplace with prepaid selling entitlements, independent local partner-store fulfilment, manually managed operational processes and accurately controlled reseller financial accounting.