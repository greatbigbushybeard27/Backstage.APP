-- TEST ONLY. Never run against a real project.
-- Stand-in for Supabase's auth schema and for the KRAKON base tables, whose
-- original migration is not in this repository. Columns are inferred from
-- krakon.html and the 5 December migrations. Replace with a real schema dump
-- when one is available.
create role anon nologin;
create role authenticated nologin;
create schema auth;
grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

create table krakon_businesses (id uuid primary key default gen_random_uuid(), name text not null,
  registration_country char(2), default_currency char(3), timezone text, created_by uuid, created_at timestamptz default now());
create table krakon_permission_catalog (permission_key text primary key, category text not null, description text not null);
create table krakon_business_roles (id uuid primary key default gen_random_uuid(),
  business_id uuid references krakon_businesses(id), role_key text, name text, is_system boolean default false);
create table krakon_role_permissions (business_id uuid, role_id uuid references krakon_business_roles(id),
  permission_key text references krakon_permission_catalog(permission_key), granted boolean, primary key (role_id, permission_key));
create table krakon_business_memberships (id uuid primary key default gen_random_uuid(), business_id uuid, user_id uuid,
  member_email text, role_id uuid, status text, created_at timestamptz default now());
create table krakon_business_invitations (id uuid primary key default gen_random_uuid(), business_id uuid);
create table krakon_company_profiles (business_id uuid primary key, trading_name text, legal_name text,
  default_currency char(3), timezone text, contact_email text);
create table krakon_document_settings (business_id uuid primary key);
create table krakon_tax_profiles (id uuid primary key default gen_random_uuid(), business_id uuid);
create table krakon_payment_provider_accounts (id uuid primary key default gen_random_uuid(), business_id uuid);
create table krakon_audit_events (id bigint generated always as identity, business_id uuid, actor_user_id uuid,
  event_type text, entity_type text, entity_id text, summary text);
insert into krakon_permission_catalog values
  ('business.view','business','x'),('business.manage','business','x'),('roles.manage','team','x'),
  ('members.view','team','x'),('members.manage','team','x');
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop; end $$;
