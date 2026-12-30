-- TEST ONLY. Never run against a real project.
-- Stand-in for Supabase's auth schema, plus the KRAKON base tables as they
-- stood before the first recorded migration. The base tables were created
-- outside migration history; their definitions here were read from the live
-- project on 30 December 2026.
create role anon nologin;
create role authenticated nologin;
create schema auth;
grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
     nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid $$;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

create table krakon_businesses (id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160), legal_name text,
  registration_country char(2) not null, default_currency char(3) not null, timezone text not null default 'UTC',
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table krakon_permission_catalog (permission_key text primary key, category text not null, description text not null);
create table krakon_business_roles (id uuid primary key default gen_random_uuid(),
  business_id uuid not null references krakon_businesses(id) on delete cascade, role_key text not null, name text not null,
  is_system boolean not null default false, created_at timestamptz not null default now(),
  unique (business_id, role_key), unique (business_id, id));
create table krakon_role_permissions (business_id uuid not null, role_id uuid not null,
  permission_key text not null references krakon_permission_catalog(permission_key) on delete cascade,
  granted boolean not null default true, created_at timestamptz not null default now(), primary key (role_id, permission_key),
  foreign key (business_id, role_id) references krakon_business_roles(business_id, id) on delete cascade);
create table krakon_business_memberships (id uuid primary key default gen_random_uuid(),
  business_id uuid not null references krakon_businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade, role_id uuid not null,
  status text not null default 'active' check (status in ('invited','active','suspended')),
  joined_at timestamptz not null default now(), created_at timestamptz not null default now(), unique (business_id, user_id),
  foreign key (business_id, role_id) references krakon_business_roles(business_id, id) on delete restrict);
create table krakon_business_invitations (id uuid primary key default gen_random_uuid(),
  business_id uuid not null references krakon_businesses(id) on delete cascade, email text not null, role_id uuid not null,
  invited_by uuid not null references auth.users(id) on delete restrict, token_hash text not null unique,
  expires_at timestamptz not null, accepted_at timestamptz, created_at timestamptz not null default now(),
  foreign key (business_id, role_id) references krakon_business_roles(business_id, id) on delete restrict);
create table krakon_company_profiles (business_id uuid primary key references krakon_businesses(id) on delete cascade,
  trading_name text not null, legal_name text, contact_email text, default_currency char(3) not null, timezone text not null default 'UTC');
create table krakon_document_settings (business_id uuid primary key references krakon_businesses(id) on delete cascade);
create table krakon_tax_profiles (id uuid primary key default gen_random_uuid(), business_id uuid not null references krakon_businesses(id) on delete cascade);
create table krakon_payment_provider_accounts (id uuid primary key default gen_random_uuid(), business_id uuid not null references krakon_businesses(id) on delete cascade);
create table krakon_audit_events (id bigint generated always as identity primary key, business_id uuid not null references krakon_businesses(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null, event_type text not null, entity_type text not null,
  entity_id text, summary text not null, metadata jsonb not null default '{}', created_at timestamptz not null default now());
insert into krakon_permission_catalog (permission_key, category, description)
select k, 'existing', k from unnest(array['business.view','business.manage','members.view','members.manage','roles.manage',
  'pricing.view','pricing.manage_rates','pricing.override_booking','quotes.create','quotes.approve','invoices.view',
  'invoices.issue','payments.manage','finance.view_margin','jobs.view','jobs.manage','equipment.view','equipment.manage']) k;
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop; end $$;
