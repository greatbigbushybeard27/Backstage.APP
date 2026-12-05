-- KRAKON business onboarding and permission foundation.
-- Applied to the KRAKON Supabase project as migration
-- business_onboarding_and_permission_policies.

create or replace function public.krakon_has_permission(p_business_id uuid, p_permission_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.krakon_business_memberships m
    join public.krakon_role_permissions rp
      on rp.business_id = m.business_id and rp.role_id = m.role_id
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and rp.permission_key = p_permission_key
      and rp.granted = true
  );
$$;

revoke all on function public.krakon_has_permission(uuid, text) from public;
grant execute on function public.krakon_has_permission(uuid, text) to authenticated;

create or replace function public.krakon_create_business(
  p_name text,
  p_registration_country char(2),
  p_default_currency char(3),
  p_timezone text default 'UTC',
  p_trading_name text default null,
  p_contact_email text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_business_id uuid;
  v_role_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_name is null or length(trim(p_name)) < 1 or length(trim(p_name)) > 160 then
    raise exception 'Business name must be between 1 and 160 characters';
  end if;
  if p_registration_country is null or p_registration_country !~ '^[A-Z]{2}$' then
    raise exception 'Country must be a two-letter ISO code';
  end if;
  if p_default_currency is null or p_default_currency !~ '^[A-Z]{3}$' then
    raise exception 'Currency must be a three-letter ISO 4217 code';
  end if;

  insert into public.krakon_businesses
    (name, registration_country, default_currency, timezone, created_by)
  values
    (trim(p_name), p_registration_country, p_default_currency,
     coalesce(nullif(trim(p_timezone), ''), 'UTC'), v_user_id)
  returning id into v_business_id;

  insert into public.krakon_business_roles (business_id, role_key, name, is_system)
  values (v_business_id, 'owner', 'Owner', true)
  returning id into v_role_id;

  insert into public.krakon_business_memberships (business_id, user_id, role_id, status)
  values (v_business_id, v_user_id, v_role_id, 'active');

  insert into public.krakon_role_permissions (business_id, role_id, permission_key, granted)
  select v_business_id, v_role_id, permission_key, true
  from public.krakon_permission_catalog
  on conflict (role_id, permission_key) do update set granted = excluded.granted;

  insert into public.krakon_company_profiles
    (business_id, trading_name, legal_name, default_currency, timezone, contact_email)
  values
    (v_business_id, coalesce(nullif(trim(p_trading_name), ''), trim(p_name)),
     trim(p_name), p_default_currency, coalesce(nullif(trim(p_timezone), ''), 'UTC'),
     nullif(trim(p_contact_email), ''));

  insert into public.krakon_document_settings (business_id) values (v_business_id);

  insert into public.krakon_audit_events
    (business_id, actor_user_id, event_type, entity_type, entity_id, summary)
  values
    (v_business_id, v_user_id, 'business.created', 'business', v_business_id::text,
     'Business created and initial owner access provisioned');

  return v_business_id;
end;
$$;

revoke all on function public.krakon_create_business(text, char, char, text, text, text) from public;
grant execute on function public.krakon_create_business(text, char, char, text, text, text) to authenticated;

-- Restrict company, tax, document and payment-provider settings by business permissions.
drop policy if exists company_profiles_member_access on public.krakon_company_profiles;
create policy company_profiles_member_access on public.krakon_company_profiles
for select to authenticated
using (public.krakon_has_permission(business_id, 'business.view')
    or public.krakon_has_permission(business_id, 'business.manage'));
create policy company_profiles_manage on public.krakon_company_profiles
for all to authenticated
using (public.krakon_has_permission(business_id, 'business.manage'))
with check (public.krakon_has_permission(business_id, 'business.manage'));

drop policy if exists document_settings_member_access on public.krakon_document_settings;
create policy document_settings_read on public.krakon_document_settings
for select to authenticated
using (public.krakon_has_permission(business_id, 'business.view')
    or public.krakon_has_permission(business_id, 'business.manage'));
create policy document_settings_manage on public.krakon_document_settings
for all to authenticated
using (public.krakon_has_permission(business_id, 'business.manage'))
with check (public.krakon_has_permission(business_id, 'business.manage'));

drop policy if exists tax_profiles_member_access on public.krakon_tax_profiles;
create policy tax_profiles_read on public.krakon_tax_profiles
for select to authenticated
using (public.krakon_has_permission(business_id, 'business.view')
    or public.krakon_has_permission(business_id, 'business.manage'));
create policy tax_profiles_manage on public.krakon_tax_profiles
for all to authenticated
using (public.krakon_has_permission(business_id, 'business.manage'))
with check (public.krakon_has_permission(business_id, 'business.manage'));

drop policy if exists payment_accounts_owner_access on public.krakon_payment_provider_accounts;
create policy payment_accounts_owner_access on public.krakon_payment_provider_accounts
for all to authenticated
using (public.krakon_has_permission(business_id, 'business.manage'))
with check (public.krakon_has_permission(business_id, 'business.manage'));

-- Consolidate overlapping tenant read policies.
drop policy if exists krakon_businesses_read_creator on public.krakon_businesses;
drop policy if exists krakon_businesses_read_members on public.krakon_businesses;
create policy krakon_businesses_read on public.krakon_businesses
for select to authenticated
using (created_by = (select auth.uid()) or exists (
  select 1 from public.krakon_business_memberships m
  where m.business_id = id and m.user_id = (select auth.uid()) and m.status = 'active'
));

drop policy if exists krakon_roles_read_creator on public.krakon_business_roles;
drop policy if exists krakon_roles_read_members on public.krakon_business_roles;
create policy krakon_roles_read on public.krakon_business_roles
for select to authenticated
using (
  exists (select 1 from public.krakon_businesses b
          where b.id = business_id and b.created_by = (select auth.uid()))
  or exists (select 1 from public.krakon_business_memberships m
             where m.business_id = krakon_business_roles.business_id
               and m.user_id = (select auth.uid()) and m.status = 'active')
);

drop policy if exists krakon_roles_manage_owners on public.krakon_business_roles;
drop policy if exists krakon_roles_bootstrap_owner on public.krakon_business_roles;
create policy krakon_roles_manage on public.krakon_business_roles
for all to authenticated
using (public.krakon_has_permission(business_id, 'roles.manage'))
with check (public.krakon_has_permission(business_id, 'roles.manage'));

drop policy if exists krakon_role_permissions_manage_owners on public.krakon_role_permissions;
drop policy if exists krakon_role_permissions_read_members on public.krakon_role_permissions;
create policy krakon_role_permissions_read on public.krakon_role_permissions
for select to authenticated
using (exists (
  select 1 from public.krakon_business_memberships m
  where m.business_id = krakon_role_permissions.business_id
    and m.user_id = (select auth.uid()) and m.status = 'active'
));
create policy krakon_role_permissions_manage on public.krakon_role_permissions
for all to authenticated
using (public.krakon_has_permission(business_id, 'roles.manage'))
with check (public.krakon_has_permission(business_id, 'roles.manage'));

drop policy if exists krakon_invitations_read_members on public.krakon_business_invitations;
drop policy if exists krakon_invitations_manage_owners on public.krakon_business_invitations;
create policy krakon_invitations_read on public.krakon_business_invitations
for select to authenticated
using (public.krakon_has_permission(business_id, 'members.view')
    or public.krakon_has_permission(business_id, 'members.manage'));
create policy krakon_invitations_manage on public.krakon_business_invitations
for all to authenticated
using (public.krakon_has_permission(business_id, 'members.manage'))
with check (public.krakon_has_permission(business_id, 'members.manage'));
