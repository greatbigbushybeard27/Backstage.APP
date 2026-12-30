-- KRAKON Core operational records: customers, jobs, crew, timesheets, rota,
-- equipment, vehicles and tasks.
--
-- Applied to the KRAKON project on 30 December 2026. Test with supabase/tests/run.sh.
--
-- Conventions
--   * Primary key is (business_id, id). The app generates text ids offline.
--   * Commonly queried fields are columns; the rest of the record is `details`.
--   * Browsers cannot hard-delete. Setting deleted_at leaves a tombstone so
--     other devices learn about the deletion.
--   * `version` increases on every update. Clients update with
--     "where version = <last seen>" to detect conflicting edits.
--   * Links between records are not foreign keys, because existing browser data
--     can contain references to records that were since deleted.

-- 1. Permission keys -------------------------------------------------------
insert into public.krakon_permission_catalog (permission_key, category, description) values
  -- jobs.view/manage and equipment.view/manage already exist. "manage" covers
  -- create, edit and delete; the keys below allow narrower roles.
  ('jobs.edit','operations','Edit existing jobs without creating or deleting them'),
  ('equipment.edit','assets','Edit existing equipment without adding or deleting it'),
  ('equipment.stock','assets','Move and allocate stock'),
  ('vehicles.view','assets','View vehicles'),
  ('vehicles.manage','assets','Add, edit and delete vehicles'),
  ('crew.view','crew','View crew'),
  ('crew.manage','crew','Manage crew profiles'),
  ('crew.schedule','crew','Manage crew rota'),
  ('crew.availability.manage_own','crew','Manage own availability'),
  ('crew.hours.view_own','crew','View and enter own hours'),
  ('crew.hours.view_all','crew','View all crew hours'),
  ('crew.hours.approve','crew','Approve and edit crew timesheets'),
  ('crew.pay.view','crew','View pay and rates'),
  ('crew.pay.manage','crew','Manage pay and rates'),
  ('customers.view','operations','View customers'),
  ('customers.manage','operations','Manage customers')
on conflict (permission_key) do nothing;

-- New businesses get every catalog key for their owner automatically.
-- Existing owners need the new keys granted here.
insert into public.krakon_role_permissions (business_id, role_id, permission_key, granted)
select r.business_id, r.id, c.permission_key, true
from public.krakon_business_roles r
cross join public.krakon_permission_catalog c
where r.role_key = 'owner' and r.is_system
on conflict (role_id, permission_key) do nothing;

-- 2. Tables ----------------------------------------------------------------
create table public.krakon_customers (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  name text,
  customer_type text,
  email text,
  phone text,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);

create table public.krakon_jobs (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  name text,
  display_ref text,
  status text,
  progress text,
  start_date date,
  onsite_date date,
  end_date date,
  what3words text,
  customer_id text,
  av_sheet_id text,
  crew_ids text[],
  vehicle_ids text[],
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);

-- The app's legacy `jobs` list: the AV sheet belonging to a job.
create table public.krakon_job_av_sheets (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  name text,
  status text,
  progress text,
  start_date date,
  onsite_date date,
  end_date date,
  what3words text,
  crew_ids text[],
  vehicle_ids text[],
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);

create table public.krakon_crew_members (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  -- The sign-in account for this person, if they have one.
  user_id uuid references auth.users(id) on delete set null,
  name text,
  role text,
  staff_type text,
  -- Pay and personal details must go in their own, more restricted tables.
  details jsonb not null default '{}'
    check (jsonb_typeof(details) = 'object' and not details ?| array['wageSettings','personnel']),
  primary key (business_id, id),
  unique (business_id, user_id)
);

create table public.krakon_crew_private (
  business_id uuid not null,
  crew_id text not null,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, crew_id),
  foreign key (business_id, crew_id) references public.krakon_crew_members(business_id, id) on delete cascade
);

create table public.krakon_crew_pay (
  business_id uuid not null,
  crew_id text not null,
  standard_rate numeric check (standard_rate >= 0),
  enhanced1_rate numeric check (enhanced1_rate >= 0),
  enhanced2_rate numeric check (enhanced2_rate >= 0),
  tax_percent numeric check (tax_percent between 0 and 100),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, crew_id),
  foreign key (business_id, crew_id) references public.krakon_crew_members(business_id, id) on delete cascade
);

create table public.krakon_timesheets (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  crew_id text not null,
  work_date date,
  start_time text,
  finish_time text,
  minutes numeric check (minutes >= 0),
  rate_type text,
  status text not null default 'Draft',
  segments jsonb not null default '[]'
    check (jsonb_typeof(segments) = 'array' and not jsonb_path_exists(segments, '$[*].rateSnapshot')),
  details jsonb not null default '{}'
    check (jsonb_typeof(details) = 'object' and not details ?| array['rateSnapshot','segments']),
  primary key (business_id, id)
);

-- The hourly rates that applied when a timesheet was entered.
create table public.krakon_timesheet_pay (
  business_id uuid not null,
  timesheet_id text not null,
  rate_snapshot numeric check (rate_snapshot >= 0),
  -- One entry per timesheet segment, in the same order.
  segment_rates jsonb not null default '[]' check (jsonb_typeof(segment_rates) = 'array'),
  primary key (business_id, timesheet_id),
  foreign key (business_id, timesheet_id) references public.krakon_timesheets(business_id, id) on delete cascade
);

create table public.krakon_shifts (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  crew_id text not null,
  kind text,
  status text,
  start_date date,
  end_date date,
  request_id text,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);

create table public.krakon_shift_requests (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  title text,
  status text,
  start_date date,
  end_date date,
  job_id text,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);

create table public.krakon_tasks (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  title text,
  status text,
  due_date date,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);

-- One list for all stock. `kind` records which app list an item belongs to.
create table public.krakon_equipment (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  kind text not null check (kind in
    ('general','portaloo','furniture','power','pa_chillers','marquee','handling')),
  name text,
  asset text,
  category text,
  serial text,
  qr_code text,
  location text,
  status text,
  total_qty numeric check (total_qty >= 0),
  details jsonb not null default '{}'
    check (jsonb_typeof(details) = 'object' and not details ? 'allocations'),
  primary key (business_id, id)
);

create table public.krakon_equipment_allocations (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 500),
  equipment_id text not null,
  job_id text,
  source_type text,
  qty numeric check (qty >= 0),
  start_date date,
  end_date date,
  status text,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);

create table public.krakon_vehicles (
  business_id uuid not null references public.krakon_businesses(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  name text,
  registration text,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (business_id, id)
);

create index krakon_jobs_dates_idx on public.krakon_jobs (business_id, start_date);
create index krakon_timesheets_crew_idx on public.krakon_timesheets (business_id, crew_id, work_date);
create index krakon_shifts_crew_idx on public.krakon_shifts (business_id, crew_id, start_date);
create index krakon_allocations_equipment_idx on public.krakon_equipment_allocations (business_id, equipment_id);
create index krakon_allocations_job_idx on public.krakon_equipment_allocations (business_id, job_id);
create index krakon_crew_members_user_idx on public.krakon_crew_members (user_id);

-- 3. Trigger functions -----------------------------------------------------
-- Stamps bookkeeping columns, which the browser is never trusted to set, and
-- requires a delete permission (either trigger argument) to add or remove a
-- tombstone. People may delete their own rows where an update policy lets them.
create function public.krakon_stamp_record()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(new);
begin
  if tg_op = 'INSERT' then
    new.version := 1;
    new.created_at := now();
    new.deleted_at := null;
  else
    if (new.business_id is distinct from old.business_id)
       or (v_row->>'id') is distinct from (to_jsonb(old)->>'id') then
      raise exception 'A record cannot change id or business' using errcode = '42501';
    end if;
    if (new.deleted_at is null) <> (old.deleted_at is null)
       and auth.uid() is not null
       and not public.krakon_has_permission(new.business_id, tg_argv[0])
       and not public.krakon_has_permission(new.business_id, tg_argv[1])
       -- coalesce: no crew_id and no crew record must not count as a match
       and not coalesce((v_row->>'crew_id') = public.krakon_my_crew_id(new.business_id), false) then
      raise exception 'You do not have permission to delete this record' using errcode = '42501';
    end if;
    new.version := old.version + 1;
    new.created_at := old.created_at;
    if new.deleted_at is not null then
      new.deleted_at := coalesce(old.deleted_at, now());
    end if;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

-- Linking a crew record to a sign-in reveals that person's pay to the account,
-- so it needs member management, not just crew management.
create function public.krakon_guard_crew_link()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null
     and new.user_id is distinct from (case when tg_op = 'UPDATE' then old.user_id end)
     and not public.krakon_has_permission(new.business_id, 'members.manage') then
    raise exception 'Linking a sign-in to a crew member requires members.manage' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Rates are copied from crew_pay on the server, so workers cannot set their own.
create function public.krakon_snapshot_timesheet_pay()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  p public.krakon_crew_pay;
begin
  if tg_op = 'UPDATE'
     and new.segments = old.segments
     and new.rate_type is not distinct from old.rate_type
     and new.crew_id = old.crew_id then
    return null;
  end if;
  select * into p from public.krakon_crew_pay
  where business_id = new.business_id and crew_id = new.crew_id;

  insert into public.krakon_timesheet_pay (business_id, timesheet_id, rate_snapshot, segment_rates)
  values (
    new.business_id, new.id,
    coalesce(case new.rate_type when 'enhanced1' then p.enhanced1_rate
                                when 'enhanced2' then p.enhanced2_rate
                                else p.standard_rate end, 0),
    (select coalesce(jsonb_agg(coalesce(
              case s.value->>'rateType' when 'enhanced1' then p.enhanced1_rate
                                        when 'enhanced2' then p.enhanced2_rate
                                        else p.standard_rate end, 0) order by s.ordinality), '[]')
     from jsonb_array_elements(new.segments) with ordinality s))
  on conflict (business_id, timesheet_id) do update
    set rate_snapshot = excluded.rate_snapshot, segment_rates = excluded.segment_rates;
  return null;
end;
$$;

-- 4. Shared columns, triggers, grants and RLS ------------------------------
do $$
declare
  t record;
begin
  for t in select * from (values
    ('krakon_customers','customers.manage','customers.manage'),
    ('krakon_jobs','jobs.manage','jobs.manage'),
    ('krakon_job_av_sheets','jobs.manage','jobs.manage'),
    ('krakon_crew_members','crew.manage','crew.manage'),
    ('krakon_crew_private','crew.manage','crew.manage'),
    ('krakon_crew_pay','crew.pay.manage','crew.pay.manage'),
    ('krakon_timesheets','crew.hours.approve','crew.hours.approve'),
    ('krakon_timesheet_pay','crew.pay.manage','crew.pay.manage'),
    ('krakon_shifts','crew.schedule','crew.schedule'),
    ('krakon_shift_requests','crew.schedule','crew.schedule'),
    ('krakon_tasks','jobs.edit','jobs.manage'),
    ('krakon_equipment','equipment.manage','equipment.manage'),
    ('krakon_equipment_allocations','equipment.stock','equipment.manage'),
    ('krakon_vehicles','vehicles.manage','vehicles.manage')
  ) as v(name, delete_key, alternative_key)
  loop
    execute format('alter table public.%I
      add column version bigint not null default 1,
      add column created_at timestamptz not null default now(),
      add column updated_at timestamptz not null default now(),
      add column updated_by uuid,
      add column deleted_at timestamptz', t.name);
    execute format('create index on public.%I (business_id, updated_at)', t.name);
    execute format('create trigger stamp_record before insert or update on public.%I
      for each row execute function public.krakon_stamp_record(%L, %L)', t.name, t.delete_key, t.alternative_key);
    execute format('alter table public.%I enable row level security', t.name);
    -- Supabase grants everything on new tables by default. No DELETE grant.
    execute format('revoke all on public.%I from anon, authenticated, public', t.name);
    execute format('grant select, insert, update on public.%I to authenticated', t.name);
  end loop;
end;
$$;

-- The caller's own crew record in a business, if they are an active member.
create function public.krakon_my_crew_id(p_business_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select c.id
  from public.krakon_crew_members c
  join public.krakon_business_memberships m
    on m.business_id = c.business_id and m.user_id = c.user_id and m.status = 'active'
  where c.business_id = p_business_id
    and c.user_id = (select auth.uid())
    and c.deleted_at is null;
$$;

create function public.krakon_owns_timesheet(p_business_id uuid, p_timesheet_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.krakon_timesheets t
    where t.business_id = p_business_id and t.id = p_timesheet_id
      and t.crew_id = public.krakon_my_crew_id(p_business_id));
$$;

do $$
declare
  t record;
begin
  -- Simple tables: any one of the listed permissions allows the action.
  for t in select * from (values
    ('krakon_customers',array['customers.view','customers.manage'],array['customers.manage'],array['customers.manage']),
    ('krakon_jobs',array['jobs.view','jobs.manage'],array['jobs.manage'],array['jobs.manage','jobs.edit']),
    ('krakon_job_av_sheets',array['jobs.view','jobs.manage'],array['jobs.manage'],array['jobs.manage','jobs.edit']),
    ('krakon_tasks',array['jobs.view','jobs.manage'],array['jobs.manage','jobs.edit'],array['jobs.manage','jobs.edit']),
    ('krakon_vehicles',array['vehicles.view','vehicles.manage'],array['vehicles.manage'],array['vehicles.manage']),
    ('krakon_equipment',array['equipment.view','equipment.manage'],array['equipment.manage'],array['equipment.manage','equipment.edit','equipment.stock']),
    ('krakon_equipment_allocations',array['equipment.view','equipment.manage'],array['equipment.manage','equipment.stock'],array['equipment.manage','equipment.stock'])
  ) as v(name, view_keys, create_keys, edit_keys)
  loop
    execute format('create policy member_read on public.%I for select to authenticated using (%s)',
      t.name, (select string_agg(format('public.krakon_has_permission(business_id, %L)', k), ' or ') from unnest(t.view_keys) k));
    execute format('create policy member_create on public.%I for insert to authenticated with check (%s)',
      t.name, (select string_agg(format('public.krakon_has_permission(business_id, %L)', k), ' or ') from unnest(t.create_keys) k));
    execute format('create policy member_edit on public.%1$I for update to authenticated using (%2$s) with check (%2$s)',
      t.name, (select string_agg(format('public.krakon_has_permission(business_id, %L)', k), ' or ') from unnest(t.edit_keys) k));
  end loop;
end;
$$;

create trigger guard_crew_link before insert or update on public.krakon_crew_members
  for each row execute function public.krakon_guard_crew_link();
create trigger snapshot_pay after insert or update on public.krakon_timesheets
  for each row execute function public.krakon_snapshot_timesheet_pay();

-- 5. Policies with extra rules ---------------------------------------------
create policy member_read on public.krakon_crew_members for select to authenticated
  using (public.krakon_has_permission(business_id, 'crew.view')
      or id = public.krakon_my_crew_id(business_id));
create policy member_create on public.krakon_crew_members for insert to authenticated
  with check (public.krakon_has_permission(business_id, 'crew.manage'));
create policy member_edit on public.krakon_crew_members for update to authenticated
  using (public.krakon_has_permission(business_id, 'crew.manage'))
  with check (public.krakon_has_permission(business_id, 'crew.manage'));

create policy member_read on public.krakon_crew_private for select to authenticated
  using (public.krakon_has_permission(business_id, 'crew.manage')
      or crew_id = public.krakon_my_crew_id(business_id));
create policy member_create on public.krakon_crew_private for insert to authenticated
  with check (public.krakon_has_permission(business_id, 'crew.manage'));
create policy member_edit on public.krakon_crew_private for update to authenticated
  using (public.krakon_has_permission(business_id, 'crew.manage'))
  with check (public.krakon_has_permission(business_id, 'crew.manage'));

create policy member_read on public.krakon_crew_pay for select to authenticated
  using (public.krakon_has_permission(business_id, 'crew.pay.view')
      or public.krakon_has_permission(business_id, 'crew.pay.manage')
      or crew_id = public.krakon_my_crew_id(business_id));
create policy member_create on public.krakon_crew_pay for insert to authenticated
  with check (public.krakon_has_permission(business_id, 'crew.pay.manage'));
create policy member_edit on public.krakon_crew_pay for update to authenticated
  using (public.krakon_has_permission(business_id, 'crew.pay.manage'))
  with check (public.krakon_has_permission(business_id, 'crew.pay.manage'));

-- Workers enter their own hours but cannot approve them, or edit them once
-- they are anything other than Draft or Submitted.
create policy member_read on public.krakon_timesheets for select to authenticated
  using (public.krakon_has_permission(business_id, 'crew.hours.view_all')
      or public.krakon_has_permission(business_id, 'crew.hours.approve')
      or (crew_id = public.krakon_my_crew_id(business_id)
          and public.krakon_has_permission(business_id, 'crew.hours.view_own')));
create policy member_create on public.krakon_timesheets for insert to authenticated
  with check (public.krakon_has_permission(business_id, 'crew.hours.approve')
      or (crew_id = public.krakon_my_crew_id(business_id)
          and public.krakon_has_permission(business_id, 'crew.hours.view_own')
          and status in ('Draft','Submitted')));
create policy member_edit on public.krakon_timesheets for update to authenticated
  using (public.krakon_has_permission(business_id, 'crew.hours.approve')
      or (crew_id = public.krakon_my_crew_id(business_id)
          and public.krakon_has_permission(business_id, 'crew.hours.view_own')
          and status in ('Draft','Submitted')))
  with check (public.krakon_has_permission(business_id, 'crew.hours.approve')
      or (crew_id = public.krakon_my_crew_id(business_id)
          and public.krakon_has_permission(business_id, 'crew.hours.view_own')
          and status in ('Draft','Submitted')));

create policy member_read on public.krakon_timesheet_pay for select to authenticated
  using (public.krakon_has_permission(business_id, 'crew.pay.view')
      or public.krakon_has_permission(business_id, 'crew.pay.manage')
      or public.krakon_owns_timesheet(business_id, timesheet_id));
create policy member_create on public.krakon_timesheet_pay for insert to authenticated
  with check (public.krakon_has_permission(business_id, 'crew.pay.manage'));
create policy member_edit on public.krakon_timesheet_pay for update to authenticated
  using (public.krakon_has_permission(business_id, 'crew.pay.manage'))
  with check (public.krakon_has_permission(business_id, 'crew.pay.manage'));

-- Workers can record availability, but not give themselves a confirmed shift.
create policy member_read on public.krakon_shifts for select to authenticated
  using (public.krakon_has_permission(business_id, 'crew.schedule')
      or crew_id = public.krakon_my_crew_id(business_id));
create policy member_create on public.krakon_shifts for insert to authenticated
  with check (public.krakon_has_permission(business_id, 'crew.schedule')
      or (crew_id = public.krakon_my_crew_id(business_id)
          and public.krakon_has_permission(business_id, 'crew.availability.manage_own')
          and kind in ('Available','Unavailable')));
create policy member_edit on public.krakon_shifts for update to authenticated
  using (public.krakon_has_permission(business_id, 'crew.schedule')
      or (crew_id = public.krakon_my_crew_id(business_id)
          and public.krakon_has_permission(business_id, 'crew.availability.manage_own')
          and kind in ('Available','Unavailable')))
  with check (public.krakon_has_permission(business_id, 'crew.schedule')
      or (crew_id = public.krakon_my_crew_id(business_id)
          and public.krakon_has_permission(business_id, 'crew.availability.manage_own')
          and kind in ('Available','Unavailable')));

create policy member_read on public.krakon_shift_requests for select to authenticated
  using (public.krakon_has_permission(business_id, 'crew.schedule')
      or public.krakon_has_permission(business_id, 'crew.availability.manage_own'));
create policy member_create on public.krakon_shift_requests for insert to authenticated
  with check (public.krakon_has_permission(business_id, 'crew.schedule'));
create policy member_edit on public.krakon_shift_requests for update to authenticated
  using (public.krakon_has_permission(business_id, 'crew.schedule'))
  with check (public.krakon_has_permission(business_id, 'crew.schedule'));

-- 6. Function privileges ---------------------------------------------------
revoke all on function public.krakon_my_crew_id(uuid) from public, anon;
revoke all on function public.krakon_owns_timesheet(uuid, text) from public, anon;
grant execute on function public.krakon_my_crew_id(uuid) to authenticated;
grant execute on function public.krakon_owns_timesheet(uuid, text) to authenticated;
revoke all on function public.krakon_stamp_record() from public, anon, authenticated;
revoke all on function public.krakon_guard_crew_link() from public, anon, authenticated;
revoke all on function public.krakon_snapshot_timesheet_pay() from public, anon, authenticated;
