# DigiMart Complete Backend Development Roadmap

**Project:** DigiMart
**Document:** Expanded complete backend implementation plan and progress tracker
**Reference platform:** [Router-Switch](https://www.router-switch.com/)
**Backend stack:** Node.js, Express 5, TypeScript, PostgreSQL, Prisma 8 contract-based ORM
**Authentication:** JWT with secure session/refresh-token handling
**Payments:** Paystack
**API style:** REST
**Last progress review:** 12 December 2026
**Roadmap revision:** Expanded enterprise scope aligned with Router-Switch functional reference

> This is the master backend checklist. It covers the backend required to power the individual storefront, corporate procurement portal, and administration system. The Router-Switch website is a functional reference, not a source to copy code, branding, text, or protected assets from.

---

## 1. Overall backend completion status

Statuses are deliberately conservative. A feature is marked complete only after its implementation, validation, and relevant tests have passed. A successful Postman response alone does not make an entire phase complete.

| Phase | Backend workstream | Status |
|---|---|---|
| 1 | Backend foundation and administration | **VERIFIED: foundation and integration/unit suites passing** |
| 2 | Customer and business account systems | **In progress: accounts, addresses, invitations, verification, deletion requests, preferences, business profiles, membership permissions, tenant isolation, activity trail and notification APIs are implemented and covered by integration tests. Remaining: business document uploads, email delivery abstraction, templates and retry logging** |
| 3 | Categories, brands and manufacturers | **In progress: hierarchy and manufacturer APIs verified** |
| 4 | Advanced product catalogue | **In progress: structured product metadata, media, specifications and variants verified** |
| 5 | Inventory, suppliers and sourcing | **VERIFIED core slice: warehouses, supplier mappings, balances, purchase orders and partial goods receipts** |
| 6 | Pricing, currencies and promotions | **VERIFIED core: NGN/source pricing fields, dated exchange rates, price lists and coupon/promotion validation** |
| 7 | Search, filtering and product discovery | **VERIFIED: text/SKU/MPN search, suggestions, filtering, sorting and pagination** |
| 8 | B2B quotations and procurement | **VERIFIED core: business tenant, memberships, RFQs and quote lifecycle APIs** |
| 9 | Cart, checkout and payment processing | **VERIFIED core: persistent cart, transactional checkout, sale/promotion totals, idempotency, Paystack and refunds** |
| 10 | Orders, fulfilment, shipping and after-sales | **VERIFIED core: order lifecycle, shipments, RMA and warranty claim APIs** |
| 11 | Storefront backend integration and content APIs | **VERIFIED core: public homepage, banners, FAQs, SEO content pages and newsletter consent APIs** |
| 12 | Business portal, admin operations and CMS APIs | **VERIFIED core: business dashboard, addresses, member portal, RFQs/quotes and CMS content APIs** |
| 13 | Customer support, analytics and automation | **In progress: support-ticket creation, ownership, messages and admin status/assignment APIs are verified** |
| 14 | Security hardening, performance, testing and deployment | **In progress: foundation hardening and integration suites exist; production operations remain incomplete** |

### Status legend

- [x] Verified complete: implementation and required tests have passed.
- [~] In progress or partially verified.
- [ ] Not started or not yet verified.
- **Blocked:** work cannot safely proceed until the stated issue is resolved.

### Current verified progress

The following Phase 1 endpoints were manually checked in Postman and returned expected responses:

- [x] `GET /api/admin/dashboard`
- [x] `GET /api/products/admin/all`
- [x] `GET /api/categories`
- [x] `GET /api/products/admin/inventory/summary`
- [x] `GET /api/products/admin/inventory/movements`
- [x] `GET /api/orders/all`
- [x] `GET /api/admin/customers`
- [x] `GET /api/admin/admins`
- [x] `GET /api/admin/activity-logs`
- [x] `GET /api/admin/customers/:id`
- [x] `PATCH /api/admin/customers/:id/status`
- [x] Confirmed that a deactivated customer cannot log in.

Still outstanding in Phase 1:

- [x] **VERIFIED** Diagnose and fix the failing automated integration suites:
  - `test/administration.integration.test.ts`
  - `test/order-inventory.integration.test.ts`
  - `test/payment-management.integration.test.ts`
- [x] **VERIFIED** Re-run the complete automated test command and confirm all suites pass.
- [x] **VERIFIED** Verify `GET /api/admin/admins/:id`.
- [x] **VERIFIED** Verify `GET /api/admin/activity-logs/:id`.
- [x] **VERIFIED** Verify `GET /api/admin/recent-orders`.
- [x] **VERIFIED** Verify `GET /api/admin/top-products`.
- [x] **VERIFIED** Verify payment administration routes after confirming their actual mount path.
- [ ] Review authorization, validation, error handling and pagination across all Phase 1 routes.
- [ ] Record the final test output before marking Phase 1 complete.

---

# PART A: COMPLETE BACKEND BUILD PLAN

## Phase 1: Backend foundation and administration

**Goal:** Establish a reliable backend foundation and complete administrative operations.

### 1.1 Project and server foundation
- [x] **VERIFIED** Confirm the backend folder structure and module boundaries.
- [x] **VERIFIED** Configure Express 5 and the TypeScript build.
- [x] **VERIFIED** Configure development, test and production environment variables.
- [x] **VERIFIED** Add environment validation at startup.
- [x] **VERIFIED** Configure CORS with an explicit allowlist.
- [x] **VERIFIED** Add JSON and URL-encoded request parsing with safe limits.
- [x] **VERIFIED** Add centralized error-handling middleware.
- [x] **VERIFIED** Add 404 handling for unknown routes.
- [x] **VERIFIED** Add request logging and request correlation IDs.
- [x] **VERIFIED** Add health and readiness endpoints.
- [x] **VERIFIED** Configure graceful shutdown.

### 1.2 Database and Prisma 8
- [ ] Confirm PostgreSQL connection configuration.
- [ ] Keep the existing Prisma 8 contract-based setup. Do not replace it with a traditional `schema.prisma` workflow.
- [ ] Validate the contract and generated database artifacts.
- [ ] Establish a repeatable migration and baseline process.
- [ ] Confirm indexes, unique constraints, foreign keys and delete behavior.
- [ ] Add database backup and restore procedures.
- [ ] Test transaction boundaries and rollback behavior.
- [ ] Document database setup for a new developer.

### 1.3 Authentication and authorization foundation
- [x] **VERIFIED** Verify administrator login and customer login boundaries.
- [x] **VERIFIED** Hash passwords with bcrypt and enforce password rules.
- [x] **VERIFIED** Validate JWT signature, issuer, audience and expiry.
- [x] **VERIFIED** Load current account status and role from the database for protected operations.
- [x] **VERIFIED** Implement role-based authorization.
- [x] **VERIFIED** Prevent privilege escalation and self-assigned administrator roles.
- [x] **VERIFIED** Add rate limiting to authentication endpoints.
- [x] **VERIFIED** Standardize authentication and authorization errors.

### 1.4 Administration APIs
- [x] **VERIFIED** Admin dashboard statistics.
- [x] **VERIFIED** Recent orders.
- [x] **VERIFIED** Top-selling products.
- [x] **VERIFIED** Customer listing with pagination and filters.
- [x] **VERIFIED** Customer detail.
- [x] **VERIFIED** Customer activation/deactivation.
- [x] **VERIFIED** Administrator listing and detail.
- [x] **VERIFIED** Administrator creation.
- [x] **VERIFIED** Administrator activation/deactivation.
- [x] **VERIFIED** Protect the last active administrator from deactivation.
- [x] **VERIFIED** Admin activity logging.
- [x] **VERIFIED** Activity-log listing and detail.
- [x] **VERIFIED** Inventory administration and movement history.
- [x] **VERIFIED** Payment administration and refund controls.
- [x] **VERIFIED** Ensure sensitive admin actions are logged.

### 1.5 Phase 1 verification
- [x] **VERIFIED** Unit tests.
- [x] **VERIFIED** Integration tests.
- [ ] Authorization tests for each admin role.
- [ ] Validation and error-path tests.
- [ ] Postman smoke-test collection.
- [ ] Resolve all currently failing integration suites.
- [ ] Mark Phase 1 complete only when the full test suite passes.

## Phase 2: Customer and business account systems

**Goal:** Support individual shoppers and organizations with secure accounts and multi-user business membership.

### 2.1 Individual customer accounts
- [x] **VERIFIED** Customer registration and validation.
- [x] **VERIFIED** Customer login and logout.
- [x] **VERIFIED** Refresh-token/session lifecycle.
- [x] **VERIFIED** Email verification.
- [x] **VERIFIED** Forgot-password and secure reset flow.
- [x] **VERIFIED** Profile read/update.
- [x] **VERIFIED** Email and phone change verification.
- [x] **VERIFIED** Password change and session revocation.
- [x] **VERIFIED** Account deactivation/deletion request.
- [x] **VERIFIED** Customer dashboard summary.
- [x] **VERIFIED** Customer order-history integration.

### 2.2 Customer addresses
- [x] **VERIFIED** Create, read, update and delete addresses.
- [x] **VERIFIED** Shipping and billing address types.
- [x] **VERIFIED** Default shipping and billing address rules.
- [x] **VERIFIED** Address ownership checks on every operation.
- [ ] Preserve immutable shipping-address snapshots on orders.
- [ ] Validate Nigerian and international address fields.

### 2.3 Business accounts
- [x] **VERIFIED** Business registration with owner membership creation in one transaction.
- [x] **VERIFIED** Legal name, trading name and registration details.
- [x] **VERIFIED** Industry, company size and business type.
- [x] **VERIFIED** Official email, phone and website.
- [x] **VERIFIED** Registered and operational addresses.
- [x] **VERIFIED** Business profile read/update with owner-only authorization and field validation.
- [x] **VERIFIED** Business status lifecycle with admin status changes and audit logging.
- [x] **VERIFIED** Business verification submission and review.
- [ ] Private document upload, storage and access controls.
- [x] **VERIFIED** Admin approval, rejection and request-for-more-information workflows.

### 2.4 Business membership and permissions
- [x] **VERIFIED** Business owner membership.
- [x] **VERIFIED** Employee invitations.
- [x] **VERIFIED** Invitation expiry and one-time acceptance.
- [x] **VERIFIED** Multiple users per business.
- [ ] One user may belong to multiple businesses.
- [x] **VERIFIED** Roles scoped to each business, not stored as global user roles.
- [x] **VERIFIED** Membership activation, suspension and removal.
- [x] **VERIFIED** Permission checks and tenant isolation.
- [x] **VERIFIED** Prevent unauthorized access across businesses.
- [x] **VERIFIED** Business activity audit trail (business actions recorded in `AdminActivityLog` with `resourceType: BUSINESS`).

### 2.5 Notifications and verification
- [x] **VERIFIED** Notification data model and APIs (list, mark read, unread count, mark all read).
- [x] **VERIFIED** Read/unread state.
- [ ] Email notification service abstraction.
- [ ] Templates for verification, invitation and account-security messages.
- [x] **VERIFIED** Notification preferences.
- [ ] Retry and failure logging.

### 2.6 Phase 2 verification
- [x] **VERIFIED** Customer registration/login tests (`test/account-security.integration.test.ts`).
- [x] **VERIFIED** Password reset and email-verification tests (`test/account-security.integration.test.ts`).
- [ ] Address ownership tests.
- [x] **VERIFIED** Business registration and verification tests (`test/business-accounts.integration.test.ts`).
- [x] **VERIFIED** Invitation expiry and acceptance tests (`test/business-accounts.integration.test.ts`).
- [x] **VERIFIED** Business-role authorization tests (`test/business-accounts.integration.test.ts`).
- [x] **VERIFIED** Cross-tenant access-denial tests (`test/business-accounts.integration.test.ts`).
- [x] **VERIFIED** Admin business-management tests (`test/business-accounts.integration.test.ts`).

## Phase 3: Categories, brands and manufacturers

**Goal:** Build a maintainable product taxonomy and manufacturer directory.

- [x] **VERIFIED** Category CRUD and hierarchy.
- [x] **VERIFIED** Parent/child category relationships.
- [x] **VERIFIED** Category slug generation and uniqueness.
- [x] **VERIFIED** Category activation/deactivation.
- [x] **VERIFIED** Category ordering and navigation metadata.
- [x] **VERIFIED** Brand/manufacturer records.
- [x] **VERIFIED** Manufacturer profile, logo and website.
- [x] **VERIFIED** Manufacturer contact and support information.
- [x] **VERIFIED** Brand-to-product relationships.
- [ ] Category and brand filters.
- [ ] Admin permissions for taxonomy management.
- [x] **VERIFIED** Prevent deletion where products or historical records depend on a record.
- [ ] Seed initial categories and manufacturers.
- [x] **VERIFIED** Test hierarchy integrity, slug collisions and product relationships.

## Phase 4: Advanced product catalogue

**Goal:** Support enterprise IT hardware product data beyond a basic name, price and stock record.

- [x] **VERIFIED** Product identity, SKU and manufacturer part number.
- [x] **VERIFIED** Product title, slug and descriptions.
- [x] **VERIFIED** Brand, manufacturer and category relationships.
- [x] **VERIFIED** Product images and media gallery.
- [x] **VERIFIED** Product specifications as structured attributes.
- [ ] Technical specification groups by product type.
- [x] **VERIFIED** Product variants and configurable options.
- [ ] Related, compatible and accessory products.
- [ ] Product bundles and kits.
- [x] **VERIFIED** Warranty and support information.
- [x] **VERIFIED** Condition and product-grade fields where relevant.
- [x] **VERIFIED** Product lifecycle and publication status.
- [ ] Draft, review, scheduled and published states.
- [ ] Product import/export.
- [ ] Bulk product updates.
- [ ] Product change history.
- [ ] Product validation and duplicate SKU/MPN prevention.
- [ ] Product API pagination and filtering.
- [ ] Tests for product relationships, variants and catalogue visibility.

## Phase 5: Inventory, suppliers and sourcing

**Goal:** Track stock accurately across warehouses and suppliers.

- [x] **VERIFIED** Inventory balance per product and location.
- [x] **VERIFIED** Warehouse/location records.
- [x] **VERIFIED** Stock receipts.
- [x] **VERIFIED** Stock adjustments with reasons.
- [x] **VERIFIED** Stock transfers between locations.
- [x] **VERIFIED** Stock reservations.
- [x] **VERIFIED** Reservation expiry and release.
- [ ] Available-to-sell calculation.
- [ ] Low-stock thresholds and alerts.
- [ ] Out-of-stock handling.
- [x] **VERIFIED** Inventory movement audit trail.
- [x] **VERIFIED** Supplier records and contacts.
- [x] **VERIFIED** Supplier product mappings and supplier SKUs.
- [x] **VERIFIED** Supplier cost and lead-time data.
- [x] **VERIFIED** Purchase orders to suppliers.
- [x] **VERIFIED** Goods-received workflow.
- [x] **VERIFIED** Partial deliveries and backorders.
- [ ] Supplier performance metrics.
- [x] **VERIFIED** Prevent negative stock unless an explicit business rule allows it.
- [x] **VERIFIED** Concurrency-safe stock updates and transaction tests.

## Phase 6: Pricing, currencies and promotions

**Goal:** Implement reliable retail and corporate pricing.

- [x] **VERIFIED** Store source price and source currency.
- [x] **VERIFIED** Support NGN and USD product-price entry.
- [x] **VERIFIED** Maintain a dated USD/NGN exchange-rate history.
- [ ] Scheduled exchange-rate retrieval and validation, initially daily.
- [ ] Recalculate NGN display prices when the exchange rate changes.
- [ ] Customers see NGN prices only.
- [ ] Preserve the exact NGN unit price on every order item at purchase time.
- [ ] Define rounding and exchange-rate fallback rules.
- [x] **VERIFIED** Retail price, sale price and compare-at price.
- [x] **VERIFIED** Business/customer-group price lists.
- [ ] Volume and quantity-tier pricing.
- [ ] Contract pricing for approved business accounts.
- [x] **VERIFIED** Promotion and coupon rules.
- [x] **VERIFIED** Start/end dates, usage limits and eligibility.
- [ ] Tax configuration and price display rules.
- [ ] Price audit history.
- [x] **VERIFIED** Prevent expired or invalid promotions from applying.
- [ ] Test currency conversion, rounding, scheduled updates and historical order prices.

## Phase 7: Search, filtering and product discovery

**Goal:** Make large IT catalogues discoverable.

- [x] **VERIFIED** Product search endpoint.
- [x] **VERIFIED** Search by product name, SKU and manufacturer part number.
- [x] **VERIFIED** Search by brand, manufacturer and category.
- [x] **VERIFIED** Technical specification filters.
- [x] **VERIFIED** Price range filters.
- [x] **VERIFIED** Availability and stock filters.
- [x] **VERIFIED** Sorting by relevance, price and newest.
- [x] **VERIFIED** Pagination or cursor-based pagination.
- [x] **VERIFIED** Search suggestions/autocomplete.
- [x] **VERIFIED** Synonyms and common product terminology.
- [x] **VERIFIED** Search analytics and popular queries.
- [x] **VERIFIED** Recently viewed products, if account/privacy rules permit.
- [ ] Related and compatible product discovery.
- [ ] Search indexing and re-indexing strategy.
- [ ] Performance tests on a realistic catalogue size.

## Phase 8: B2B quotations and procurement

**Goal:** Enable corporate buyers to request pricing and manage procurement workflows.

- [x] **VERIFIED** Request-for-quotation (RFQ) creation.
- [x] **VERIFIED** RFQ line items, quantities and specifications.
- [ ] RFQ attachments with secure access.
- [x] **VERIFIED** RFQ submission and status lifecycle.
- [ ] Admin/sales assignment.
- [ ] Clarification messages and activity history.
- [x] **VERIFIED** Quote creation and revision history.
- [x] **VERIFIED** Quote expiry date.
- [x] **VERIFIED** Quote line pricing, discounts, taxes and delivery costs.
- [ ] Convert accepted quote to order.
- [ ] Quote PDF/document generation.
- [ ] Business purchase orders and PO numbers.
- [ ] Procurement approval rules.
- [ ] Multi-step approval workflows.
- [ ] Spending limits and authorized approvers.
- [ ] Approval, rejection and cancellation history.
- [x] **VERIFIED** Tenant-scoped access to RFQs and quotes.
- [ ] Tests for quote revision, expiry, acceptance and approval permissions.

## Phase 9: Cart, checkout and payment processing

**Goal:** Provide secure and reliable individual and business checkout.

- [x] **VERIFIED** Persistent customer cart.
- [x] **VERIFIED** Guest cart.
- [x] **VERIFIED** Add, update and remove cart items.
- [x] **VERIFIED** Merge guest cart after login.
- [x] **VERIFIED** Validate product status and price at checkout.
- [x] **VERIFIED** Validate available inventory.
- [x] **VERIFIED** Apply eligible promotions and business pricing.
- [ ] Shipping and billing address selection.
- [x] **VERIFIED** Delivery option and cost calculation.
- [x] **VERIFIED** Tax and total calculation.
- [x] **VERIFIED** Checkout idempotency.
- [x] **VERIFIED** Create order and reserve/decrement inventory transactionally.
- [x] **VERIFIED** Paystack payment initialization.
- [x] **VERIFIED** Verify payment status server-side.
- [x] **VERIFIED** Validate webhook signatures.
- [x] **VERIFIED** Idempotent webhook processing.
- [x] **VERIFIED** Handle pending, successful, failed and abandoned payments.
- [x] **VERIFIED** Reconciliation for delayed or mismatched payment status.
- [x] **VERIFIED** Refund request and processing lifecycle.
- [x] **VERIFIED** Refund idempotency and audit trail.
- [x] **VERIFIED** Never trust a client-supplied payment-success response.
- [x] **VERIFIED** Test duplicate webhooks, retries, failed payments and concurrent checkout.

## Phase 10: Orders, fulfilment, shipping and after-sales

**Goal:** Manage an order from creation through delivery and post-purchase support.

- [x] **VERIFIED** Order number generation.
- [x] **VERIFIED** Immutable order item price/name/SKU snapshots.
- [x] **VERIFIED** Immutable shipping and billing snapshots.
- [x] **VERIFIED** Order status lifecycle and transition rules.
- [ ] Payment status kept distinct from fulfilment status.
- [ ] Order detail and history APIs.
- [ ] Admin order management.
- [ ] Order cancellation rules.
- [ ] Inventory release/restock on eligible cancellation.
- [x] **VERIFIED** Shipment records and shipment line items.
- [x] **VERIFIED** Split shipments and partial fulfilment.
- [x] **VERIFIED** Carrier and tracking-number records.
- [x] **VERIFIED** Shipping status updates.
- [x] **VERIFIED** Delivery confirmation.
- [ ] Shipment notifications.
- [x] **VERIFIED** Return merchandise authorization (RMA).
- [x] **VERIFIED** Return eligibility and return reasons.
- [ ] Inspection and return outcome.
- [x] **VERIFIED** Exchange and replacement workflow.
- [ ] Refund linkage to returns where applicable.
- [x] **VERIFIED** Warranty claims and repair/service cases.
- [ ] Order and fulfilment audit trail.
- [ ] Tests for valid transitions, partial shipments, cancellation and returns.

## Phase 11: Storefront backend integration and content APIs

**Goal:** Supply all data required by a complete Router-Switch-inspired DigiMart storefront.

- [x] **VERIFIED** Public homepage content API.
- [ ] Featured categories and category navigation.
- [x] **VERIFIED** Featured brands/manufacturers.
- [ ] Featured, new and popular products.
- [ ] Product detail and specification APIs.
- [ ] Related/compatible products.
- [x] **VERIFIED** Promotional banners and campaign content.
- [ ] Public product availability messaging.
- [ ] Public price and currency presentation.
- [ ] Product reviews and ratings.
- [ ] Review eligibility and moderation.
- [x] **VERIFIED** Recently viewed and wishlist APIs.
- [x] **VERIFIED** Public FAQ and policy content.
- [ ] Contact and enquiry submission.
- [x] **VERIFIED** Newsletter subscription with consent and unsubscribe support.
- [x] **VERIFIED** SEO metadata fields and canonical URL data.
- [ ] Cache public catalogue responses safely.
- [ ] Ensure private cost, supplier and internal fields never leak to public APIs.

## Phase 12: Business portal, admin operations and CMS APIs

**Goal:** Complete the backend capabilities needed by corporate buyers and DigiMart staff.

### Business portal APIs
- [x] **VERIFIED** Business dashboard metrics.
- [x] **VERIFIED** Business profile and verification status.
- [x] **VERIFIED** Employee/member management.
- [x] **VERIFIED** Business addresses and branches.
- [ ] Business-specific price lists.
- [x] **VERIFIED** RFQs and quotes.
- [x] **VERIFIED** Purchase approval inbox.
- [ ] Business order history.
- [ ] Business invoices and downloadable documents.
- [ ] Business account activity.
- [ ] Business notification preferences.

### Admin operations APIs
- [ ] Product and catalogue management.
- [ ] Category, brand and manufacturer management.
- [ ] Inventory and warehouse management.
- [ ] Supplier and purchase-order management.
- [ ] Retail and business pricing management.
- [ ] Promotion management.
- [ ] RFQ and quote management.
- [ ] Order, shipment, return and refund management.
- [ ] Customer and business account management.
- [ ] Staff roles and permissions.
- [ ] Audit logs and operational dashboards.

### CMS APIs
- [x] **VERIFIED** Homepage sections and banners.
- [x] **VERIFIED** Static pages.
- [x] **VERIFIED** FAQs and help content.
- [ ] Blog/news or buying-guide content, if required.
- [ ] Draft, review, publish and schedule states.
- [ ] Media library metadata and access controls.
- [ ] Content revision history.
- [ ] Preview and publication permissions.

## Phase 13: Customer support, analytics and automation

**Goal:** Add operational intelligence and customer-service workflows.

- [x] **VERIFIED** Support ticket creation.
- [x] **VERIFIED** Ticket categories, priority and status.
- [x] **VERIFIED** Ticket assignment and internal notes.
- [x] **VERIFIED** Customer/admin conversation history.
- [x] **VERIFIED** Attachments with file validation and access controls.
- [ ] SLA tracking and escalation rules.
- [x] **VERIFIED** Contact/enquiry routing.
- [ ] Transactional email service.
- [x] **VERIFIED** Notification queue and retry policy.
- [x] **VERIFIED** Scheduled jobs and job monitoring.
- [ ] Abandoned-cart events and follow-up eligibility.
- [x] **VERIFIED** Low-stock and reorder alerts.
- [x] **VERIFIED** Order and payment exception alerts.
- [x] **VERIFIED** Sales and product analytics.
- [x] **VERIFIED** Business customer analytics.
- [x] **VERIFIED** Admin reporting endpoints and export permissions.
- [ ] Optional AI-assisted support/search only after reliable source data, permissions and human review are in place.
- [x] **VERIFIED** Audit automation actions and provide failure recovery.

## Phase 14: Security, quality, performance and production deployment

**Goal:** Make the complete backend safe, observable, maintainable and production-ready.

### Security
- [x] **VERIFIED** Centralized authorization policy.
- [ ] Tenant isolation tests for every business-owned resource.
- [ ] Input validation and output shaping on every route.
- [ ] Secure password and token storage.
- [ ] Refresh-token rotation and revocation.
- [ ] Rate limiting and abuse protection.
- [x] **VERIFIED** CORS, security headers and safe cookie configuration where used.
- [ ] CSRF protection where cookie-based authentication requires it.
- [x] **VERIFIED** SQL injection protection through safe parameterized access.
- [x] **VERIFIED** File upload type, size, malware and access controls.
- [x] **VERIFIED** Secrets stored outside source control.
- [ ] Personal-data minimization and retention rules.
- [x] **VERIFIED** Admin audit logging for sensitive operations.
- [x] **VERIFIED** Dependency and vulnerability review.
- [ ] Security testing and remediation.

### Quality and performance
- [x] **VERIFIED** Unit tests for core business logic.
- [x] **VERIFIED** Integration tests for critical administration, account, payment and checkout modules.
- [ ] End-to-end tests for critical user journeys.
- [ ] Authorization and tenant-isolation test matrix.
- [ ] Payment and webhook reliability tests.
- [ ] Database migration tests.
- [ ] Load and stress tests.
- [ ] Query and index optimization.
- [ ] Pagination limits and response-size limits.
- [ ] Caching strategy and invalidation tests.
- [ ] API documentation and versioning policy.
- [x] **VERIFIED** Consistent error response format.
- [x] **VERIFIED** Structured logs and request tracing.
- [ ] Error monitoring and alerting.

### Production and operations
- [x] **VERIFIED** Separate development and test environment configuration.
- [ ] Staging and production environment separation.
- [ ] Production environment validation.
- [x] **VERIFIED** CI pipeline for type-check, tests and build.
- [ ] Automated deployment pipeline.
- [x] **VERIFIED** Database migration deployment procedure.
- [x] **VERIFIED** Backup and restore procedure documentation.
- [x] **VERIFIED** Health and readiness checks.
- [ ] Queue and scheduled-job monitoring.
- [ ] Rollback procedure.
- [ ] Incident response and operational runbooks.
- [ ] Production smoke tests.
- [ ] Final security and release sign-off.

---

# PART B: BACKEND COMPLETION RULES


# PART C: EXPANDED ENTERPRISE BACKEND REQUIREMENTS

This section extends the existing 14-phase roadmap. It does not replace the original phase checklists or change the recorded implementation status. Requirements below should be assigned to the phase shown and implemented only when that phase is reached, unless a security or data-integrity dependency must be established earlier.

The goal is to give DigiMart the backend capabilities expected of a serious IT hardware distributor and enterprise procurement platform, using Router-Switch as a functional reference. The reference is for capability discovery and workflow inspiration. DigiMart must use original branding, content, code, database design and properly licensed assets.

## B1. Product and service scope

DigiMart is intended to serve three connected experiences:

1. **Individual shopping (B2C):** customers discover products, compare specifications, check availability, purchase, pay, track delivery and request support.
2. **Corporate purchasing (B2B):** organizations manage teams, request quotations, purchase in volume, submit purchase orders where enabled, manage approvals, obtain invoices and track procurement.
3. **Administration and operations:** authorized staff manage products, manufacturers, stock, pricing, customers, companies, suppliers, orders, payments, fulfilment, content, support and reporting.

The backend must support shared catalogue and inventory data while applying different prices, permissions, purchasing workflows and account features where required.

## B2. Expanded scope mapped to the existing phases

### Phase 1: Foundation and administration additions

- [ ] Establish a consistent module boundary and service layer so routes do not contain all business logic.
- [ ] Add structured application logging with severity, request ID, actor ID where available, module and safe error context.
- [ ] Add audit-event conventions for sensitive changes, including before/after values where safe and useful.
- [ ] Add configuration validation for storage, email, queue, payment, shipping and external API providers. Missing optional integrations must not prevent local development unless explicitly required.
- [ ] Define a standard API error catalogue and stable machine-readable error codes.
- [ ] Define idempotency conventions for payment, refund, order creation, webhook and other retryable operations.
- [ ] Define a transactional-outbox or equivalent reliable event-publishing approach for database changes that must trigger background work.
- [ ] Keep all secrets outside source control and redact credentials, tokens, payment data and personal data from logs.

### Phase 2: Account-system additions

- [ ] Add customer communication preferences and consent records, including email and SMS preferences where applicable.
- [ ] Support account data export requests and account closure/deactivation workflows, subject to legal retention requirements.
- [ ] Add business tax identity fields and organization billing contacts where relevant to the operating market.
- [ ] Add account-level notification preferences and verified contact channels.
- [ ] Record acceptance of terms, privacy notices and relevant business purchasing policies with version and timestamp.
- [ ] Keep business membership roles separate from the global `User.role`. Enforce company-level tenant isolation on every business-owned resource.

### Phase 3: Category, brand and manufacturer additions

- [ ] Support manufacturer and brand profiles with logos and approved media.
- [ ] Support manufacturer part numbers (MPN), brand SKUs, DigiMart SKUs, GTIN/UPC/EAN where available and alternate identifiers.
- [ ] Support manufacturer product families, series and model relationships.
- [ ] Support product compatibility relationships, including compatible accessories, replacement parts and supported device families.
- [ ] Support category-specific attribute definitions and controlled values.
- [ ] Support category trees, parent/child categories, merchandising order and category landing metadata.
- [ ] Support manufacturer authorization/verification metadata where DigiMart has evidence for it. Do not imply authorized-dealer status without verification.
- [ ] Provide import validation and duplicate detection for brands, manufacturers, identifiers and category attributes.

### Phase 4: Advanced catalogue additions

- [ ] Store structured technical specifications rather than relying only on long description text.
- [ ] Support specification groups such as processor, memory, storage, ports, networking, power, dimensions, compatibility and warranty.
- [ ] Support product variants and configurable options where the physical product requires them.
- [ ] Support product bundles, kits and related-product relationships.
- [ ] Support accessories, compatible products, replacement models and alternatives.
- [ ] Support product lifecycle states: draft, pending review, active, discontinued, end-of-life and archived.
- [ ] Store manufacturer warranty information, DigiMart warranty terms and warranty eligibility rules separately.
- [ ] Support downloadable product documents such as datasheets, manuals, certificates and installation guides, with access controls where necessary.
- [ ] Support product badges and merchandising flags only when backed by real data, such as new, featured, clearance or limited availability.
- [ ] Keep product content versionable so significant changes can be audited and rolled back.
- [ ] Support product-level lead-time and availability messages without exposing supplier-sensitive information.

### Phase 5: Inventory, suppliers and sourcing additions

- [ ] Support multiple warehouses, stores or fulfilment locations.
- [ ] Track on-hand, reserved, available-to-promise, damaged, quarantined and in-transit quantities separately.
- [ ] Use stock reservations with expiry and release rules to prevent overselling.
- [ ] Support warehouse transfers, receiving, put-away, picking, packing, cycle counts and stock adjustments.
- [ ] Maintain a complete stock ledger. Corrections should create compensating movements rather than silently rewriting historical movements.
- [ ] Support supplier profiles, contacts, onboarding status, payment terms and operational notes.
- [ ] Support supplier product mappings, supplier SKUs, cost, minimum order quantity, lead time and last-verified availability.
- [ ] Support purchase requisitions and purchase orders for replenishment.
- [ ] Track supplier order acknowledgements, partial deliveries, backorders and supplier returns.
- [ ] Support drop-shipping or direct fulfilment only through an explicit fulfilment model and reliable supplier status updates.
- [ ] Keep supplier cost and commercial terms restricted to authorized staff.
- [ ] Add stock reconciliation reports and inventory valuation inputs. 

### Phase 6: Pricing, tax and promotions additions

- [ ] Maintain the agreed base-currency policy: prices may be entered in NGN or USD; USD-denominated source prices are recalculated into NGN when the USD/NGN rate changes; customers see NGN prices; each order preserves the NGN unit price and exchange-rate context used at purchase.
- [ ] Store exchange-rate provider, source, fetched timestamp, effective timestamp and rate history.
- [ ] Add a manual rate override with permission checks, reason and audit log.
- [ ] Define rounding rules and ensure the same calculation service is used in product display, cart, quotation and order totals.
- [ ] Support customer-specific and business-specific price lists where approved.
- [ ] Support volume/quantity tiers, contract pricing, negotiated prices and minimum advertised price rules where applicable.
- [ ] Support promotion eligibility, coupon limits, usage limits, start/end times, stacking rules and exclusions.
- [ ] Add tax configuration by jurisdiction and product/customer classification. Do not hard-code a single tax percentage throughout the application.
- [ ] Support VAT/tax registration details, tax-exempt business status and exemption evidence where legally applicable.
- [ ] Calculate and snapshot tax at quotation/order time, with line-level and order-level breakdowns.
- [ ] Keep product price, discount, tax, shipping, fees and final payable amount as separate auditable components.
- [ ] Define rules for price changes after quotation acceptance and for contract-price validity periods.

### Phase 7: Search and discovery additions

- [ ] Search by product name, description, SKU, manufacturer part number, brand, category and supported identifiers.
- [ ] Support faceted filtering from category-specific specifications.
- [ ] Support sorting by relevance, price, availability, popularity and newest, where each sort has a defined meaning.
- [ ] Support typo tolerance, synonyms and normalized manufacturer/model names.
- [ ] Support compatible-product and accessory discovery.
- [ ] Support search suggestions and popular searches without exposing private customer or business data.
- [ ] Track search analytics and zero-result queries with privacy-conscious retention.
- [ ] Keep search indexing asynchronous and recoverable from the primary database.
- [ ] Ensure unpublished, restricted or inactive products do not leak into public results.

### Phase 8: B2B quotation and procurement additions

- [ ] Support requests for quotation (RFQ) with multiple product lines, quantities, target dates, delivery destination and supporting documents.
- [ ] Support project-based procurement with project name, site/location, milestones and assigned account contacts.
- [ ] Support quote revisions, validity periods, expiry, partial acceptance and rejection reasons.
- [ ] Support quantity breaks, negotiated pricing, freight, tax, lead time and estimated delivery in quote lines/totals.
- [ ] Support quote-to-order conversion while preserving the accepted quote snapshot.
- [ ] Support purchase-order number capture and purchase-order document attachment.
- [ ] Support configurable business approval chains, spending limits and authorized purchasers.
- [ ] Support procurement status tracking, comments and activity history.
- [ ] Support quote ownership and assignment to sales/procurement staff.
- [ ] Support quote response SLAs and escalation rules.
- [ ] Prevent unauthorized business members from viewing or approving another company's quotations.
- [ ] Define how out-of-stock, discontinued and substitute products are handled in a quote.

### Phase 9: Cart, checkout, payment and transaction-protection additions

- [ ] Validate price, stock, account eligibility, shipping destination and promotion rules again at checkout.
- [ ] Reserve inventory safely during checkout and release expired/failed reservations.
- [ ] Prevent duplicate order creation through idempotency and database constraints.
- [ ] Support guest checkout only if enabled by product policy; link guest orders to an account safely after verified ownership.
- [ ] Support business checkout details such as company billing identity, PO number, cost centre and authorized purchaser.
- [ ] Support payment-provider abstraction so Paystack is not embedded into every business rule.
- [ ] Verify webhook signatures, event identity, amount, currency, reference and order relationship before changing payment state.
- [ ] Make webhook processing idempotent and safe under retries and out-of-order delivery.
- [ ] Reconcile provider transactions against local payments and orders.
- [ ] Add transaction risk signals such as repeated failed attempts, unusual order velocity, mismatched payment data and repeated refund requests.
- [ ] Route suspicious activity to a review workflow rather than automatically accusing or permanently blocking a customer based on one signal.
- [ ] Enforce refund permissions, refund limits, reason capture, idempotency and immutable financial audit history.
- [ ] Never store card security codes or raw card credentials.
- [ ] Define payment timeout, pending-payment expiry, late-success and payment-reversal handling.

### Phase 10: Orders, shipping, returns and after-sales additions

- [ ] Support multiple fulfilment locations and split shipments when an order is sourced from more than one location.
- [ ] Integrate shipping providers through an adapter interface rather than tying order logic to one carrier.
- [ ] Support shipping-rate quotes, service levels, delivery zones, booking, labels and tracking numbers where providers expose them.
- [ ] Process signed shipping webhooks and normalize provider events into DigiMart shipment statuses.
- [ ] Support partial shipment, delivery exceptions, failed delivery, cancellation and rescheduling.
- [ ] Support shipping cost estimates and actual-cost reconciliation.
- [ ] Support return merchandise authorization (RMA), return reasons, evidence, inspection outcomes and restocking decisions.
- [ ] Support exchange, replacement, repair and refund outcomes as distinct after-sales resolutions.
- [ ] Support warranty claims with product/order eligibility, serial number where applicable, proof of purchase and claim history.
- [ ] Support serial-number, lot or asset tracking for products where traceability is required.
- [ ] Preserve order, shipment, invoice and warranty snapshots so later catalogue or pricing changes do not rewrite history.
- [ ] Add delivery proof and dispute evidence handling with restricted access and retention rules.

### Phase 11: Storefront, content and media additions

- [ ] Provide public APIs for navigation, category landing pages, brand/manufacturer pages, featured collections and campaign content.
- [ ] Support CMS content drafts, review, publish scheduling, expiry and revision history.
- [ ] Support banners, promotional placements and curated product collections with start/end dates.
- [ ] Build a media service for product images, brand logos, datasheets, manuals, invoices and business documents.
- [ ] Use object storage in production, with a provider-independent storage adapter.
- [ ] Store media metadata, ownership, MIME type, file size, checksum, dimensions, visibility and processing status.
- [ ] Validate file type and size, generate safe file names, scan uploads for malware where supported and prevent executable content from being served.
- [ ] Generate optimized image variants and thumbnails; preserve an approved original where required.
- [ ] Use private, short-lived download links for confidential business documents and invoices.
- [ ] Enforce authorization at download time, not only at upload time.
- [ ] Support replacement, archival and deletion policies without breaking historical order records.
- [ ] Add canonical URL, metadata and structured content fields through the content API where SEO requirements need them.

### Phase 12: Business portal, admin operations and CMS additions

- [ ] Provide a business account API for company profile, members, branches, billing contacts, approval policies and purchasing permissions.
- [ ] Provide business dashboards for quotes, orders, invoices, spend and procurement activity, scoped to the active company.
- [ ] Provide operational APIs for order review, fulfilment, shipment exceptions, returns, refunds and customer support.
- [ ] Provide controlled bulk import/export for products, inventory, customers and purchase orders.
- [ ] Validate every imported row, return actionable error reports and avoid partially applying invalid batches.
- [ ] Support admin role/permission management with least privilege and separation of duties for financial actions.
- [ ] Require stronger authentication or re-authentication for high-risk actions where appropriate.
- [ ] Provide admin approval queues for business verification, price overrides, refunds, suspicious transactions and content publication.
- [ ] Support scheduled reports and export permissions.
- [ ] Log administrative data exports and sensitive record access.
- [ ] Avoid exposing secrets, supplier costs, internal notes or private business documents to unauthorized roles.

### Phase 13: Support, analytics, jobs and automation additions

- [ ] Support customer support tickets linked to customers, businesses, orders, products, shipments, returns and warranty claims.
- [ ] Support ticket categories, priority, assignment, status, internal notes and customer-visible replies.
- [ ] Support attachments with the same media security controls.
- [ ] Support product questions and pre-sales enquiries with spam protection and routing.
- [ ] Support email and SMS provider adapters, delivery status, bounce/failure handling and retry policies.
- [ ] Support in-app notifications with read/unread state and user preferences.
- [ ] Add a background-job/queue system for email, SMS, image processing, search indexing, exchange-rate updates, stock alerts, invoices, reports, webhook retries and scheduled tasks.
- [ ] Use bounded retries, exponential backoff, dead-letter handling and operational visibility for failed jobs.
- [ ] Make every job safe to retry and prevent duplicate side effects.
- [ ] Support scheduled currency-rate refreshes, initially daily, with monitoring and safe fallback when the provider is unavailable.
- [ ] Support low-stock, out-of-stock, reservation-expiry, quote-expiry and pending-payment alerts.
- [ ] Add analytics for sales, product performance, inventory, customer activity, business procurement, quote conversion, supplier performance and fulfilment.
- [ ] Define metric formulas and time zones so dashboards and exports agree.
- [ ] Apply access controls and aggregation rules to analytics containing personal or commercially sensitive data.
- [ ] Treat AI recommendations or automated decisions as optional, explainable enhancements. Do not make critical financial or account decisions solely through an unreviewed model.

### Phase 14: Security, compliance, API quality and operations additions

- [ ] Publish OpenAPI documentation for all supported REST endpoints.
- [ ] Document authentication, authorization, pagination, filtering, sorting, error codes, idempotency and rate limits.
- [ ] Version public APIs deliberately and define deprecation policy.
- [ ] Document payment, shipping and other inbound/outbound webhook contracts and signature verification.
- [ ] Add rate limiting by IP, account and sensitive operation, with safe handling for shared networks.
- [ ] Add input validation, output shaping, secure headers, CORS policy and protection against common web/API attacks.
- [ ] Add dependency and secret scanning to the development/release process.
- [ ] Define data classification for public, internal, confidential and personal information.
- [ ] Define retention and deletion schedules for accounts, logs, documents, tickets, payment metadata and uploaded files.
- [ ] Support privacy requests, data export and lawful deletion/anonymization while retaining records that must legally or operationally be preserved.
- [ ] Encrypt traffic in transit and sensitive stored data where appropriate; manage keys outside the application repository.
- [ ] Configure automated database backups and backup retention.
- [ ] Verify backups by performing scheduled restore tests. A successful backup job alone is not proof of recoverability.
- [ ] Define recovery point objective (RPO), recovery time objective (RTO), incident response and disaster-recovery procedures.
- [ ] Add application metrics, uptime/readiness checks, error monitoring and alerting.
- [ ] Monitor database health, slow queries, queue depth, failed jobs, webhook failures, payment reconciliation and storage usage.
- [ ] Add load tests for catalogue search, checkout, inventory reservation and high-volume administrative operations.
- [ ] Add migration review and rollback/forward-recovery procedures.
- [ ] Establish production release gates, environment separation and a documented deployment/rollback procedure.

## B3. New cross-cutting backend modules

The following modules should be introduced when their owning phase begins. They are logical boundaries, not a requirement to create every folder immediately.

| Module | Main responsibility | Primary phase |
|---|---|---|
| `accounts` | Individual account profile, preferences and security | 2 |
| `businesses` | Organizations, memberships, branches and approvals | 2 |
| `catalogue` | Categories, brands, manufacturers, products and specifications | 3–4 |
| `media` | Uploads, storage adapters, image processing and secure downloads | 4/11 |
| `inventory` | Stock ledger, reservations, warehouses and transfers | 5 |
| `suppliers` | Supplier records, sourcing and purchase orders | 5 |
| `pricing` | Price lists, currency conversion, discounts and promotions | 6 |
| `tax` | Tax rules, tax calculation and tax snapshots | 6/9 |
| `search` | Indexing, search, filters and suggestions | 7 |
| `quotations` | RFQs, quote revisions, approvals and quote conversion | 8 |
| `cart` | Cart, checkout validation and reservation coordination | 9 |
| `payments` | Provider adapters, webhooks, reconciliation and refunds | 9 |
| `orders` | Order lifecycle and immutable order snapshots | 9–10 |
| `shipping` | Carrier adapters, rates, labels, tracking and webhooks | 10 |
| `returns` | RMA, exchanges, repairs, warranty and after-sales | 10 |
| `content` | CMS, navigation, landing pages and merchandising | 11–12 |
| `administration` | Admin operations, permissions, approvals and audit | 1/12 |
| `notifications` | In-app, email and SMS delivery | 2/13 |
| `jobs` | Queues, scheduled work, retries and dead-letter handling | 13 |
| `support` | Tickets, product enquiries and customer assistance | 13 |
| `analytics` | Reporting, metrics and exports | 13 |
| `invoicing` | Invoice numbering, PDFs, credit notes and tax documents | 6/9/10 |
| `compliance` | Retention, privacy requests and audit policies | 14 |

## B4. Additional data-model requirements

These are conceptual model requirements. Before adding any model, inspect the existing Prisma 8 contract and database migrations. Reuse or extend existing models where possible. Do not create duplicate models or replace the project's contract-based Prisma 8 workflow with a traditional `schema.prisma` setup.

Potential models/entities to introduce progressively:

- **Warehouse / StockLocation:** fulfilment location and operational status.
- **StockReservation / ReservationItem:** quantity reserved for a cart, checkout or order, with expiry and release status.
- **StockTransfer / StockTransferItem:** movement between locations with dispatch and receipt states.
- **Supplier / SupplierContact:** supplier identity, contacts, terms and onboarding.
- **SupplierProduct:** supplier SKU, product mapping, cost, MOQ and lead time.
- **PurchaseOrder / PurchaseOrderItem / GoodsReceipt:** replenishment and receiving workflow.
- **Manufacturer / Brand / ProductIdentifier:** manufacturer profiles and alternate product identifiers.
- **ProductAttribute / AttributeValue / ProductSpecification:** typed and category-aware specifications.
- **ProductMedia / ProductDocument:** ordered media and downloadable product resources.
- **ProductRelationship:** compatible products, accessories, alternatives and bundles.
- **PriceList / PriceListItem:** approved customer or business-specific pricing.
- **ExchangeRate:** rate history, source and effective timestamps.
- **Promotion / Coupon / PromotionRedemption:** controlled discounts and usage tracking.
- **TaxRule / TaxRegistration / TaxExemption:** tax configuration and business evidence.
- **Invoice / InvoiceLine / CreditNote:** financial document snapshots and numbering.
- **RFQ / RFQItem / Quote / QuoteRevision / QuoteApproval:** procurement lifecycle and approvals.
- **PurchaseOrderReference:** customer-provided corporate PO details and document.
- **Shipment / ShipmentItem / ShipmentEvent / Carrier:** fulfilment and tracking.
- **ReturnRequest / ReturnItem / WarrantyClaim:** returns and after-sales.
- **SupportTicket / TicketMessage / TicketAttachment:** customer support history.
- **NotificationPreference / NotificationDelivery:** preferences and provider delivery state.
- **BackgroundJob / OutboxEvent:** durable event/job tracking if not delegated to an external queue.
- **RiskReview:** reviewable risk signals and staff decisions, with restricted access.
- **ConsentRecord / PrivacyRequest / DataExportRequest:** privacy and communication governance.
- **WebhookEvent:** inbound event identity, processing state and retry information.
- **AuditEvent:** broader immutable audit trail if existing `AdminActivityLog` does not cover all required actors and events.

Model design rules:
- Use database constraints for uniqueness and valid relationships.
- Use decimal-safe arithmetic for money. Never use binary floating-point arithmetic for financial totals.
- Store timestamps consistently in UTC and render them in the user's selected/local context.
- Snapshot commercial facts on accepted quotes, orders, invoices, refunds and shipment records.
- Use explicit statuses and transition rules rather than arbitrary strings where the contract supports enums.
- Add indexes based on real query patterns and verify them with query plans.
- Apply tenant ownership to every business-owned row and enforce it in service/query boundaries.
- Do not expose supplier cost, internal risk notes or private documents through public API responses.

## B5. Financial documents and tax rules

DigiMart must treat financial documents as first-class records, not merely generated files.

- [ ] Define invoice numbering by legal entity, financial year or configured sequence.
- [ ] Generate invoices from immutable order/quote snapshots.
- [ ] Store invoice issue date, due date, currency, customer billing identity, line totals, discounts, tax breakdown, shipping/fees and total.
- [ ] Support pro-forma invoices where the business workflow requires them.
- [ ] Support credit notes linked to the original invoice and refund/adjustment.
- [ ] Support payment status and outstanding balance for approved invoice/credit terms.
- [ ] Prevent unauthorized edits to issued invoices. Corrections should use credit notes or controlled adjustment documents.
- [ ] Store generated PDFs in private media storage and retain the structured source record.
- [ ] Support tax reports and exportable transaction summaries.
- [ ] Make tax rules configurable and obtain qualified local tax/legal review before production use. The software must not assume that one tax treatment applies to every customer, product or jurisdiction.

## B6. Background processing and reliability

Background work is required for operations that are slow, scheduled, retryable or triggered by external systems.

Required job categories:
- Email and SMS delivery.
- Image resizing, optimization and malware scanning.
- Search index updates.
- Exchange-rate retrieval and NGN recalculation for USD-priced products.
- Low-stock and reservation-expiry checks.
- Payment webhook processing and reconciliation.
- Shipping webhook processing.
- Invoice and report generation.
- Quote, payment and reservation expiry.
- Scheduled analytics and data exports.
- Data retention and cleanup tasks.

Reliability rules:
- [ ] Each job has a stable identity and a defined payload contract.
- [ ] Jobs are idempotent or use deduplication keys.
- [ ] Retries are bounded and use backoff.
- [ ] Permanent failures move to a reviewable dead-letter state.
- [ ] Operators can inspect, retry or safely cancel eligible jobs.
- [ ] Queue depth, job latency and failure rates are observable.
- [ ] Critical database changes and their corresponding events cannot silently diverge. Use a transactional outbox or an equivalent reliable pattern.

## B7. External integration strategy

Use provider adapters so a vendor can be replaced without rewriting core domain logic.

| Integration | Required capability | Design rule |
|---|---|---|
| Paystack | Payment initialization, verification, webhooks, refunds and reconciliation | Provider adapter; verify signatures and amounts |
| Exchange-rate provider | USD/NGN rate retrieval | Persist source/rate history; safe fallback and manual override |
| Email provider | Transactional and account emails | Queue delivery; retries and delivery status |
| SMS provider | OTP and critical alerts where enabled | Rate limits, consent and provider adapter |
| Object storage | Product media and private documents | Private-by-default for sensitive files |
| Shipping carriers | Rates, booking, labels and tracking | Carrier adapter and normalized shipment events |
| Search engine | Catalogue indexing and faceted search | Rebuildable index; database remains source of truth |
| Tax service, if needed | Tax calculation or validation | Configurable adapter; retain calculation snapshot |
| Monitoring | Errors, metrics and alerts | Redact secrets and personal data |

For every integration:
- [ ] Document credentials and environment variables.
- [ ] Document sandbox/test mode and production mode.
- [ ] Define timeout, retry and circuit-breaker behavior.
- [ ] Verify webhook signatures and replay protection.
- [ ] Record external request IDs without logging secrets.
- [ ] Provide a mock/fake adapter for automated tests.
- [ ] Define a manual recovery/reconciliation procedure.

## B8. API documentation and contract standards

- [ ] Generate and maintain OpenAPI documentation from the actual API contracts.
- [ ] Document request and response examples for every public endpoint.
- [ ] Document required roles, business permissions and ownership constraints.
- [ ] Document pagination, filters, sorting and maximum page sizes.
- [ ] Document standard success and error envelopes.
- [ ] Define API versioning and backward-compatibility rules.
- [ ] Document idempotency headers and behavior.
- [ ] Document rate limits and retry guidance.
- [ ] Document webhook event schemas and verification.
- [ ] Keep examples synchronized with automated contract tests.

## B9. Data protection, backup and disaster recovery

- [ ] Classify data as public, internal, confidential or personal.
- [ ] Minimize personal data collection and restrict access by role and purpose.
- [ ] Define retention periods for accounts, logs, uploaded documents, tickets and financial records.
- [ ] Implement export, correction, closure and deletion/anonymization workflows where legally permitted.
- [ ] Preserve financial, tax, fraud and order records where retention obligations apply.
- [ ] Encrypt traffic and protect sensitive data at rest.
- [ ] Store secrets in environment/secret-management systems, not source code or database seed files.
- [ ] Back up PostgreSQL automatically and monitor backup success.
- [ ] Test restore from backup on a schedule and document the result.
- [ ] Define RPO/RTO targets and recovery procedures.
- [ ] Document incident response, breach assessment and access revocation.
- [ ] Audit privileged access, bulk exports and sensitive document downloads.

## B10. Operational reporting and management controls

The admin backend should eventually provide controlled reporting for:
- Sales by date, product, category, brand, customer type and channel.
- Gross sales, discounts, tax, shipping, refunds and net revenue as distinct measures.
- Orders by status, payment status, fulfilment status and delivery exception.
- Inventory on hand, available, reserved, low stock, aged stock and stock valuation inputs.
- Supplier delivery performance, lead times and purchase-order status.
- Quote volume, quote response time, conversion rate and lost-quote reasons.
- Business customer spend and purchasing activity, scoped by company permissions.
- Returns, warranty claims, support tickets and resolution times.
- Payment reconciliation differences and refund activity.
- Background-job failures, webhook failures and integration health.

Every report must define its calculation, date basis, timezone, currency, access scope and export limits. Financial reports must reconcile to the underlying orders, payments, refunds and invoices.

## B11. Phase ownership and overlap rules

To prevent duplicated implementation, use these ownership boundaries:

- **Phase 1:** administrative foundation and existing core admin APIs. Do not build every future operational screen here.
- **Phase 2:** identity, customer accounts, organizations, business membership and account permissions.
- **Phase 3:** category hierarchy, brands, manufacturers and product identifiers.
- **Phase 4:** product detail, specifications, variants, relationships, product documents and catalogue media requirements.
- **Phase 5:** warehouses, stock ledger, reservations, suppliers, purchase orders and sourcing.
- **Phase 6:** price lists, exchange rates, discounts, promotions and tax configuration.
- **Phase 7:** public catalogue search, facets, suggestions and indexing.
- **Phase 8:** RFQs, quote negotiation, procurement approvals and quote conversion.
- **Phase 9:** cart, checkout, order placement, payment lifecycle, tax snapshots, invoices initiated from orders, reconciliation and refunds.
- **Phase 10:** fulfilment, carrier integrations, tracking, returns, warranty and after-sales.
- **Phase 11:** public storefront content APIs, CMS delivery, media delivery and SEO data.
- **Phase 12:** business portal APIs, mature admin operations, approvals, CMS management and bulk operations.
- **Phase 13:** support tickets, notifications delivery, background jobs, analytics and automation.
- **Phase 14:** final security hardening, API documentation, performance, backup/restore, compliance review and production operations.

A capability may have an early foundation and a later completion phase. For example, payment records already exist in Phase 1, but full provider reconciliation and checkout behavior belong to Phase 9. Similarly, basic admin order listing can exist in Phase 1, while fulfilment and shipping operations belong to Phases 10 and 12.

## B12. Updated end-to-end acceptance scenarios

The backend is not complete merely because each endpoint returns a successful response. The following cross-module journeys must pass in automated integration tests before production readiness.

### Individual customer journey
- [ ] Register, verify contact details and sign in.
- [ ] Manage profile, addresses and communication preferences.
- [ ] Search and filter the catalogue.
- [ ] View product specifications, availability, warranty and related products.
- [ ] Add products to cart and receive accurate NGN pricing.
- [ ] Complete checkout and pay through the configured provider.
- [ ] Receive order confirmation, invoice and shipment updates.
- [ ] Track delivery and submit a return or warranty request.
- [ ] View order and support history.

### Corporate procurement journey
- [ ] Register a company and submit verification information.
- [ ] Admin reviews and approves or rejects the company.
- [ ] Owner invites members and assigns company-level permissions.
- [ ] Authorized member requests a multi-line quotation.
- [ ] Sales/admin issues a quote with validity, tax, freight and lead-time details.
- [ ] Company approver accepts the quote.
- [ ] Authorized purchaser converts the quote to an order and supplies a PO reference.
- [ ] Company members with permission view orders, invoices and shipment status.
- [ ] Users from another company cannot access any of these records.

### Inventory and supplier journey
- [ ] Receive supplier goods into a warehouse.
- [ ] Stock ledger records the receipt.
- [ ] Product availability updates correctly.
- [ ] Checkout reserves stock without overselling.
- [ ] Payment failure or reservation expiry releases stock.
- [ ] Paid order allocates stock for fulfilment.
- [ ] Shipment reduces/commits stock according to the configured inventory policy.
- [ ] Return inspection determines whether stock is restocked, quarantined or written off.

### Financial integrity journey
- [ ] USD source price converts to NGN using a recorded rate.
- [ ] Customer sees NGN only.
- [ ] Order retains the exact NGN unit price, discount, tax, shipping and total used at purchase.
- [ ] Payment webhook is verified and processed once, even when retried.
- [ ] Reconciliation identifies missing, duplicated or mismatched provider transactions.
- [ ] Refund is authorized, idempotent and linked to the original payment/order.
- [ ] Invoice and credit note totals reconcile to order and refund records.

### Administration and recovery journey
- [ ] Admin permissions prevent unauthorized access to sensitive operations.
- [ ] Sensitive changes create audit records.
- [ ] Failed jobs and webhooks can be inspected and safely retried.
- [ ] Database backup can be restored in a test environment.
- [ ] API documentation matches the implemented API and contract tests.
- [ ] Monitoring detects critical failures without exposing secrets or personal data.

## B13. Delivery gates

A phase can be marked complete only when all applicable gates pass:

1. **Implementation:** endpoints, services, data models, constraints and business rules are implemented.
2. **Validation:** request validation, authorization, tenant isolation and error handling are present.
3. **Automated tests:** unit and integration tests cover success, failure, edge cases and security boundaries.
4. **Manual verification:** critical workflows are checked in Postman/Thunder Client or equivalent.
5. **Data integrity:** transactions, idempotency, snapshots and audit records behave correctly.
6. **Documentation:** endpoints, environment variables, migrations and operational behavior are documented.
7. **Regression:** existing phases continue to pass their tests.

Do not mark an entire phase complete based only on TypeScript compilation, a successful server start or isolated Postman responses.

---

## 2. Definition of done for every feature

A backend feature is complete only when all applicable items below are satisfied:

- [ ] Database contract/model and migration are correct.
- [ ] Business rules are implemented in the appropriate service layer.
- [ ] Request validation is implemented.
- [ ] Authentication and authorization are enforced.
- [ ] Ownership and business-tenant boundaries are enforced.
- [ ] API route and response format are implemented.
- [ ] Error cases are handled consistently.
- [ ] Sensitive actions are audited.
- [ ] Unit tests pass.
- [ ] Integration tests pass.
- [ ] Postman/API documentation is updated.
- [ ] No TypeScript errors or build errors remain.
- [ ] No known regression is introduced in existing features.

## 3. Required backend architecture

Keep the codebase modular. A suggested structure is:

```text
backend/
├── src/
│   ├── config/
│   ├── middleware/
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── businesses/
│   │   ├── catalog/
│   │   ├── categories/
│   │   ├── brands/
│   │   ├── inventory/
│   │   ├── suppliers/
│   │   ├── pricing/
│   │   ├── search/
│   │   ├── quotations/
│   │   ├── cart/
│   │   ├── checkout/
│   │   ├── payments/
│   │   ├── orders/
│   │   ├── shipping/
│   │   ├── returns/
│   │   ├── notifications/
│   │   ├── support/
│   │   ├── cms/
│   │   └── analytics/
│   ├── prisma/
│   ├── jobs/
│   ├── queues/
│   ├── services/
│   ├── utils/
│   ├── app.ts
│   └── server.ts
├── migrations/
├── test/
├── postman/
├── docs/
└── package.json
```

This is a target organization, not an instruction to move working code immediately. Refactor incrementally and preserve existing routes until their replacements are tested.

## 4. API standards

- Use a consistent `/api` prefix and resource-oriented routes.
- Use correct HTTP methods and status codes.
- Validate query parameters, route parameters and request bodies.
- Use pagination for potentially large collections.
- Return only fields the caller is authorized to see.
- Keep internal supplier costs, secrets and private business documents out of public responses.
- Use idempotency for payment, checkout, refund and other retry-sensitive operations.
- Document authentication requirements and example requests.
- Do not expose raw database errors to clients.

Suggested response envelope:

```json
{
  "success": true,
  "message": "Resource fetched successfully",
  "data": {}
}
```

Error responses should use the same predictable structure and an appropriate HTTP status code.

## 5. Data and business-rule standards

- Use database constraints as well as application validation.
- Use transactions for multi-record financial, order and inventory operations.
- Store immutable purchase-time snapshots for order prices and addresses.
- Keep payment status separate from order and shipment status.
- Use decimal-safe monetary handling. Never use floating-point arithmetic for financial totals.
- Store timestamps consistently and present them in the user's locale.
- Keep an audit trail for administrator and sensitive business actions.
- Do not delete records that are required for financial, legal or historical integrity.
- Enforce business tenant ownership at the service/query boundary, not only in the frontend.

## 6. How to update this tracker

1. Work on one phase and one small implementation task at a time.
2. Inspect existing code and database contracts before adding models or endpoints.
3. Do not duplicate an existing feature.
4. Implement the database changes, service logic, routes and tests together.
5. Verify with automated tests first, then use Postman for manual API checks.
6. Change `[ ]` to `[x]` only when the definition of done is satisfied.
7. Use `[~]` for partially implemented or manually verified work.
8. Record blockers and failing test names in the relevant phase.
9. Do not mark a whole phase complete while required tests are failing.
10. Keep this document updated as implementation progresses.

---

# PART C: PHASE 2 IMPLEMENTATION SPECIFICATION

The original detailed Phase 2 specification is retained below. It is the working implementation brief for the next backend phase after Phase 1 verification is complete.

---

### Phase 2 overview

Phase 2 transforms DigiMart's existing customer-account foundation into
a complete individual and corporate account platform. It must support
ordinary shoppers, registered companies, procurement teams, corporate
administrators and employees.

The objective is to establish secure, reusable account infrastructure
for later features such as negotiated business pricing, quotations,
procurement workflows, purchase approvals, invoices and enterprise
purchasing.

DigiMart should support both:

-   **B2C (Business-to-Consumer):** individuals purchasing products for
    personal use.
-   **B2B (Business-to-Business):** companies and institutions
    purchasing products for business use.

Use Router-Switch as a functional and structural reference, while
retaining DigiMart's own branding, implementation, content and licensed
assets.

### Phase 2 objectives

1.  Individual customer registration and account management.
2.  Secure authentication and account recovery.
3.  Customer profile management.
4.  Multiple shipping and billing addresses.
5.  Business and corporate account registration.
6.  Company profile management.
7.  Business verification and approval.
8.  Multiple employees under one business account.
9.  Employee invitations and onboarding.
10. Business roles and permission management.
11. Business account security.
12. Customer and business activity history.
13. Account notifications and communication preferences.
14. Customer and business administration in the admin system.
15. Complete customer and business account APIs.

------------------------------------------------------------------------

## 2. Individual customer account system

### 2.1 Customer registration

Implement registration with:

-   First name
-   Last name
-   Email address
-   Phone number
-   Password
-   Frontend confirm-password validation
-   Email verification
-   Optional phone verification, where enabled
-   Terms and conditions acceptance
-   Privacy policy acceptance
-   Duplicate email detection
-   Phone-number validation and duplicate checks where required
-   Password-strength validation
-   Secure password hashing using bcrypt
-   Automatic assignment of the `CUSTOMER` role
-   Automatic creation of a shopping cart
-   Registration timestamp

Requirements:

-   Customers must not be able to register themselves as administrators.
-   Customers must not be able to assign themselves business-owner
    privileges.
-   Normalize email addresses before duplicate checks.
-   Define restrictions for unverified accounts.
-   Protect registration against abuse and automated attacks.
-   Validate and sanitize all input on the server.

### 2.2 Customer login and authentication

Implement:

-   Email and password login.
-   JWT access authentication.
-   Secure refresh-token handling.
-   Account-active status validation.
-   Email-verification checks where required.
-   Login failure handling.
-   Rate limiting.
-   Account lockout or progressive throttling after repeated failures.
-   Logout.
-   Logout from all devices.
-   Token expiration.
-   Session invalidation.

**Security requirement:** Continue checking the user's current role and
active status from the database rather than trusting stale JWT claims.

### 2.3 Customer profile management

Customers should be able to:

-   View their profile.
-   Update first name.
-   Update last name.
-   Update phone number.
-   Change email address with re-verification.
-   Change password.
-   Upload a profile picture.
-   View account creation date.
-   View account verification status.
-   View account status.
-   Request account deletion, subject to legal and financial
    record-retention requirements.

### 2.4 Customer dashboard

Create a customer dashboard containing:

-   Total orders.
-   Pending orders.
-   Processing orders.
-   Completed orders.
-   Cancelled orders.
-   Total spending.
-   Recent orders.
-   Saved addresses.
-   Account information.
-   Recent account activity.
-   Notifications.

Prepare integration points for future quotations, support requests and
invoices. Do not build the complete quotation or invoicing engine in
this phase.

### 2.5 Customer account security

Implement:

-   Forgot password.
-   Password reset using secure, single-use tokens.
-   Reset-token expiration.
-   Change password.
-   Re-authentication for sensitive actions.
-   Email-change verification.
-   Session management.
-   Logout from all sessions.
-   Login history.
-   Security notifications.
-   Suspicious-login detection.

Never store plaintext passwords or plaintext password-reset tokens.

------------------------------------------------------------------------

## 3. Customer address management

The existing `Address` model supports basic customer addresses. Extend
the functionality around it rather than creating a duplicate
customer-address system.

### 3.1 Address fields

Support:

-   Full name.
-   Phone number.
-   Street address.
-   Apartment, suite or building.
-   City.
-   State.
-   Postal code.
-   Country.
-   Address label.
-   Address type.
-   Default-address flags.
-   Delivery instructions.

### 3.2 Address types

Support:

-   Shipping address.
-   Billing address.
-   Both shipping and billing.

### 3.3 Address operations

Customers should be able to:

-   Add addresses.
-   Edit addresses.
-   Delete addresses.
-   View all saved addresses.
-   Set a default shipping address.
-   Set a default billing address.
-   Select a different address during checkout.

### 3.4 Address business rules

-   Customers can only access their own addresses.
-   Enforce one default shipping address per customer.
-   Enforce one default billing address per customer.
-   Deleting an address must not modify historical order addresses.
-   Orders must preserve the address used when the order was placed.
-   Address ownership must be checked on every read, update and delete
    operation.

------------------------------------------------------------------------

## 4. Business and corporate account system

DigiMart must allow companies, schools, government institutions,
resellers, IT service providers and other organizations to create
business accounts.

### 4.1 Business registration

**Company information**

-   Company legal name.
-   Trading name.
-   Company registration number.
-   Business type.
-   Industry.
-   Company website.
-   Year established.
-   Company size.
-   Business description.

**Contact information**

-   Official company email.
-   Business phone number.
-   Contact person's first name.
-   Contact person's last name.
-   Contact person's position.

**Registered address**

-   Street.
-   City.
-   State.
-   Postal code.
-   Country.

**Account information**

-   Business account owner.
-   Account association with an existing authenticated customer, where
    appropriate.
-   Terms acceptance.
-   Privacy acceptance.

Do not create a separate login for a company if the user already has an
individual customer account. A user should be able to maintain an
individual account and belong to one or more businesses.

### 4.2 Business account categories

Support configurable categories such as:

  Business type         Description
  --------------------- ------------------------------------------------
  Corporate             Private and public companies
  Reseller              Businesses purchasing for resale
  Distributor           Wholesale distribution businesses
  Government            Government institutions
  Education             Schools and universities
  Healthcare            Hospitals and medical organizations
  IT Service Provider   Companies providing IT infrastructure services
  SME                   Small and medium-sized businesses

Business categories should be configurable rather than permanently
hardcoded into application logic.

### 4.3 Business account profile

Each business should have a dedicated profile containing:

-   Business ID.
-   Company legal name.
-   Trading name.
-   Registration number.
-   Business category.
-   Industry.
-   Website.
-   Company logo.
-   Company description.
-   Official email.
-   Business phone.
-   Registered address.
-   Verification status.
-   Account status.
-   Account owner.
-   Creation date.
-   Last updated date.

### 4.4 Business account statuses

Support explicit states:

-   `PENDING`
-   `UNDER_REVIEW`
-   `VERIFIED`
-   `REJECTED`
-   `SUSPENDED`
-   `INACTIVE`

Define and validate permitted state transitions. A rejected business
should be able to correct its information and resubmit it. A business
must not receive verified-business privileges until an authorized
administrator approves it.

------------------------------------------------------------------------

## 5. Business verification and document management

Build a reliable corporate verification workflow.

### 5.1 Supported documents

For Nigerian businesses, consider:

-   CAC certificate.
-   Certificate of incorporation.
-   Business registration certificate.
-   Tax Identification Number documentation.
-   Proof of business address.
-   Authorized representative identification, where legally appropriate.

Allow additional document types for international businesses. Confirm
applicable legal and privacy requirements before collecting identity
documents.

### 5.2 Document upload

Implement:

-   Multiple document uploads.
-   Document-type selection.
-   File validation.
-   File-size limits.
-   MIME-type validation.
-   Content validation where feasible.
-   Secure private storage.
-   Upload timestamps.
-   Document status.
-   Document replacement.
-   Document review history.

Use private object storage. Do not store sensitive business documents in
publicly accessible directories. Generate short-lived authorized
download links when reviewers need access.

### 5.3 Verification workflow

1.  Business submits account information.
2.  Business uploads verification documents.
3.  Business submits the application for review.
4.  Administrator reviews company information and documents.
5.  Administrator approves, rejects or requests additional documents.
6.  Business is notified of the decision.
7.  Rejected businesses can correct information and resubmit.

### 5.4 Admin verification tools

Administrators should be able to:

-   View pending businesses.
-   View company information.
-   View submitted documents securely.
-   Approve businesses.
-   Reject businesses.
-   Request additional documents.
-   Add internal review notes.
-   Suspend verified businesses.
-   Review previous verification decisions.

Every decision must be recorded in the admin activity log, including the
administrator, action, timestamp and reason where applicable.

------------------------------------------------------------------------

## 6. Business employee and team management

One company must be able to have multiple users under a single business
account. A user may belong to more than one business and may have a
different role in each business.

### 6.1 Business members

Implement:

-   Add employees.
-   Invite employees by email.
-   Accept invitations.
-   Remove employees.
-   Deactivate employee access.
-   Reactivate employee access.
-   Change employee roles.
-   View all company members.
-   View member activity.
-   Transfer company ownership securely.

### 6.2 Invitation system

An invitation should contain:

-   Business ID.
-   Inviter user ID.
-   Invitee email.
-   Assigned business role.
-   Secure invitation token hash.
-   Expiration date.
-   Invitation status.
-   Acceptance date.
-   Revocation information where applicable.

Invitation statuses:

-   `PENDING`
-   `ACCEPTED`
-   `EXPIRED`
-   `REVOKED`
-   Optionally `DECLINED`

Rules:

-   Invitations must be single-use.
-   Tokens must be securely generated and hashed before storage.
-   Invitations must expire.
-   Only authorized members can invite employees.
-   Invitation acceptance must verify the intended email address.
-   An employee must not automatically gain access to another company's
    data.
-   Revoked, expired or previously accepted tokens must not be reusable.
-   Resending an invitation should invalidate or safely supersede the
    previous token.

### 6.3 Business roles

Implement these initial roles:

  -----------------------------------------------------------------------
  Role                                Permissions
  ----------------------------------- -----------------------------------
  Owner                               Full control of the business
                                      account

  Business Admin                      Manage members, profile and
                                      permitted business operations

  Procurement Manager                 Manage purchasing and procurement
                                      activities

  Buyer                               Create and manage permitted
                                      purchases

  Finance Manager                     Access financial information and
                                      invoices when available

  Viewer                              Read-only access
  -----------------------------------------------------------------------

Keep business roles and permissions separate from the global `User.role`
field. Do not use the global role field to represent every employee's
company permissions.

### 6.4 Ownership rules

-   A business must always have an owner.
-   Ownership transfer must require explicit confirmation and
    appropriate re-authentication.
-   Prevent removal or deactivation of the last owner.
-   Record ownership changes in the business activity history.
-   Define whether the previous owner remains a member and which role
    they receive after transfer.

------------------------------------------------------------------------

## 7. Business addresses and contact management

Companies often have multiple branches and delivery locations.

Implement:

-   Registered office address.
-   Head office.
-   Branch addresses.
-   Warehouse addresses.
-   Billing addresses.
-   Shipping addresses.
-   Multiple contact persons.
-   Default billing location.
-   Default delivery location.
-   Address labels.
-   Address management permissions.

Example: A company headquartered in Lagos may have warehouses in Abuja,
Port Harcourt and Ibadan. An authorized procurement officer should be
able to select the correct delivery location when placing an order in a
later phase.

Business addresses must be scoped to the relevant business and must not
be exposed to unrelated businesses.

------------------------------------------------------------------------

## 8. Business account dashboard

Create a dedicated business dashboard.

### 8.1 Company overview

-   Company name.
-   Company logo.
-   Verification status.
-   Business account ID.
-   Account owner.

### 8.2 Purchasing overview

-   Total orders.
-   Pending orders.
-   Completed orders.
-   Cancelled orders.
-   Total purchases.
-   Recent purchases.

### 8.3 Procurement overview

Prepare dashboard integration points for:

-   Active quotations.
-   Pending quotation requests.
-   Saved procurement lists.
-   Recently purchased products.

The full quotation and procurement-list engines belong to later phases.

### 8.4 Team overview

-   Total employees.
-   Active members.
-   Pending invitations.
-   Employee roles.

### 8.5 Financial overview

Prepare integration points for:

-   Total spending.
-   Outstanding invoices, when credit invoicing is implemented.
-   Paid invoices.
-   Pending payments.

Do not display fabricated invoice or credit data before those systems
exist.

### 8.6 Account activity

Show relevant recent activity such as:

-   New team members.
-   Invitations.
-   Account updates.
-   Verification updates.
-   Changes to business roles.

Only show information the current member is authorized to view.

------------------------------------------------------------------------

## 9. Account notification system

Build a notification system for customers and business users.

### 9.1 Notification types

-   Welcome notification.
-   Email verification.
-   Password reset.
-   Password changed.
-   New login alert.
-   Account deactivation.
-   Business registration confirmation.
-   Business verification approval.
-   Business verification rejection.
-   Additional-document request.
-   New employee invitation.
-   Invitation accepted.
-   Employee role changed.
-   Employee removed.
-   Business profile updated.

### 9.2 Notification channels

Support:

-   Email.
-   In-app notifications.

SMS can be introduced as an optional channel later.

### 9.3 Notification features

-   Read/unread status.
-   Notification history.
-   Mark as read.
-   Mark all as read.
-   Notification preferences.
-   Retry failed email deliveries.
-   Notification templates.
-   Delivery status and failure logging.

Avoid sending duplicate notifications when a request is retried. Use
idempotency or event identifiers for important notifications.

------------------------------------------------------------------------

## 10. Account administration

The existing admin system already supports customer listing, customer
details and customer activation/deactivation. Extend it to cover
corporate accounts.

### 10.1 Customer administration

Implement:

-   Search customers.
-   Filter customers.
-   View customer details.
-   View customer orders.
-   View customer spending.
-   View customer addresses with appropriate access controls.
-   Activate customers.
-   Deactivate customers.
-   Review customer account activity.
-   View customer verification status where applicable.
-   Manage customer account flags needed by support operations.

### 10.2 Business administration

Implement:

-   List all businesses.
-   Search businesses.
-   Filter by verification status.
-   Filter by business category.
-   View business details.
-   View company members.
-   View company addresses.
-   Review company documents.
-   Approve business registration.
-   Reject business registration.
-   Suspend business accounts.
-   Reactivate business accounts.
-   Review business activity history.

### 10.3 Business member administration

Administrators should be able to:

-   View members belonging to a company.
-   View employee roles.
-   View invitation history.
-   Revoke problematic invitations.
-   Remove unauthorized memberships.
-   Review access changes.

Administrative actions must be logged. Sensitive document access should
also be auditable.

------------------------------------------------------------------------

## 11. Prisma 8 database architecture

The existing database contract already contains these models:

-   `User`
-   `Address`
-   `Category`
-   `Product`
-   `Cart`
-   `CartItem`
-   `Order`
-   `OrderItem`
-   `Payment`
-   `Review`
-   `AdminActivityLog`
-   `InventoryMovement`
-   `Refund`

**Do not recreate these models.** Extend the current Prisma 8 contract
and preserve the existing database and migration setup.

### 11.1 Proposed new models

  -----------------------------------------------------------------------
  Model                               Responsibility
  ----------------------------------- -----------------------------------
  `Business`                          Main company account

  `BusinessMember`                    User-to-business membership

  `BusinessAddress`                   Company locations

  `BusinessVerification`              Verification application and review
                                      process

  `BusinessDocument`                  Uploaded company documents

  `BusinessInvitation`                Employee invitations

  `BusinessRole`                      Business-level role definitions

  `BusinessPermission`                Granular access permissions, if
                                      using database-managed permissions

  `BusinessActivityLog`               Company activity history

  `CustomerSession`                   Session and device management

  `EmailVerificationToken`            Email verification

  `PasswordResetToken`                Password recovery

  `Notification`                      In-app notifications

  `NotificationPreference`            Notification settings
  -----------------------------------------------------------------------

These are proposed entities, not a requirement to create every table
exactly as listed. Some can be combined or represented through carefully
designed relations. For example, permissions may initially use a
validated role-to-permission mapping in application code rather than
separate database tables.

### 11.2 Database design rules

1.  Use the existing `Uuid` ID type and UUIDv7 generation convention.
2.  Follow the existing `temporal.CreatedAt` and `temporal.UpdatedAt`
    conventions where appropriate.
3.  Add indexes to foreign keys and frequently queried fields.
4.  Add unique constraints for business registration numbers where
    applicable.
5.  Add unique constraints for business membership combinations.
6.  Use transactions for multi-record operations.
7.  Define `onDelete` behavior carefully.
8.  Preserve historical business and customer data.
9.  Never delete historical order information when an account is
    removed.
10. Keep company membership separate from global user roles.
11. Store only token hashes for invitation, verification and
    password-reset tokens.
12. Use explicit status values and validate permitted state transitions.
13. Avoid storing duplicate derived values unless there is a clear
    performance or audit reason.

### 11.3 Important relationship design

-   A `User` can own or belong to multiple businesses through
    `BusinessMember`.
-   A `Business` can have many members.
-   A `Business` can have many addresses.
-   A `Business` can have verification records and documents.
-   A `Business` can have invitations.
-   A `Business` can have activity logs.
-   Business membership should have its own role and status.
-   A business owner must be represented by a valid membership
    relationship.

------------------------------------------------------------------------

## 12. Backend API development

Use the existing Express 5, TypeScript and PostgreSQL architecture.
Organize implementation into modular routes, controllers, services,
validation schemas, middleware and utilities. Avoid putting all business
logic into route files.

Retain existing endpoint conventions and avoid creating duplicate
endpoints if equivalent functionality already exists.

### 12.1 Customer authentication

Base path: `/api/auth`

  Method   Endpoint                 Purpose
  -------- ------------------------ ------------------------
  POST     `/register`              Register customer
  POST     `/login`                 Customer login
  POST     `/refresh`               Refresh access token
  POST     `/logout`                Logout
  POST     `/logout-all`            End all sessions
  POST     `/forgot-password`       Request password reset
  POST     `/reset-password`        Reset password
  POST     `/verify-email`          Verify email
  POST     `/resend-verification`   Resend verification

Retain existing authentication endpoints and conventions where possible.

### 12.2 Customer account

Base path: `/api/customers`

  Method   Endpoint          Purpose
  -------- ----------------- --------------------------
  GET      `/me`             Get current profile
  PATCH    `/me`             Update profile
  PATCH    `/me/password`    Change password
  DELETE   `/me`             Request account deletion
  GET      `/me/dashboard`   Customer dashboard
  GET      `/me/activity`    Account activity

### 12.3 Customer addresses

Base path: `/api/customers/addresses`

  Method   Endpoint         Purpose
  -------- ---------------- ---------------------
  GET      `/`              List addresses
  POST     `/`              Add address
  GET      `/:id`           Get address
  PATCH    `/:id`           Update address
  DELETE   `/:id`           Delete address
  PATCH    `/:id/default`   Set default address

### 12.4 Business accounts

Base path: `/api/businesses`

  Method   Endpoint                    Purpose
  -------- --------------------------- --------------------------------------------
  POST     `/register`                 Register business
  GET      `/me`                       Get business profile
  PATCH    `/me`                       Update business profile
  GET      `/me/dashboard`             Business dashboard
  POST     `/me/submit-verification`   Submit verification
  GET      `/me/verification`          Get verification status
  GET      `/`                         List businesses accessible to current user

The `GET /` endpoint must return only businesses the authenticated user
is authorized to access. It must never return every company's data to an
ordinary authenticated user.

### 12.5 Business addresses

Base path: `/api/businesses/addresses`

  Method   Endpoint         Purpose
  -------- ---------------- -------------------------
  GET      `/`              List business addresses
  POST     `/`              Create address
  GET      `/:id`           Get address
  PATCH    `/:id`           Update address
  DELETE   `/:id`           Delete address
  PATCH    `/:id/default`   Set default

### 12.6 Business members

Base path: `/api/businesses/members`

  Method   Endpoint        Purpose
  -------- --------------- ----------------------------
  GET      `/`             List members
  GET      `/:id`          View member
  PATCH    `/:id/role`     Change member role
  PATCH    `/:id/status`   Activate/deactivate member
  DELETE   `/:id`          Remove member

### 12.7 Business invitations

Base path: `/api/businesses/invitations`

  Method   Endpoint        Purpose
  -------- --------------- -------------------
  GET      `/`             List invitations
  POST     `/`             Invite employee
  POST     `/accept`       Accept invitation
  POST     `/reject`       Reject invitation
  POST     `/:id/resend`   Resend invitation
  DELETE   `/:id`          Revoke invitation

### 12.8 Admin business management

Base path: `/api/admin/businesses`

  Method   Endpoint                   Purpose
  -------- -------------------------- ------------------------------
  GET      `/`                        List businesses
  GET      `/:id`                     View business
  PATCH    `/:id/status`              Change account status
  GET      `/:id/documents`           View submitted documents
  POST     `/:id/approve`             Approve verification
  POST     `/:id/reject`              Reject verification
  POST     `/:id/request-documents`   Request additional documents
  GET      `/:id/members`             View company members
  GET      `/:id/activity`            View company activity

All business-admin endpoints must require administrator authorization.

### 12.9 Notifications

Base path: `/api/notifications`

  Method   Endpoint          Purpose
  -------- ----------------- ------------------------------
  GET      `/`               List notifications
  GET      `/unread-count`   Get unread count
  PATCH    `/:id/read`       Mark as read
  PATCH    `/read-all`       Mark all as read
  GET      `/preferences`    Get notification preferences
  PATCH    `/preferences`    Update preferences

Every endpoint must have documented request validation, response shapes,
authorization requirements, error handling and pagination/filtering
where appropriate.

------------------------------------------------------------------------

## 13. Frontend development

The complete storefront and full business portal are scheduled for later
phases, but Phase 2 should establish account-related frontend
foundations and working account flows.

### 13.1 Individual customer pages

-   Customer registration.
-   Customer login.
-   Forgot password.
-   Reset password.
-   Email verification.
-   Customer dashboard.
-   Profile settings.
-   Address book.
-   Security settings.
-   Session management.
-   Notification center.
-   Account deletion request.

### 13.2 Business pages

-   Business registration.
-   Business account selection or switching.
-   Business verification.
-   Document upload.
-   Business dashboard.
-   Company profile.
-   Company addresses.
-   Team members.
-   Employee invitations.
-   Roles and permissions.
-   Account security.
-   Business activity history.

### 13.3 Admin pages

-   Customer management.
-   Customer detail view.
-   Business management.
-   Business detail view.
-   Business verification queue.
-   Business document review.
-   Business member management.
-   Account activity history.

### 13.4 UI design requirements

Follow the broader Router-Switch-inspired DigiMart direction:

-   Professional enterprise interface.
-   Responsive layouts.
-   Clear navigation.
-   Sidebar dashboards.
-   Search and filtering.
-   Pagination.
-   Status indicators.
-   Tables for administrative data.
-   Confirmation dialogs for sensitive operations.
-   Clear empty states.
-   Form validation.
-   Loading and error states.
-   Accessible form labels and keyboard navigation.

------------------------------------------------------------------------

## 14. Security and authorization requirements

A business portal without proper tenant isolation can expose one
company's private data to another. Treat business isolation as a core
security requirement, not an optional enhancement.

  Security feature      Requirement
  --------------------- ---------------------------------------------
  Authentication        JWT-based authentication
  Authorization         Role and permission checks
  Password storage      bcrypt hashing
  Business isolation    Strict business-ID and membership scoping
  Invitation security   Hashed, expiring, single-use tokens
  Password recovery     Secure, expiring reset tokens
  Email verification    Single-use verification tokens
  Session management    Revocable sessions
  Rate limiting         Authentication and sensitive endpoints
  Input validation      Validate every request
  File uploads          Validate type, size and content
  Audit logging         Record sensitive actions
  Data protection       Prevent unauthorized access to private data

### 14.1 Business isolation example

Suppose:

-   ABC Technologies has business ID A.
-   XYZ Solutions has business ID B.

A procurement employee belonging to ABC Technologies must never be able
to access XYZ Solutions':

-   Company profile.
-   Employee list.
-   Business addresses.
-   Documents.
-   Invitations.
-   Activity records.

Every business query must be scoped to a business for which the
authenticated user has a valid membership and sufficient permission.
Never rely only on a business ID supplied by the client.

### 14.2 Additional security rules

-   Validate authorization on the server for every protected operation.
-   Do not trust client-supplied roles or permission claims.
-   Re-check membership status for sensitive business operations.
-   Revoke access when a member is removed or deactivated.
-   Use secure, HTTP-only, appropriately configured cookies if refresh
    tokens are cookie-based.
-   Protect against CSRF where cookie-based authentication requires it.
-   Do not expose password hashes, reset tokens, verification tokens or
    invitation token hashes in API responses.
-   Use generic password-reset responses to reduce account enumeration.
-   Restrict document access to authorized reviewers and business
    members.
-   Log security-sensitive administrative actions without recording
    secrets.

------------------------------------------------------------------------

## 15. Testing requirements

Every feature must be tested before proceeding.

### 15.1 Customer tests

-   Register a customer.
-   Reject duplicate email.
-   Reject invalid email.
-   Reject weak password.
-   Verify email.
-   Login.
-   Reject incorrect password.
-   Reject inactive account.
-   Update profile.
-   Change password.
-   Request password reset.
-   Reset password.
-   Logout.
-   Revoke sessions.

### 15.2 Address tests

-   Add address.
-   Update address.
-   Delete address.
-   Set default address.
-   Reject unauthorized access.
-   Prevent one customer from accessing another customer's addresses.
-   Preserve historical order shipping information.

### 15.3 Business tests

-   Register business.
-   Reject duplicate registration number where applicable.
-   Submit verification.
-   Upload documents.
-   Approve business.
-   Reject business.
-   Resubmit rejected verification.
-   Suspend business.
-   Reactivate business.
-   Reject invalid status transitions.

### 15.4 Business member tests

-   Invite employee.
-   Accept invitation.
-   Reject expired invitation.
-   Revoke invitation.
-   Change member role.
-   Remove member.
-   Prevent unauthorized role changes.
-   Prevent unauthorized business access.
-   Prevent unauthorized ownership transfer.
-   Prevent removal of the last owner.

### 15.5 Admin tests

-   List businesses.
-   View business details.
-   Review verification.
-   Approve business.
-   Reject business.
-   Suspend business.
-   View business members.
-   Review activity logs.
-   Reject unauthorized non-admin access.

### 15.6 Security tests

-   Customer cannot access admin endpoints.
-   Business member cannot access another business.
-   Viewer cannot perform write operations.
-   Deactivated users cannot log in.
-   Removed members lose business access.
-   Expired tokens are rejected.
-   Reused invitation tokens are rejected.
-   Unauthorized users cannot retrieve private documents.
-   Users cannot change their own global role through profile endpoints.

### 15.7 Testing approach

Use both:

1.  **Postman:** manual endpoint and workflow verification.
2.  **Automated integration tests:** repeatable tests for success,
    validation, authorization, concurrency and failure cases.

Run regression tests after database or authentication changes. Phase 1's
previously reported automated integration-test failures must also be
resolved before the overall backend is declared fully verified.

------------------------------------------------------------------------

## 16. Recommended implementation order

Implement Phase 2 in controlled stages. Complete and verify each stage
before moving to the next.

  -----------------------------------------------------------------------
  Stage                   Name                    Scope
  ----------------------- ----------------------- -----------------------
  2.1                     Customer account        Registration, login,
                          foundation              profile and account
                                                  security

  2.2                     Customer address        Multiple addresses,
                          management              billing and shipping

  2.3                     Password and email      Verification, reset
                          security                tokens and sessions

  2.4                     Business account        Business model,
                          foundation              registration and
                                                  profile

  2.5                     Business verification   Document storage,
                                                  review and approval

  2.6                     Business membership     Employees, invitations
                                                  and ownership

  2.7                     Business permissions    Roles, granular
                                                  authorization and
                                                  isolation

  2.8                     Business addresses      Branches, warehouses
                                                  and billing locations

  2.9                     Customer and business   Account overview and
                          dashboards              activity

  2.10                    Notifications           Email and in-app
                                                  notifications

  2.11                    Admin account           Customer and business
                          management              administration

  2.12                    Frontend account        Customer, business and
                          interfaces              admin screens

  2.13                    Testing and security    Integration,
                          audit                   authorization and
                                                  regression tests
  -----------------------------------------------------------------------

### Recommended working method

For each stage:

1.  Inspect existing code and database contract.
2.  Identify what already exists.
3.  Design only the required additions.
4.  Update the Prisma 8 contract.
5.  Create and verify the appropriate migration using the project's
    existing migration workflow.
6.  Implement backend validation, services, routes and authorization.
7.  Run TypeScript checks.
8.  Run automated tests.
9.  Verify endpoints in Postman.
10. Update this README with completed work and outstanding issues.

Do not proceed to the next stage while a critical issue in the current
stage remains unresolved.

------------------------------------------------------------------------

## 17. Features excluded from Phase 2

To prevent scope creep, keep these features for their designated later
phases.

  Feature                               Planned phase
  ------------------------------------- ---------------
  Manufacturer management               Phase 3
  Advanced product catalogue            Phase 4
  Supplier management                   Phase 5
  Warehouse and stock sourcing          Phase 5
  Multi-currency and advanced pricing   Phase 6
  Advanced search                       Phase 7
  RFQ and quotation engine              Phase 8
  Purchase approval workflows           Phase 8
  Shopping cart improvements            Phase 9
  Checkout and payment improvements     Phase 9
  Shipping and returns                  Phase 10
  Complete storefront UI                Phase 11
  Full business portal UI               Phase 12
  Advanced CMS                          Phase 12
  AI recommendations and automation     Phase 13

Phase 2 should establish the account and authorization foundation those
features will depend on. It may expose integration points, but it should
not prematurely implement the later-phase engines.

------------------------------------------------------------------------

## 18. Technical requirements and project constraints

Preserve the current DigiMart stack:

  Layer              Technology
  ------------------ --------------
  Frontend           React
  Language           TypeScript
  Styling            Tailwind CSS
  Backend            Node.js
  Framework          Express 5
  Database           PostgreSQL
  ORM                Prisma 8
  Authentication     JWT
  Password hashing   bcrypt
  Payments           Paystack
  API                REST

### Prisma 8 instruction

Continue using the existing Prisma 8 contract-based structure. Do not
introduce a traditional `schema.prisma` workflow, replace the ORM
configuration or regenerate the existing database structure using a
different Prisma version.

### Architecture instruction

Use modular:

-   Routes.
-   Controllers.
-   Services.
-   Validation schemas.
-   Middleware.
-   Utilities.
-   Tests.

Keep business logic out of route handlers where practical. Reuse
existing authentication, database, logging and error-handling utilities
when they meet the requirements.

### Compatibility instruction

-   Preserve existing Phase 1 endpoints and response conventions.
-   Do not break customer login or admin authentication.
-   Do not change existing order, payment or inventory behavior
    unnecessarily.
-   Use backward-compatible migrations where practical.
-   Verify existing features after changes.
-   Avoid destructive database operations.

------------------------------------------------------------------------

## 19. Phase 2 completion checklist

Phase 2 is complete only when the following requirements are implemented
and verified.

### Customer accounts

-   [ ] Customers can register, log in and manage their profiles.
-   [ ] Customer email verification works.
-   [ ] Password recovery works.
-   [ ] Session management works.
-   [ ] Customers can manage multiple addresses.
-   [ ] Customer data is isolated between accounts.

### Business accounts

-   [ ] Businesses can register and manage company profiles.
-   [ ] Business verification and document uploads work.
-   [ ] Administrators can approve and reject businesses.
-   [ ] Rejected businesses can correct and resubmit applications.
-   [ ] Businesses can manage multiple addresses.

### Business membership

-   [ ] Businesses can invite employees.
-   [ ] Employees can accept invitations.
-   [ ] Business roles and permissions work.
-   [ ] Business data is properly isolated.
-   [ ] Ownership transfer is protected.
-   [ ] Removed or deactivated members lose access.

### Dashboards and notifications

-   [ ] Customer dashboard works.
-   [ ] Business dashboard works.
-   [ ] Account notifications work.
-   [ ] Notification preferences work.
-   [ ] Account activity is visible to authorized users.

### Administration

-   [ ] Administrators can manage customers.
-   [ ] Administrators can manage businesses.
-   [ ] Administrators can review verification documents.
-   [ ] Administrators can manage business status.
-   [ ] Sensitive activities are logged.

### Quality and security

-   [ ] API endpoints have request validation.
-   [ ] Authorization tests pass.
-   [ ] Business tenant-isolation tests pass.
-   [ ] Automated integration tests pass.
-   [ ] TypeScript checks pass.
-   [ ] Postman workflows pass.
-   [ ] No Phase 1 functionality has been broken.
-   [ ] Database migrations are verified.
-   [ ] No secrets or sensitive tokens are exposed.

------------------------------------------------------------------------

## 20. Final implementation recommendation

Build the customer foundation first, then introduce business accounts
and multi-user company membership.

The most important architectural decision is the relationship between
`User`, `Business` and `BusinessMember`.

The intended model is:

-   `User` represents a person with one login identity.
-   `Business` represents a company or organization.
-   `BusinessMember` connects a person to a company and defines that
    person's role and membership status within that company.

This allows one person to have an individual shopping account and also
participate in one or more corporate accounts, with different
permissions in each.

Get this relationship right before building procurement, quotations,
team purchasing and enterprise pricing.

### Immediate next task: Phase 2.1

Inspect the existing:

-   Authentication routes.
-   Authentication middleware.
-   User registration and login services.
-   Prisma 8 database contract.
-   Migration setup.
-   Existing customer-related tests.

Identify what is already implemented before changing anything. Then
implement the missing customer-account foundation without duplicating or
breaking Phase 1 functionality.

**Phase 2 should be considered complete only after the implementation
checklist and automated tests have been verified.**

# Google sign-in

Google sign-in is optional. Configure the same Google OAuth 2.0 **Web
application** client ID in both environments:

- Backend: `GOOGLE_CLIENT_ID`
- Storefront: `NEXT_PUBLIC_GOOGLE_CLIENT_ID`

Create the client in Google Cloud Console and add each storefront origin to
**Authorized JavaScript origins** (for example `http://localhost:3000` and the
production storefront origin). No client secret is needed: the storefront uses
Google Identity Services to obtain an ID token, and the backend verifies the
token signature, issuer, expiration, and audience against `GOOGLE_CLIENT_ID`.
Set both variables in local `.env` files or deployment environment settings,
then restart/redeploy both apps. The sign-in endpoint returns `503` until the
backend variable is configured; the storefront shows the same unavailable
state until its public client ID is configured.
