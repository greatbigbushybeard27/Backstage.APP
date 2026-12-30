-- Joining a business by link or QR code, default staff roles, accepting
-- shifts, and tables for the records the first Core migration left out.
-- Follows the conventions in 20261230141441_core_operational_records.sql.

-- 1. Permission key and default roles ----------------------------------------
insert into public.krakon_permission_catalog (permission_key, category, description) values
  ('expenses.claim_own','crew','Submit and view own expense claims')
on conflict (permission_key) do nothing;
insert into public.krakon_role_permissions (business_id, role_id, permission_key, granted)
select r.business_id, r.id, 'expenses.claim_own', true
from public.krakon_business_roles r where r.role_key = 'owner' and r.is_system
on conflict (role_id, permission_key) do nothing;

-- Editable starting points. Pay, finance and role management stay with the owner.
create function public.krakon_add_default_roles(p_business_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t record;
  v_role uuid;
begin
  for t in select * from (values
    ('manager','Manager',array['business.view','members.view','members.manage','jobs.view','jobs.edit','jobs.manage','equipment.view','equipment.edit',
      'equipment.manage','equipment.stock','vehicles.view','vehicles.manage','customers.view','customers.manage','crew.view','crew.manage','crew.schedule',
      'crew.hours.view_all','crew.hours.approve','crew.hours.view_own','crew.availability.manage_own','expenses.claim_own','pricing.view']),
    ('supervisor','Supervisor',array['jobs.view','jobs.edit','equipment.view','equipment.stock','vehicles.view','crew.view','crew.schedule',
      'crew.hours.view_own','crew.availability.manage_own','expenses.claim_own']),
    ('warehouse','Warehouse',array['jobs.view','equipment.view','equipment.edit','equipment.manage','equipment.stock','vehicles.view',
      'crew.hours.view_own','crew.availability.manage_own','expenses.claim_own']),
    ('driver','Driver',array['jobs.view','vehicles.view','crew.hours.view_own','crew.availability.manage_own','expenses.claim_own']),
    ('crew','Crew',array['jobs.view','crew.hours.view_own','crew.availability.manage_own','expenses.claim_own'])
  ) as v(role_key, name, keys)
  loop
    insert into public.krakon_business_roles (business_id, role_key, name, is_system)
    values (p_business_id, t.role_key, t.name, false)
    on conflict (business_id, role_key) do nothing returning id into v_role;
    -- A role that already exists keeps whatever the business chose.
    if v_role is not null then
      insert into public.krakon_role_permissions (business_id, role_id, permission_key, granted)
      select p_business_id, v_role, k, true from unnest(t.keys) k;
    end if;
  end loop;
end;
$$;
create function public.krakon_new_business_roles()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.krakon_add_default_roles(new.id);
  return null;
end;
$$;
create trigger add_default_roles after insert on public.krakon_businesses
  for each row execute function public.krakon_new_business_roles();
select public.krakon_add_default_roles(id) from public.krakon_businesses;

-- 2. Membership rules --------------------------------------------------------
alter table public.krakon_business_memberships add column if not exists display_name text;

-- Nobody may hand out access they do not have themselves.
create function public.krakon_can_grant_role(p_business_id uuid, p_role_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.krakon_has_permission(p_business_id, 'members.manage')
    and exists (select 1 from public.krakon_business_roles r
                where r.id = p_role_id and r.business_id = p_business_id and r.role_key <> 'owner')
    and not exists (select 1 from public.krakon_role_permissions rp
                    where rp.role_id = p_role_id and rp.business_id = p_business_id and rp.granted
                      and not public.krakon_has_permission(p_business_id, rp.permission_key));
$$;
-- The previous version of this policy read krakon_business_roles directly, whose
-- own policy reads memberships, so every membership update failed with
-- "infinite recursion detected in policy".
create function public.krakon_is_owner_role(p_role_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.krakon_business_roles where id = p_role_id and role_key = 'owner');
$$;
drop policy krakon_memberships_assign_managed on public.krakon_business_memberships;
create policy krakon_memberships_assign_managed on public.krakon_business_memberships for update to authenticated
  using (public.krakon_has_permission(business_id, 'members.manage') and not public.krakon_is_owner_role(role_id))
  with check (public.krakon_has_permission(business_id, 'members.manage') and not public.krakon_is_owner_role(role_id));

create function public.krakon_guard_membership()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if new.business_id <> old.business_id or new.user_id <> old.user_id then
    raise exception 'A membership cannot move to another person or business' using errcode = '42501';
  end if;
  if (new.role_id <> old.role_id or (new.status = 'active' and old.status <> 'active'))
     and not public.krakon_can_grant_role(new.business_id, new.role_id) then
    raise exception 'You cannot give someone more access than you have' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger guard_membership before update on public.krakon_business_memberships
  for each row execute function public.krakon_guard_membership();

-- The person accepting a personal invitation is linked to their crew record by
-- krakon_accept_invite, which switches this check off for its own transaction.
create or replace function public.krakon_guard_crew_link()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null
     and new.user_id is distinct from (case when tg_op = 'UPDATE' then old.user_id end)
     and coalesce(current_setting('krakon.accepting_invite', true), '') <> 'on'
     and not public.krakon_has_permission(new.business_id, 'members.manage') then
    raise exception 'Linking a sign-in to a crew member requires members.manage' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- 3. Invitations by link or QR code ------------------------------------------
-- crew_id set:  personal, works once, joins straight away as that crew member.
-- crew_id null: team link, works until it expires; each person needs approval.
create table public.krakon_invite_links (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  role_id uuid not null,
  crew_id text,
  token_hash text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  used_at timestamptz,
  foreign key (business_id, role_id) references public.krakon_business_roles(business_id, id) on delete cascade
);
create index on public.krakon_invite_links (business_id);
alter table public.krakon_invite_links enable row level security;
revoke all on public.krakon_invite_links from anon, authenticated, public;
grant select (id, business_id, role_id, crew_id, created_at, expires_at, revoked_at, used_at) on public.krakon_invite_links to authenticated;
grant update (revoked_at) on public.krakon_invite_links to authenticated;
create policy member_read on public.krakon_invite_links for select to authenticated
  using (public.krakon_has_permission(business_id, 'members.manage'));
create policy member_revoke on public.krakon_invite_links for update to authenticated
  using (public.krakon_has_permission(business_id, 'members.manage') and revoked_at is null)
  with check (public.krakon_has_permission(business_id, 'members.manage') and revoked_at is not null);

create function public.krakon_create_invite(p_business_id uuid, p_role_id uuid, p_crew_id text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  -- Only the hash is stored, so the database cannot reveal a working link.
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_expires timestamptz := now() + case when p_crew_id is null then interval '30 days' else interval '7 days' end;
  v_id uuid;
begin
  if not public.krakon_can_grant_role(p_business_id, p_role_id) then
    raise exception 'You cannot invite people to this role' using errcode = '42501';
  end if;
  if p_crew_id is not null then
    perform 1 from public.krakon_crew_members
      where business_id = p_business_id and id = p_crew_id and deleted_at is null and user_id is null;
    if not found then raise exception 'That crew member already has a login, or no longer exists' using errcode = 'P0001'; end if;
    -- A new personal link replaces the previous one.
    update public.krakon_invite_links set revoked_at = now()
      where business_id = p_business_id and crew_id = p_crew_id and used_at is null and revoked_at is null;
  end if;
  insert into public.krakon_invite_links (business_id, role_id, crew_id, token_hash, created_by, expires_at)
  values (p_business_id, p_role_id, p_crew_id, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), auth.uid(), v_expires)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'token', v_token, 'expires_at', v_expires);
end;
$$;

-- What the invited person sees before signing up. Null if the link is no good.
create function public.krakon_preview_invite(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('business', b.name, 'role', r.name, 'personal', i.crew_id is not null, 'name', c.name)
  from public.krakon_invite_links i
  join public.krakon_businesses b on b.id = i.business_id
  join public.krakon_business_roles r on r.id = i.role_id
  left join public.krakon_crew_members c on c.business_id = i.business_id and c.id = i.crew_id
  where i.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
    and i.revoked_at is null and i.used_at is null and i.expires_at > now();
$$;

create function public.krakon_accept_invite(p_token text, p_name text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  i public.krakon_invite_links;
  m public.krakon_business_memberships;
  v_email text;
  v_business text;
  v_status text;
begin
  if v_user is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into i from public.krakon_invite_links
    where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') for update;
  if not found then raise exception 'This invitation link is not valid' using errcode = 'P0001'; end if;
  select name into v_business from public.krakon_businesses where id = i.business_id;
  select * into m from public.krakon_business_memberships where business_id = i.business_id and user_id = v_user;
  if m.status = 'active' then
    return jsonb_build_object('status', 'active', 'business_id', i.business_id, 'business', v_business);
  elsif m.status = 'suspended' then
    raise exception 'Your access to this business was removed. Ask the owner to restore it.' using errcode = 'P0001';
  end if;
  if i.revoked_at is not null or i.used_at is not null or i.expires_at <= now() then
    -- Someone already waiting for approval keeps waiting.
    if m.status = 'invited' then
      return jsonb_build_object('status', 'waiting', 'business_id', i.business_id, 'business', v_business);
    end if;
    raise exception 'This invitation link has expired or was already used. Ask for a new one.' using errcode = 'P0001';
  end if;

  select email into v_email from auth.users where id = v_user;
  v_status := case when i.crew_id is null then 'invited' else 'active' end;
  delete from public.krakon_business_memberships where business_id = i.business_id and user_id = v_user;
  insert into public.krakon_business_memberships (business_id, user_id, member_email, display_name, role_id, status)
  values (i.business_id, v_user, v_email, left(nullif(trim(p_name), ''), 120), i.role_id, v_status);
  if i.crew_id is not null then
    perform set_config('krakon.accepting_invite', 'on', true);
    update public.krakon_crew_members set user_id = v_user
      where business_id = i.business_id and id = i.crew_id and deleted_at is null and user_id is null;
    if not found then raise exception 'This invitation is no longer valid. Ask for a new one.' using errcode = 'P0001'; end if;
    perform set_config('krakon.accepting_invite', '', true);
    update public.krakon_invite_links set used_at = now() where id = i.id;
  end if;
  return jsonb_build_object('status', case v_status when 'active' then 'active' else 'waiting' end,
    'business_id', i.business_id, 'business', v_business);
end;
$$;

-- Approves or declines someone waiting to join. Approving links them to the
-- crew record given, or creates one.
create function public.krakon_review_member(p_membership_id uuid, p_approve boolean, p_role_id uuid default null, p_crew_id text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.krakon_business_memberships;
begin
  select * into m from public.krakon_business_memberships where id = p_membership_id and status = 'invited' for update;
  if not found or not public.krakon_has_permission(m.business_id, 'members.manage') then
    raise exception 'That request is no longer waiting' using errcode = '42501';
  end if;
  if not p_approve then
    delete from public.krakon_business_memberships where id = m.id;
    return;
  end if;
  -- guard_membership checks that the caller may give out this role.
  update public.krakon_business_memberships
    set status = 'active', role_id = coalesce(p_role_id, m.role_id), joined_at = now() where id = m.id;
  if p_crew_id is not null then
    update public.krakon_crew_members set user_id = m.user_id
      where business_id = m.business_id and id = p_crew_id and deleted_at is null and user_id is null;
    if not found then raise exception 'That crew member already has a login' using errcode = 'P0001'; end if;
  elsif not exists (select 1 from public.krakon_crew_members where business_id = m.business_id and user_id = m.user_id) then
    insert into public.krakon_crew_members (business_id, id, user_id, name, role)
    values (m.business_id, 'user_' || replace(gen_random_uuid()::text, '-', ''), m.user_id,
      coalesce(m.display_name, split_part(m.member_email, '@', 1), 'New crew member'), 'crew');
  end if;
end;
$$;

-- 4. Accepting and withdrawing from offered shifts ---------------------------
-- Crew cannot edit the rota, so this runs with its own checks. Locking the
-- request stops two people taking the last place.
create function public.krakon_respond_shift(p_business_id uuid, p_request_id text, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_crew text := public.krakon_my_crew_id(p_business_id);
  v_name text;
  r public.krakon_shift_requests;
  v_apps jsonb;
  v_taken int;
  v_quota numeric;
  v_day date;
begin
  if v_crew is null or not public.krakon_has_permission(p_business_id, 'crew.availability.manage_own') then
    raise exception 'Your login is not linked to a crew profile' using errcode = '42501';
  end if;
  -- One answer at a time per person, so they cannot double-book themselves.
  select name into v_name from public.krakon_crew_members where business_id = p_business_id and id = v_crew for update;
  select * into r from public.krakon_shift_requests
    where business_id = p_business_id and id = p_request_id and deleted_at is null for update;
  if not found then raise exception 'This shift is no longer available' using errcode = 'P0001'; end if;
  v_apps := case when jsonb_typeof(r.details->'applications') = 'array' then r.details->'applications' else '[]' end;
  v_quota := case when r.details->>'requestType' = 'quota' and jsonb_typeof(r.details->'quota') = 'number' then (r.details->>'quota')::numeric end;

  if p_accept then
    if coalesce(r.details->>'requestType', '') not in ('quota','open') then
      raise exception 'This shift needs to be confirmed by a manager' using errcode = 'P0001'; end if;
    if r.status is distinct from 'Open' then raise exception 'This shift is no longer open' using errcode = 'P0001'; end if;
    if r.start_date is null or r.end_date is null or r.end_date < r.start_date or r.end_date > r.start_date + 366 then
      raise exception 'This shift has no valid dates' using errcode = 'P0001'; end if;
    if exists (select 1 from jsonb_array_elements(v_apps) a where a->>'userId' = v_crew and a->>'status' = 'Accepted') then
      raise exception 'You have already accepted this shift' using errcode = 'P0001'; end if;
    select count(*) into v_taken from jsonb_array_elements(v_apps) a where a->>'status' = 'Accepted';
    if v_taken >= v_quota then raise exception 'This shift is already full' using errcode = 'P0001'; end if;
    if exists (select 1 from public.krakon_shifts s
        where s.business_id = p_business_id and s.crew_id = v_crew and s.deleted_at is null
          and s.start_date <= r.end_date and s.end_date >= r.start_date
          and (s.kind in ('Holiday','Unavailable','Day Off')
            or (s.kind = 'Shift' and lower(coalesce(s.status, '')) not in ('declined','withdrawn','cancelled','canceled','rejected')))) then
      raise exception 'You are unavailable or already booked on one of these days' using errcode = 'P0001'; end if;
    v_apps := v_apps || jsonb_build_object('id', 'acc_' || replace(gen_random_uuid()::text, '-', ''), 'userId', v_crew, 'name', v_name,
      'role', 'General Crew', 'status', 'Accepted', 'appliedAt', now());
    for v_day in select generate_series(r.start_date, r.end_date, interval '1 day')::date loop
      insert into public.krakon_shifts (business_id, id, crew_id, kind, status, start_date, end_date, request_id, details)
      values (p_business_id, 'shift_' || replace(gen_random_uuid()::text, '-', ''), v_crew, 'Shift', 'Accepted', v_day, v_day, r.id,
        jsonb_build_object('confirmed', true, 'note', coalesce(r.title, '')));
    end loop;
    if v_taken + 1 >= v_quota then r.status := 'Full'; end if;
  else
    if not exists (select 1 from jsonb_array_elements(v_apps) a where a->>'userId' = v_crew and a->>'status' = 'Accepted') then
      raise exception 'You have not accepted this shift' using errcode = 'P0001'; end if;
    select jsonb_agg(case when a.value->>'userId' = v_crew and a.value->>'status' = 'Accepted'
      then a.value || '{"status":"Withdrawn"}' else a.value end order by a.ordinality)
      into v_apps from jsonb_array_elements(v_apps) with ordinality a;
    update public.krakon_shifts set deleted_at = now()
      where business_id = p_business_id and crew_id = v_crew and request_id = r.id and deleted_at is null;
    if r.status = 'Full' then r.status := 'Open'; end if;
  end if;
  update public.krakon_shift_requests set status = r.status, details = details || jsonb_build_object('applications', v_apps)
    where business_id = p_business_id and id = r.id;
end;
$$;

-- 5. Remaining records -------------------------------------------------------
create table public.krakon_portaloo_jobs (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  name text, display_ref text, status text, start_date date, end_date date, next_service_date date,
  what3words text, crew_ids text[], vehicle_ids text[],
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);
create table public.krakon_marquee_jobs (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  name text, status text, progress text, start_date date, end_date date,
  what3words text, crew_ids text[], vehicle_ids text[],
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);
create table public.krakon_dry_hires (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  customer_name text, status text, collection_date date, return_date date,
  hire_charge numeric check (hire_charge >= 0), deposit numeric check (deposit >= 0),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);
create table public.krakon_vehicle_hires (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  vehicle_id text, customer_name text, customer_id text, status text, start_date date, end_date date,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);
create table public.krakon_vehicle_maintenance (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  vehicle_id text, work_type text, status text, work_date date, cost numeric check (cost >= 0),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);
create table public.krakon_vehicle_defects (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  vehicle_id text, priority text, status text,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);
create table public.krakon_expense_claims (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  crew_id text not null,
  status text not null default 'Pending',
  purchase_date date, amount numeric check (amount >= 0), currency text, job_id text,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);
create table public.krakon_rota_notes (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  crew_id text not null, note_date date, note text,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);
create table public.krakon_rates (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  name text, category text, unit text, vat_code text,
  day_rate numeric check (day_rate >= 0), week_rate numeric check (week_rate >= 0), weekend_rate numeric check (weekend_rate >= 0),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);
-- 'pricing': VAT, currency and rate categories. 'lists': the business's own category lists.
create table public.krakon_app_settings (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (id in ('pricing','lists')),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);
create index on public.krakon_expense_claims (business_id, crew_id);
create index on public.krakon_rota_notes (business_id, crew_id);

do $$
declare
  t record;
  can constant text := 'public.krakon_has_permission(business_id, %L)';
begin
  -- Empty key lists mean the policies are written out below.
  for t in select * from (values
    ('krakon_portaloo_jobs','jobs.manage',array['jobs.view','jobs.manage'],array['jobs.manage'],array['jobs.manage','jobs.edit']),
    ('krakon_marquee_jobs','jobs.manage',array['jobs.view','jobs.manage'],array['jobs.manage'],array['jobs.manage','jobs.edit']),
    ('krakon_dry_hires','equipment.manage',array['equipment.view','equipment.manage'],array['equipment.manage','equipment.stock'],array['equipment.manage','equipment.stock']),
    ('krakon_vehicle_hires','vehicles.manage',array['vehicles.view','vehicles.manage'],array['vehicles.manage'],array['vehicles.manage']),
    ('krakon_vehicle_maintenance','vehicles.manage',array['vehicles.view','vehicles.manage'],array['vehicles.manage'],array['vehicles.manage']),
    ('krakon_vehicle_defects','vehicles.manage',array['vehicles.view','vehicles.manage'],array['vehicles.manage'],array['vehicles.manage']),
    ('krakon_rates','pricing.manage_rates',array['pricing.view','pricing.manage_rates'],array['pricing.manage_rates'],array['pricing.manage_rates']),
    ('krakon_expense_claims','payments.manage',null,null,null),
    ('krakon_rota_notes','crew.schedule',null,null,null),
    ('krakon_app_settings','business.manage',null,null,null)
  ) as v(name, delete_key, view_keys, create_keys, edit_keys)
  loop
    execute format('alter table public.%I
      add column version bigint not null default 1,
      add column created_at timestamptz not null default now(),
      add column updated_at timestamptz not null default now(),
      add column updated_by uuid,
      add column deleted_at timestamptz', t.name);
    execute format('create index on public.%I (business_id, updated_at)', t.name);
    execute format('create trigger stamp_record before insert or update on public.%I
      for each row execute function public.krakon_stamp_record(%L, %L)', t.name, t.delete_key, t.delete_key);
    execute format('alter table public.%I enable row level security', t.name);
    execute format('revoke all on public.%I from anon, authenticated, public', t.name);
    execute format('grant select, insert, update on public.%I to authenticated', t.name);
    if t.view_keys is not null then
      execute format('create policy member_read on public.%I for select to authenticated using (%s)',
        t.name, (select string_agg(format(can, k), ' or ') from unnest(t.view_keys) k));
      execute format('create policy member_create on public.%I for insert to authenticated with check (%s)',
        t.name, (select string_agg(format(can, k), ' or ') from unnest(t.create_keys) k));
      execute format('create policy member_edit on public.%1$I for update to authenticated using (%2$s) with check (%2$s)',
        t.name, (select string_agg(format(can, k), ' or ') from unnest(t.edit_keys) k));
    end if;
  end loop;
end;
$$;

-- People submit their own claims, but cannot approve them or change them afterwards.
create policy member_read on public.krakon_expense_claims for select to authenticated
  using (public.krakon_has_permission(business_id, 'payments.manage')
      or public.krakon_has_permission(business_id, 'finance.view_margin')
      or (crew_id = public.krakon_my_crew_id(business_id) and public.krakon_has_permission(business_id, 'expenses.claim_own')));
create policy member_create on public.krakon_expense_claims for insert to authenticated
  with check (public.krakon_has_permission(business_id, 'payments.manage')
      or (crew_id = public.krakon_my_crew_id(business_id) and public.krakon_has_permission(business_id, 'expenses.claim_own') and status = 'Pending'));
create policy member_edit on public.krakon_expense_claims for update to authenticated
  using (public.krakon_has_permission(business_id, 'payments.manage')
      or (crew_id = public.krakon_my_crew_id(business_id) and public.krakon_has_permission(business_id, 'expenses.claim_own') and status = 'Pending'))
  with check (public.krakon_has_permission(business_id, 'payments.manage')
      or (crew_id = public.krakon_my_crew_id(business_id) and public.krakon_has_permission(business_id, 'expenses.claim_own') and status = 'Pending'));

create policy member_read on public.krakon_rota_notes for select to authenticated
  using (public.krakon_has_permission(business_id, 'crew.schedule') or crew_id = public.krakon_my_crew_id(business_id));
create policy member_create on public.krakon_rota_notes for insert to authenticated
  with check (public.krakon_has_permission(business_id, 'crew.schedule')
      or (crew_id = public.krakon_my_crew_id(business_id) and public.krakon_has_permission(business_id, 'crew.availability.manage_own')));
create policy member_edit on public.krakon_rota_notes for update to authenticated
  using (public.krakon_has_permission(business_id, 'crew.schedule')
      or (crew_id = public.krakon_my_crew_id(business_id) and public.krakon_has_permission(business_id, 'crew.availability.manage_own')))
  with check (public.krakon_has_permission(business_id, 'crew.schedule')
      or (crew_id = public.krakon_my_crew_id(business_id) and public.krakon_has_permission(business_id, 'crew.availability.manage_own')));

create policy member_read on public.krakon_app_settings for select to authenticated
  using (case id when 'pricing' then public.krakon_has_permission(business_id, 'pricing.view') or public.krakon_has_permission(business_id, 'pricing.manage_rates')
    else public.krakon_has_permission(business_id, 'equipment.view') or public.krakon_has_permission(business_id, 'jobs.view') end);
create policy member_create on public.krakon_app_settings for insert to authenticated
  with check (public.krakon_has_permission(business_id, case id when 'pricing' then 'pricing.manage_rates' else 'equipment.manage' end));
create policy member_edit on public.krakon_app_settings for update to authenticated
  using (public.krakon_has_permission(business_id, case id when 'pricing' then 'pricing.manage_rates' else 'equipment.manage' end))
  with check (public.krakon_has_permission(business_id, case id when 'pricing' then 'pricing.manage_rates' else 'equipment.manage' end));

-- 6. Function privileges -----------------------------------------------------
revoke all on function public.krakon_add_default_roles(uuid) from public, anon, authenticated;
revoke all on function public.krakon_new_business_roles() from public, anon, authenticated;
revoke all on function public.krakon_guard_membership() from public, anon, authenticated;
revoke all on function public.krakon_can_grant_role(uuid, uuid) from public, anon;
revoke all on function public.krakon_create_invite(uuid, uuid, text) from public, anon;
revoke all on function public.krakon_accept_invite(text, text) from public, anon;
revoke all on function public.krakon_review_member(uuid, boolean, uuid, text) from public, anon;
revoke all on function public.krakon_respond_shift(uuid, text, boolean) from public, anon;
revoke all on function public.krakon_preview_invite(text) from public;
revoke all on function public.krakon_is_owner_role(uuid) from public, anon;
grant execute on function public.krakon_is_owner_role(uuid) to authenticated;
grant execute on function public.krakon_can_grant_role(uuid, uuid) to authenticated;
grant execute on function public.krakon_create_invite(uuid, uuid, text) to authenticated;
grant execute on function public.krakon_accept_invite(text, text) to authenticated;
grant execute on function public.krakon_review_member(uuid, boolean, uuid, text) to authenticated;
grant execute on function public.krakon_respond_shift(uuid, text, boolean) to authenticated;
grant execute on function public.krakon_preview_invite(text) to anon, authenticated;
