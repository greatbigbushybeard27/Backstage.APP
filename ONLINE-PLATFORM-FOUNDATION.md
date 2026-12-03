# Backstage online platform foundation

Status: architecture baseline, ready for implementation
Date: 3 December 2026

## Decision

Backstage will become a multi-tenant SaaS product. It will use one independently provisioned Backstage Supabase project for production, with tenant-scoped records and strict database-enforced isolation. The existing Regency Events Supabase projects are not to be reused for Backstage customer data.

## Proposed platform

- Domain and DNS: Backstage-owned domain managed through Cloudflare.
- Frontend hosting: Cloudflare Pages connected to this GitHub repository, with preview deployments and a production deployment.
- Source control: GitHub is the source of truth.
- Database and platform services: Supabase Postgres, Auth, Storage, Realtime and Edge Functions.
- Billing: Stripe Billing is the first candidate, subject to merchant eligibility, payout and tax checks for the operator's Guernsey/UK setup.
- Environments: isolated development/staging and production Supabase projects. Never use production customer data for development.

## Tenant model

A tenant is a customer business/company. A user account can belong to multiple tenants through tenant_memberships. Each membership has its own role and status.

Every tenant-owned record must include tenant_id, including (at minimum) customers, jobs, crew profiles, crew assignments, equipment, stock, allocations, dry-hire bookings, van-hire bookings, Portaloo records, documents, quotes, invoices, expenses and audit events.

Tenant identity and roles must be derived from trusted membership records and authenticated identity. Never trust a tenant_id, role, module entitlement, price or subscription state supplied by the browser.

## Security requirements

1. Enable Row Level Security on every table in exposed schemas.
2. Policies must check authenticated user membership in the record's tenant, not merely that a user is authenticated.
3. Writes must enforce tenant ownership in both USING and WITH CHECK where applicable.
4. Do not use user-editable user_metadata for authorization. Use database membership records or trusted app metadata.
5. Keep service-role and secret keys out of browser code and Git.
6. Use private Storage buckets and tenant-scoped storage policies.
7. Use server-side functions for privileged operations, subscription verification and atomic equipment allocation.
8. Audit membership, permission, entitlement, billing and sensitive operational changes.
9. Test cross-tenant access explicitly, including direct API requests and guessed record IDs.
10. Provide backups, restore testing, export and deletion workflows before public launch.

## Identity and membership

- Supabase Auth owns authentication identities and sessions.
- tenants stores each company account.
- tenant_memberships links auth.users to tenants and carries role/status.
- Invitations must be single-use, expiring and tenant-scoped.
- A person may have different roles in different businesses.
- Operational crew, casual workers and drivers are not individually metered for subscription billing.
- Removing a membership revokes that user's access to that tenant without deleting their global identity or other memberships.

## Roles and permissions

Keep role permissions separate from subscription entitlements. Access requires both:
- user has the permission for the requested action; and
- tenant subscription has the required module entitlement.

The browser may hide unavailable navigation, but database policies and server-side operations remain authoritative.

## Subscription model

- Core: Jobs & Events, Crew, Equipment & Stock and Dry Hire.
- Optional modules: Portaloo Operations and Van Hire.
- Dry Hire is included in Core and is not a separately chargeable module.
- Operational users are generously included.
- Subscription and entitlements belong to the tenant, never an individual worker.
- Verified billing webhooks update subscription state idempotently.
- Subscription expiry must not delete company data. Use a documented grace/read-only/export process.

## Data migration strategy

1. Build and test tenant/auth schema in a dedicated development project.
2. Introduce tenant-aware repositories/data services in the app.
3. Keep local mode available as a development/demo adapter during migration.
4. Migrate one feature at a time, starting with company profile, customers, jobs, users/memberships and equipment.
5. Move equipment allocation into server-side database transactions before enabling concurrent live bookings.
6. Migrate Dry Hire UI onto the server-backed allocation service.
7. Add subscription entitlements and billing only after tenant boundaries and data access are tested.
8. Run security and restore tests before onboarding paying customers.

Do not bulk upload local browser data into a shared production tenant without explicit mapping, ownership checks and a reviewed migration process.

## Deployment model

- Development: local development and a dedicated Supabase development project.
- Preview: Cloudflare Pages preview builds, using non-production configuration and test data.
- Production: app domain, production Supabase project and production billing credentials.
- Environment variables are configured in hosting secrets, never committed.
- Service-worker caches must be versioned when runtime assets or environment integration changes.

## Decisions still required before provisioning

- Create a separate Supabase organization for Backstage. Do not create Backstage projects inside the Regency Events App organization. The Backstage organization should have its own billing and project ownership.
- Choose the initial Backstage domain after checking availability and ownership.
- Confirm the billing merchant entity and payment/tax arrangements for Guernsey/UK.
- Confirm whether the current Backstage repository should deploy to Cloudflare Pages as the first hosted preview.

## Launch acceptance criteria

- Two unrelated test companies can register and operate independently.
- Cross-tenant reads and writes are denied at database level.
- Users can belong to multiple tenants with different roles.
- Invitations, role changes and removals work correctly.
- Mobile and desktop layouts remain intentionally distinct.
- Subscription entitlements are server-authoritative.
- Equipment allocation prevents concurrent overbooking.
- Private files cannot be accessed across tenants.
- Backup restoration and tenant data export/deletion are tested.
- Production secrets are not present in source control or client bundles.


## 9. Confirmed separation decision

Regency Events and Backstage must be separated at Supabase organization level, not merely by creating another project in the existing Regency organization. Backstage must have its own Supabase organization, billing relationship, projects, databases, Auth users/configuration, Storage and secrets. Do not provision Backstage resources under the Regency Events App organization.

The connected Supabase account currently exposes only the Regency Events App organization. Organization creation is not available through the connected Supabase actions in this session. The owner must create the new Backstage organization in the Supabase dashboard, then connect/authorize it so the Backstage project can be provisioned there.
