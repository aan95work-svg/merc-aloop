# MercaLoop — Product and Functional Specification

**Status:** Updated baseline requirements following confirmation of the prepay model, local partner-store fulfilment, and manual financial approval workflows. Items marked **TBD** require a decision before the related production feature is enabled.

**Updated:** 26 November 2026

## 1. Product summary

MercaLoop is a centrally managed wholesale and reseller marketplace supported by a network of independent local partner stores in different countries. The platform operator manages the catalogue, wholesale prices, reseller prepaid selling entitlements, wallet approvals, customer orders, partner coordination, payments and settlement records.

Approved resellers use an internal USDT-denominated wallet to prepay for quantities of products at wholesale prices. The purchase creates a **reseller inventory entitlement** in MercaLoop: a recorded quantity the reseller is allowed to list and sell through their MercaLoop shop. It does not mean that physical goods are shipped to, stored by, or held by the reseller.

Physical products remain at independent partner stores operated by approved local contacts. When a customer orders from a reseller's shop, MercaLoop administrators manually contact a suitable partner store in the customer's delivery country, confirm availability and coordinate delivery. The partner store delivers directly to the customer.

The reseller's country does not determine the delivery source. For example, a reseller based in India may sell to a customer in the UK. MercaLoop operations coordinate with an approved UK partner store that can supply and deliver the product.

MercaLoop is not an automated supplier or dropshipping integration in the initial operating model. Do not implement automatic supplier API forwarding, automatic partner purchase orders or automatic courier integrations as assumed default behaviour. Partner contacts and fulfilment coordination are admin-operated.

## 2. Roles and permissions

- **Super Admin:** Full platform configuration and oversight. Manages staff permissions, including financial approval permissions.
- **Admin / operations staff:** Receives permissions assigned by Super Admin. Depending on permissions, staff may manage products, partner stores, partner availability, deposits, orders, fulfilment assignments, payment confirmations, refunds, reseller settlements and support.
- **Reseller / shop owner:** Manages their shop, retail prices, eligible prepaid inventory entitlements, orders and customer conversations; can view their own wallet and ledger.
- **Customer:** Browses a reseller's shop, places orders, provides delivery details and communicates with that reseller.
- **Local partner store / partner contact:** An independent business or contact that physically holds and delivers products. In the initial MVP, partners do not need platform login accounts or a self-service portal. Their store, location, contact details and product availability are maintained by authorized MercaLoop staff.

### 2.1 Separate financial permissions

Financial permissions must be separate and managed by Super Admin.

The system must support permissions for:

- Partner payment approval.
- Reseller settlement approval.
- Customer refund approval.
- Payment investigation and placing payments on hold.
- Financial payment rejection.
- Deposit verification and wallet credit approval.
- Financial adjustments, where separately authorized.

Super Admin assigns these permissions to trusted staff members.

Having general admin access must not automatically give someone permission to approve every financial action.

Every financial action must be checked by the backend. Hiding a button in the frontend is not authorization.

For every approval, hold or rejection, record:

- Admin identity.
- Action performed.
- Related order or financial transaction.
- Amount and currency, where applicable.
- Date and time.
- Reason or investigation notes.
- Decision and relevant evidence/reference.

Partner contact information, customer addresses and internal fulfilment notes must be restricted to authorized operations staff.

## 3. Account registration and identity

- Users register and authenticate through the platform authentication system.
- Each user receives a unique, immutable MercaLoop UID for support and manual deposit-credit workflows.
- A user profile stores contact and country information needed for support and orders.
- A user may become a reseller only after the platform's configured approval process, if approval is required.
- User roles, shop ownership and record access must be enforced server-side.

## 4. Central catalogue, reseller entitlements and partner-store stock

These are separate concepts and must never be represented as one inventory quantity.

### 4.1 Central catalogue

- Platform administrators create and manage categories, products, variants, images, descriptions, wholesale prices and catalogue availability.
- The catalogue is the central product list resellers can browse.
- Products may be associated with one or more partner stores or locations that report they can supply them.
- Product coverage and delivery availability are country- and location-specific. A product being listed in the central catalogue does not guarantee delivery to every country.

### 4.2 Reseller prepaid inventory entitlement (not physical possession)

- A reseller browses the central catalogue and prepays for a chosen quantity at the current wholesale price using their available USDT wallet balance.
- A successful purchase atomically debits the reseller wallet and creates a prepaid reseller inventory entitlement and purchase-lot record.
- The purchase record preserves the actual unit wholesale price, quantity, line total, product/variant and purchase time. Later catalogue price changes must not rewrite historical cost records.
- The purchased quantity becomes available for that reseller to list in their own shop. The reseller may set a retail price subject to platform rules.
- Entitlement quantities are tracked as available, reserved and sold, or an equivalent ledger-derived model. Orders reserve these quantities so the same entitlement cannot be sold twice.
- The entitlement is a platform accounting and commercial record. It is not proof that the reseller physically owns or possesses the product. The UI must not claim otherwise.
- Multiple purchases of the same variant at different wholesale prices must retain separate cost lots. The allocation method used when units are sold (for example, FIFO) is TBD and must be selected before cost/profit reporting is enabled.

### 4.3 Physical stock at partner stores

- Physical goods remain at partner stores, not with the reseller.
- The admin area records partner stores, store locations, contacts, products/variants they can supply, reported quantities where available, last-reported/last-verified timestamps and operational status.
- Partner-reported availability is an operational indication, not a real-time guarantee. There is no automatic inventory API in the MVP.
- After an order arrives, an administrator contacts the appropriate local partner and confirms that the partner can fulfil the requested product and quantity. The administrator records the confirmation and assignment.
- The physical partner stock record and reseller entitlement record are separate. A reseller may have a prepaid entitlement while a particular destination's partner store is temporarily out of stock.
- If the first partner cannot fulfil, operations may contact another suitable partner. If no partner can fulfil, the order follows an explicit cancellation/refund process and the reseller entitlement reservation is released or otherwise resolved according to the order state.

### 4.4 Reseller inventory listing

- A reseller may list only product variants for which they have eligible available prepaid entitlement.
- Shop listing quantity must be derived from or safely constrained by the reseller's available entitlement. It must not be an independent editable stock count that can exceed entitlement.
- A public listing must not expose wholesale purchase cost, partner contacts, partner stock notes, wallet ledger entries or admin-only information.
- At checkout, the destination country/region must be checked against platform serviceability and known partner coverage.
- Final partner stock confirmation remains a manual operations step after the order is placed. Checkout must not promise delivery based solely on a stale partner availability record.

## 5. Reseller storefronts

- Each reseller has an individual shop with a unique slug and a subdomain such as `shopname.mercaloop.com`.
- A shop displays only products and quantities made available through that reseller's eligible prepaid entitlements, with the reseller's retail prices.
- Wholesale purchase cost, other resellers' data, internal wallet ledger details and admin-only partner information must never appear in a public shop.
- The platform needs wildcard DNS and SSL for subdomains at production launch. Local development can use a shop route or test host mapping before the real domain is purchased.
- Resellers can manage supported shop details, product visibility and retail pricing within platform rules.

## 6. Wallet funding

The reseller wallet is an internal USDT-denominated accounting balance. It is not itself a blockchain wallet and must not imply that MercaLoop controls user private keys.

### 6.1 Crypto deposits

- Admin configures supported assets/networks, receiving addresses, QR codes, minimums, maximums, instructions and enabled/disabled status.
- Initial examples include USDT on Tron (TRC20), BNB Smart Chain (BEP20) and Ethereum (ERC20). Asset and network are separate fields.
- The reseller selects an available deposit method, sees its configured address and instructions, submits the amount and transaction hash (TXID), and receives a pending deposit request.
- An admin independently verifies the transaction on the relevant network/provider, including asset, network, receiving address, amount, confirmations and transaction status, before approval.
- A screenshot or user-submitted TXID alone is not proof of funds received. Do not automatically credit a wallet just because a request was submitted.
- Approval creates one immutable wallet ledger transaction. Repeated clicks or retries must not create duplicate credits.
- Deposit verification and wallet credit permissions must be enforced server-side.
- **TBD:** Crypto provider or explorer process, confirmation policy, supported assets/networks, deposit fees and limits.

### 6.2 Bank-transfer deposits via support

- A reseller who cannot use crypto contacts customer support.
- Support provides the appropriate local bank/payment instructions for that user's country through an approved support process.
- The reseller transfers fiat and supplies the requested reference/details.
- An authorized admin verifies that funds actually arrived in the platform's bank account, applies the configured exchange rate and fees, then manually enters the reseller UID and approved USDT credit amount in the admin panel.
- The system records the fiat amount, fiat currency, reference, exchange rate, fees, USDT amount, verifier and timestamps.
- An uploaded receipt image is supporting information, not proof by itself.
- **TBD:** Supported countries, bank accounts/payment partners, exchange-rate source, rate-lock policy, conversion spread, fees, refund handling and applicable compliance process.

## 7. Customer orders and manual partner fulfilment

- A customer visits a reseller's storefront, views retail prices and submits an order with a delivery address.
- The order appears in both the reseller dashboard and admin dashboard.
- The system atomically reserves the required reseller entitlement quantity when the order is accepted, so that entitlement cannot be sold twice.
- The order destination determines which partner stores may be suitable. The reseller's own country does not determine the delivery source.
- Admin reviews the order and manually contacts a suitable local partner store in the destination country. Admin shares the product, variant, quantity and delivery address through an approved operational process.
- Admin records which partner/location was contacted or assigned, the partner's stock/fulfilment confirmation, assignment status, delivery reference/evidence and customer-payment status.
- One order item may be split across more than one partner store if operations permits it. Assignments must record the quantity handled by each partner.
- Partner store confirmation is a separate operational checkpoint. If a partner cannot fulfil, operations may reassign or cancel the affected quantity and release its reseller entitlement reservation as appropriate.
- The partner delivers directly to the customer.
- Customer delivery confirmation must be recorded in the order.
- If the customer does not respond, an authorized MercaLoop admin must manually check the delivery evidence and record whether delivery has been verified. The system must not automatically assume delivery just because the partner reports it.
- Customer delivery and customer payment verification are separate conditions.
- MercaLoop must independently verify that the customer's payment was actually received. A screenshot or customer claim alone is not sufficient proof of payment.
- A delivered order with unpaid or unverified customer payment is not eligible for reseller settlement or partner payment.
- A payment without completed delivery and the required delivery verification is also not eligible for settlement under the agreed initial workflow.
- Sensitive representative contact information, partner purchase details and internal notes remain admin-only.
- Orders should support partial quantities, cancellations, failed delivery, returns, disputes and refunds through explicit states and audited actions.
- Customer-to-reseller chat is required for product questions and order-related communication. Admin support/oversight may be added with permission controls.

### 7.1 Customer checkout payment method

Crypto was previously selected as the initial customer-payment direction. Keep checkout/payment methods configurable. Do not hard-code a provider or mark a payment received automatically until the provider and independent verification process are selected.

MercaLoop must verify actual receipt of customer funds before approving related reseller or partner payments.

## 8. Reseller entitlement accounting and settlement — Prepay / Option A

### 8.1 Entitlement purchase and income recognition

The reseller prepays the wholesale amount when purchasing inventory entitlement.

The initial accounting approach is:

- Record the received amount as deferred platform income or a contract liability associated with unused entitlements.
- Do not automatically count the full entitlement purchase amount as earned platform income immediately.
- Recognize the appropriate income later when the entitlement is used or the applicable earning condition is met.
- The exact accounting treatment and timing must be reviewed and approved by a qualified accountant before production financial operations.

This is a provisional business and system-design decision, not a finalized accounting or legal conclusion.

### 8.2 Reseller settlement conditions

The reseller prepays the wholesale amount when purchasing entitlement. The wholesale amount must not be deducted again from the reseller's sale proceeds.

A reseller settlement is eligible for review only when:

1. The relevant product quantity has been delivered.
2. The customer has confirmed receipt, or an authorized admin has manually verified delivery.
3. MercaLoop has independently verified that the customer's payment was received.
4. The eligible amount and applicable separately configured/disclosed fees or adjustments have been calculated.
5. An admin with the correct reseller settlement permission has reviewed the order.

**Every reseller settlement requires manual admin approval in the MVP.** The system must not automatically credit reseller proceeds merely because the delivery and payment conditions appear complete.

### 8.3 Reseller settlement decisions

The authorized admin can:

- **Approve:** Approve the eligible amount. The system credits the reseller wallet once through an immutable ledger transaction.
- **Hold:** Pause settlement while the admin investigates. No reseller wallet credit is created while the settlement is on hold.
- **Reject:** Reject the settlement with a recorded reason. No reseller wallet credit is created.

The system must record the admin, decision, amount, order, timestamp and reason/evidence.

A held settlement may be reviewed again and later approved or rejected by an authorized admin. Repeated approval requests or retries must never create duplicate credits.

### 8.4 Settlement example

Example with no fees:

1. Opening reseller wallet: 1,000 USDT.
2. Purchase entitlement for 10 units at 80 USDT each: debit 800 USDT. Available wallet becomes 200 USDT.
3. Reseller lists the 10 units at 100 USDT each.
4. Customer orders all 10 units. The system reserves 10 entitlement units.
5. Admin coordinates with a suitable local partner store.
6. Partner delivers the products.
7. Customer confirms receipt, or an admin manually verifies delivery.
8. MercaLoop independently verifies receipt of 1,000 USDT from the customer.
9. An authorized admin reviews and approves the reseller settlement.
10. The system credits 1,000 USDT once.
11. Final reseller wallet: 1,200 USDT.

The reseller's gross spread is 200 USDT before any separately configured/disclosed fees or adjustments.

Do not deduct the 800 USDT wholesale amount again at sale.

Settlement must be tied to the exact order quantities and reseller entitlement lots consumed. On partial delivery/payment, only the eligible delivered and paid quantity may be considered for settlement and must receive the required manual approval. Cancellations release reservations where appropriate. Refunds and fees are separate ledger events, never silent edits to completed entries.

### 8.5 Partial settlement and duplicate prevention

- Support partial quantities and partial eligible settlement where the order is only partly delivered and paid.
- Track the eligible and already-settled quantities/amounts so the same order value cannot be credited twice.
- Use unique idempotency keys for financial operations.
- Keep posted ledger entries immutable.
- Any correction must use a separately recorded adjustment or reversal, with appropriate authorization and audit records.

## 9. Partner payment policy

MercaLoop receives the customer's payment and pays the partner store separately.

### 9.1 When partner payment can be approved

A partner payment becomes eligible for admin review after:

1. The partner has delivered the relevant product quantity.
2. The customer has confirmed delivery, or an authorized MercaLoop admin has manually checked the delivery evidence and verified successful delivery.
3. MercaLoop has independently verified receipt of the customer's payment.
4. The partner payment amount and supporting fulfilment records have been checked.

### 9.2 Manual partner payment approval

Partner payments require manual approval by an admin who has the separate Partner Payment Approval permission.

The system must not automatically pay partner stores based only on an order being marked delivered or a partner reporting that delivery occurred.

The admin reviews the payment and approves it before the payment is processed.

Record:

- Partner store and location.
- Related order and order items.
- Delivered quantity.
- Agreed partner compensation amount.
- Payment currency and method.
- Delivery confirmation or admin verification evidence.
- Customer payment verification.
- Approving admin and timestamp.
- Payment reference and final payment status.

Partner payment decisions must be auditable.

### 9.3 Partner compensation

Partner compensation is separate from reseller entitlement wholesale cost and reseller settlement.

Do not infer partner compensation from the reseller's wholesale price. The partner amount, pricing basis, currency, payment method and commercial arrangement must be explicitly agreed and recorded.

**TBD:** Partner compensation rates, payment methods, timing, reconciliation, dispute handling and the legal/commercial agreement with each partner.

## 10. Customer refunds

Every customer refund requires manual review and approval by an authorized MercaLoop admin in the MVP.

There must be no automatic customer refunds in the initial version.

### 10.1 Refund process

1. Customer submits a refund request or an authorized admin records the refund case.
2. The refund remains pending review.
3. An authorized admin checks the order, customer payment, delivery evidence and reason for the request.
4. An admin with the Customer Refund Approval permission approves or rejects the refund.
5. If approved, the refund is processed using the configured payment method/provider.
6. The system records the refund transaction and final outcome.

### 10.2 Refund decision records

Record:

- Order and customer.
- Original payment reference.
- Requested and approved refund amount.
- Refund reason.
- Supporting evidence.
- Admin identity.
- Decision and timestamp.
- Payment-provider or transaction reference.
- Final refund status.

A rejected refund must include a recorded reason. No money should be returned for a rejected request.

Refunds must be recorded as separate financial events. Never edit or delete the original posted ledger transaction to represent a refund.

**TBD:** Refund eligibility, return requirements, partial refund rules, payment-provider capabilities, refund timing, fees, currency conversion and how approved refunds affect partner compensation and reseller settlements. Do not silently deduct an amount from a reseller wallet or partner payment without an approved policy and recorded financial transaction.

## 11. Dashboards

### 11.1 Reseller dashboard

- Overview and shop performance.
- Shop profile and storefront settings.
- Central wholesale product marketplace.
- My prepaid inventory entitlements: available/reserved/sold quantities and historical unit costs.
- Retail pricing and shop product visibility.
- Orders and order details.
- USDT wallet balance and immutable transaction history.
- Deposit requests and status.
- Reseller settlement history and statuses, including pending, approved, held and rejected.
- Customer conversations/messages.
- Notifications and account settings.

The reseller dashboard must describe the reseller's quantity as platform inventory entitlement or available selling quantity, not physical stock at the reseller's premises.

### 11.2 Admin dashboard

- Overview and operational queue.
- User, reseller and shop management.
- Categories, products, variants, images and wholesale prices.
- Country and destination serviceability configuration.
- Partner store, partner location, partner contact and partner product-availability management.
- Deposit networks, addresses, QR codes and configuration.
- Crypto deposit review and manual bank deposit verification/crediting.
- Wallet ledger lookup and audited adjustments.
- Reseller prepaid entitlement purchases, lots and movements.
- Orders, entitlement reservations, partner assignments and fulfilment records.
- Customer payment verification.
- Customer delivery confirmation and manual delivery verification.
- Partner payment review, approval and payment records.
- Reseller settlement review, approval, hold and rejection.
- Customer refund review, approval and rejection.
- Financial audit logs and admin decision history.
- Staff roles and separate financial permissions managed by Super Admin.
- Fees, exchange-rate settings and reports.

### 11.3 Customer storefront

- Reseller shop home and product catalogue.
- Product details and destination availability information.
- Cart and checkout.
- Order confirmation and order status.
- Customer-to-reseller chat.
- Account/profile and order history where accounts are enabled.
- Delivery confirmation and refund request functionality, according to the configured order process.

## 12. Countries and serviceability

The brand may be presented as global, but delivery must only be offered to destinations where the admin has configured an operational fulfilment path and partner-store coverage.

Checkout must validate destination support and the reseller's available entitlement before accepting an order.

Partner-reported availability is not a final guarantee. Manual partner confirmation is required after order placement.

Do not promise worldwide delivery merely because the site is accessible worldwide.

## 13. Non-functional requirements

- Responsive, accessible UI for desktop and mobile.
- Secure authentication, role-based access control and server-side authorization.
- Separate financial approval permissions enforced on the backend.
- Validate all amounts, quantities, prices, ownership and order states on the server.
- Use database transactions for wallet debits/credits, entitlement changes, reservations and settlement.
- Use idempotency keys and unique constraints to prevent duplicate financial or inventory operations.
- Append-only financial ledger and audit trail. Never edit or delete completed ledger rows to correct an error.
- Record the identity of every admin who approves, holds or rejects a financial action.
- Posted financial transactions must be immutable. Corrections must use authorized reversal or adjustment transactions.
- Store timestamps in UTC and render in the user's locale.
- Protect customer personal data and restrict partner contacts, customer addresses and internal notes.
- Backups, monitoring, error reporting, rate limiting, abuse controls and incident procedures are required before production.
- No real funds or production financial balances during local development.
- Do not represent reseller entitlements as physical stock or partner-reported stock as real-time guaranteed stock.
- No financial approval must rely only on frontend checks.
- No automatic partner payments, reseller settlements or customer refunds in the initial MVP.
- Keep financial operations auditable and reconcilable.

## 14. Decisions still required before production

### Legal and compliance

- Legal entity, operating jurisdictions, licensing/compliance, KYC/AML and sanctions obligations.
- Tax, invoices, consumer protection, privacy policy and terms.
- Accounting review and approval of entitlement income recognition, deferred income/contract liability treatment, refund accounting and partner payable treatment.

### Payments and wallets

- Crypto custody/payment provider and exact supported assets/networks.
- Customer checkout provider and independent confirmation method.
- Supported countries, bank accounts/payment partners, exchange-rate source and conversion fees.
- Reseller withdrawal policy and withdrawal availability.
- Deposit and withdrawal limits, fees and reconciliation procedures.

### Orders and fulfilment

- Supported countries, partner stores, product coverage, service levels and delivery fees.
- Partner stock verification/update process and how often partner availability becomes stale.
- Returns, failed-delivery, dispute and refund eligibility policies.
- Delivery evidence requirements when a customer does not respond.
- Partial fulfilment and cancellation handling.

### Partner payments

- Partner compensation, partner payables and partner payment/reconciliation policy.
- Agreed partner rates and commercial agreements.
- Partner payment methods, currency and timing.
- How partner payments are handled when orders are partially fulfilled or refunded.

### Reseller settlements

- Platform fees and commissions.
- Reseller settlement adjustments and disclosure rules.
- How partial refunds or returns affect previously approved reseller settlements.
- Whether additional review or dual approval is required for large payments.

### Financial and operational controls

- Which staff members receive each financial permission.
- Whether high-value approvals require a second admin.
- Super Admin account protection and emergency access procedures.
- Audit-log retention and financial reconciliation procedures.

### Inventory accounting

- Inventory entitlement cost allocation method when the same reseller buys the same variant at different wholesale prices (for example, FIFO).
- Exact point at which entitlement-related platform income is recognized, subject to accountant review.

No production or live-money flow should be enabled until the relevant legal, accounting, payment, security and reconciliation requirements are reviewed and approved.