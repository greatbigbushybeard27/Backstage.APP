-- Recovered from the KRAKON project, where it was already applied.
drop policy if exists krakon_businesses_read on public.krakon_businesses;
create policy krakon_businesses_read
on public.krakon_businesses
for select to authenticated
using (
  created_by = (select auth.uid())
  or exists (
    select 1 from public.krakon_business_memberships m
    where m.business_id = krakon_businesses.id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  )
);

drop policy if exists krakon_businesses_update_members on public.krakon_businesses;
create policy krakon_businesses_update_owner
on public.krakon_businesses
for update to authenticated
using (public.krakon_has_permission(id, 'business.manage'))
with check (public.krakon_has_permission(id, 'business.manage'));

create index if not exists krakon_memberships_user_business_active_idx
on public.krakon_business_memberships(user_id, business_id)
where status = 'active';

create index if not exists krakon_memberships_business_user_active_idx
on public.krakon_business_memberships(business_id, user_id)
where status = 'active';
