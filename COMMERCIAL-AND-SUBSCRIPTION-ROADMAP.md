# Backstage commercial model and subscription architecture

Status: product decisions and implementation roadmap
Date: 3 December 2026

## 1. Confirmed decisions

- Pricing is modular: businesses start with Core and add only the modules they operate.
- Core includes Jobs & Events, Crew Management, Equipment & Stock.
- Dry Hire is included with Equipment as a standard capability, not a separately billed module.
- User access is generous. Do not charge per crew member, driver or casual worker. Management/admin seats may have sensible allowances, but operational users should be free or very generously included.
- Initial paid add-ons: Portaloo Operations and Van Hire.
- Customers, documents, notifications, calendar, permissions and reporting foundations are shared platform services.

## 2. Proposed launch price hypothesis (GBP)

These are planning prices to validate with prospective customers, not published prices or a final commitment.

| Package/module | Proposed monthly price | Included |
|---|---:|---|
| Backstage Core | £39 | Jobs & Events, Crew, Equipment & Stock, basic Dry Hire |
| Portaloo Operations | +£19 | Portaloo bookings, servicing, delivery/collection and unit tracking |
| Van Hire | +£19 | Customer vehicle hire bookings, agreements, checks and returns |
| Advanced Finance & Reporting | +£15 | Advanced profitability, financial and utilisation reporting (later phase) |

Examples: Core £39; Core + Portaloo £58; Core + Van Hire £58; Core + both £77. Test a 15-20% annual discount and a time-limited trial. Validate willingness to pay before publishing prices.

### User policy
- Crew, casual workers, drivers and customer portal users should not be metered per head.
- A reasonable initial test is 3 included management/admin users, with higher allowances on Growth/Professional plans.
- Never block a worker from seeing a shift, accepting a job, submitting hours or completing a vehicle check because a seat limit was reached.
- Show management-seat allowances clearly before checkout.

## 3. Product/module map

### Core
- Jobs & Events
- Crew Management
- Equipment & Stock
- Dry Hire bookings
- Shared customer directory
- Shared documents and notifications
- Calendar, permissions and basic reports

### Optional modules
- Portaloo Operations
- Van Hire (customer hire business, distinct from the company's internal fleet)
- Advanced Finance & Reporting (later)
- Route Planner may become an add-on or higher-tier capability after costs and demand are understood.

### Important distinction
Internal fleet vehicles used to deliver event jobs are not the same product as customer Van Hire. Share vehicle records where appropriate, but keep hire bookings, contracts, availability and customer charges distinct.

## 4. Subscription and entitlement architecture

The current app is a local-only, legacy-compatible PWA foundation. The module registry and browser-stored module selection are a builder/runtime mechanism, not a secure subscription system. There is currently no active sign-in, Supabase or cloud-sync connection in this Backstage foundation. Never treat localStorage flags as proof of payment or access control.

Build the commercial architecture in this order:

1. **Tenant/company identity**
   - Introduce a company/tenant as owner of all business data.
   - Users belong to tenants through membership records.
   - Every customer, job, crew record, equipment asset, booking, vehicle, invoice and file must carry tenant ownership.
   - Enforce tenant ownership server-side on every read and write.

2. **Authentication and membership**
   - Restore real authentication after local workflows are stable.
   - Add tenant invitations, membership status, role and last-active metadata.
   - A user may be an owner/admin in one tenant and crew/driver in another.
   - Role permissions and subscription entitlements are separate checks.

3. **Plans, subscriptions and entitlements**
   - Store subscriptions per tenant, not per user.
   - Store paid modules as subscription items or normalized tenant-module entitlement records.
   - Compute effective entitlements server-side from subscription status, plan, add-ons, trial state and grace period.
   - Core entitlements are included in an active Core subscription.
   - Dry Hire is an Equipment capability and is never billed separately.
   - Portaloo and Van Hire are independent add-ons.
   - UI navigation may hide unavailable modules, but every API/database action must enforce entitlement server-side.

4. **Billing provider**
   - Stripe Billing is the first candidate for recurring subscriptions, add-ons, trials, invoices, payment methods, cancellations and webhooks. Confirm Guernsey/UK merchant eligibility, tax and payout arrangements before launch.
   - Create Checkout sessions server-side. Never put secret API keys in the PWA.
   - Verified Stripe webhooks are the source of truth for subscription changes. Verify signatures, process events idempotently and store event IDs.
   - Handle payment failure, grace period, cancellation at period end, plan changes, refunds and reinstatement.
   - Never delete tenant data when a subscription expires. Apply a documented grace/read-only/export policy.

5. **Feature gating**
   - Replace browser-only module selection as commercial authority with a server-provided entitlement snapshot.
   - Access requires both user permission and tenant entitlement: permission check AND module entitlement check.
   - Dry Hire requires Core Equipment and Jobs; Portaloo requires Jobs and shared customer/calendar services; Van Hire requires shared customer, documents and vehicle services.
   - Disabling a module hides navigation and blocks writes but never deletes data.
   - Only tenant owners/admins see billing management.

6. **Tenant isolation and security**
   - Enforce tenant isolation with database row-level security and server-side authorization.
   - Never trust tenant ID, role, module flag, price or payment status supplied by the browser.
   - Audit subscription, role, permission, booking, payment and export changes.
   - Add backups, restore tests, retention, privacy/export/deletion processes and secure file storage before public launch.

## 5. Dry Hire product design (included in Equipment)

Dry Hire is a first-class booking workflow but not a separately chargeable subscription module.

### Booking lifecycle
Enquiry → availability check → quote/approval → deposit/payment → pick & prepare → customer collection and signed handover → on hire → return scan and inspection → damage/missing-item resolution → final charge/invoice → stock released.

### Required records
- Booking: tenant, customer, booking reference, status, collection window, due-back window, actual return time, pricing, deposit, notes and linked quote/invoice.
- Booking lines: shared equipment asset or stock item, quantity, hire rate, discount and dates.
- Allocation ledger: reserved, picked, collected, returned, damaged, missing and released quantities with timestamps and actor.
- Handover/return inspections: checklist, photos, signatures, customer identity and condition.
- Charges: hire charge, deposit, late fee, damage/loss charge, discount, tax and payment status.

### Availability rules
- Use one shared equipment availability engine for event jobs and Dry Hire.
- Prevent overlapping allocations across event production, Dry Hire, maintenance and reservations.
- Support preparation and return buffers.
- Track serialized assets individually and bulk stock by quantity.
- Customer collection is not a delivery job. Create driver/delivery tasks only if delivery is explicitly added.
- Use atomic server-side allocation transactions to prevent two users booking the last units simultaneously.

### Interfaces
- Dry Hire dashboard: collections today, returns today, awaiting prep, on-hire, overdue and bookings awaiting approval/payment.
- Calendar with pickup and return ranges and clear booking states.
- Booking workflow: customer, dates, equipment search, live availability, quote, deposit and agreement.
- Warehouse: pick list, QR scan, pack check and collection handover.
- Return: scan-in, condition check, fault/missing report, additional charge and close-out.
- Customer portal (later): browse/request equipment, accept quote, pay deposit, sign and view booking.

## 6. Data model proposal

Use tenant-scoped relational records. Names are conceptual; agree the final schema in a migration design before implementation.

- tenants
- tenant_memberships
- user_profiles
- plans
- subscriptions
- subscription_items
- tenant_entitlements
- billing_webhook_events
- customers
- jobs
- crew_profiles / crew_assignments
- equipment_assets / equipment_stock
- equipment_allocations
- dry_hire_bookings
- dry_hire_booking_lines
- dry_hire_handover_checks
- dry_hire_return_checks
- quotes, invoices, payments
- audit_events

Do not create a separate Dry Hire inventory table. Dry Hire allocates from the same equipment records as event jobs.

## 7. Delivery roadmap

### Phase 0 — Stabilise the current product
- Complete role workspace and permissions testing.
- Validate demo jobs, equipment, vehicles and Portaloo flows on phone and desktop.
- Fix operational defects and date/time handling.
- Confirm data export and backup/restore process.
- Document current local data shapes and legacy module dependencies.

### Phase 1 — Modular foundations
- Define shared customer, equipment, allocation, booking and tenant data contracts.
- Migrate Jobs, Crew and Equipment behind module boundaries without breaking workflows.
- Add the Dry Hire manifest and module entry (registered as planned).
- Make module dependencies machine-readable and testable.
- Add entitlement-aware navigation interfaces, initially using development entitlement fixtures only.

### Phase 2 — Dry Hire MVP
- Implement booking records, date-range availability, quote/rates, deposits, pick/scan, collection, return inspection and stock release.
- Add conflict tests for event-job versus Dry Hire allocations.
- Test partial returns, damaged/missing equipment, extensions and cancellation.
- Keep Dry Hire included with Equipment in all package calculations.

### Phase 3 — Multi-tenant backend
- Select and configure the production backend.
- Add authentication, tenant membership, tenant-scoped data migration and row-level security.
- Migrate local demo/test data safely; never merge different tenants.
- Add audit logging, backups and file storage.
- Test tenant-isolation failures explicitly.

### Phase 4 — Subscription billing and entitlements
- Create Stripe products/prices for Core and optional modules.
- Build server-side checkout and customer billing portal.
- Implement verified webhook processing and subscription lifecycle.
- Add tenant entitlement API and enforce it in server/database operations.
- Build owner/admin subscription management screen and trial flow.

### Phase 5 — Optional modules and customer experience
- Migrate Portaloo and Van Hire into independent modules.
- Add online customer portal, e-signatures and payment collection.
- Add advanced reporting and accounting integrations.
- Add onboarding, in-app help, support and product analytics.

### Phase 6 — Commercial launch readiness
- Test pricing with small AV companies, event production firms and hire businesses.
- Verify tax/VAT handling and billing jurisdiction.
- Complete privacy policy, terms, data processing terms and cancellation/export policy.
- Test mobile and desktop, performance, accessibility, security and recovery.
- Pilot with a small number of real businesses before public launch.

## 8. Acceptance criteria before charging customers

- One tenant cannot read or modify another tenant's records, even by changing API requests.
- An unpaid/cancelled tenant cannot continue paid-module writes after the agreed grace policy.
- Crew/driver accounts are not charged as management seats and retain permitted operational access.
- Dry Hire is included in Equipment and uses the same availability ledger as event jobs.
- Disabling Portaloo or Van Hire never deletes historical bookings or documents.
- Subscription state comes from verified billing events, not browser storage.
- Payment, entitlement, permission and allocation changes are auditable.
- Customers can export their data and understand what happens at cancellation.

## 9. Current implementation status and next technical step

The repository already has a module registry, loader, module manifests and a documented migration strategy. Most operational modules remain legacy or planned; the registry's browser-stored selection is not billing enforcement. The app foundation is currently local-only with no active authentication or cloud-sync.

Dry Hire is now registered in core/module-registry.js and a planned manifest exists at modules/dry-hire/manifest.json. This planning change has not implemented subscription, authentication, Stripe or tenant backend functionality.

**Shared allocation foundation now implemented:** the legacy-compatible runtime resolves event, legacy job, Portaloo and Dry Hire sources through one date-range availability engine. It exposes `window.BackstageAllocationEngine`, initializes `data.dryHireBookings`, tracks allocation metadata and has focused test scenarios in `tests/equipment-allocation-engine.test.js`. The PWA cache is now v41.

**Next recommended implementation:** build the Dry Hire booking and warehouse handover/return workflows on this shared API, then move reservations into an atomic tenant-scoped server transaction when the backend is introduced. The current browser implementation is not safe for simultaneous multi-user final-unit reservations and is not a production billing or security boundary.

## 8. Online platform foundation decision (3 December 2026)

The target hosting architecture is Cloudflare Pages + Backstage-owned domain + a dedicated Backstage Supabase project + GitHub deployment pipeline. Stripe Billing remains the candidate payment provider, subject to confirming Guernsey/UK merchant, tax and payout arrangements.

The connected Supabase account currently contains Regency Events projects. These are not to be reused for Backstage customer data. Provision a separate Backstage project in the selected Supabase organization.

The detailed platform baseline, tenant model, RLS/security requirements, environment strategy and migration sequence are documented in [ONLINE-PLATFORM-FOUNDATION.md](ONLINE-PLATFORM-FOUNDATION.md).

Implementation order is tenant/auth foundations first, then tenant-aware data access, then server-side atomic equipment allocations and Dry Hire, then entitlements and billing. Do not introduce customer-facing registration or production data until cross-tenant isolation is verified.
