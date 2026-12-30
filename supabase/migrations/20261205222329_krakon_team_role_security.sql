-- Recovered from the KRAKON project, where it was already applied.
drop policy if exists krakon_memberships_read_self on public.krakon_business_memberships;
create policy krakon_memberships_read_members
on public.krakon_business_memberships for select to authenticated
using (
  user_id = (select auth.uid())
  or krakon_has_permission(business_id, 'members.view')
  or krakon_has_permission(business_id, 'members.manage')
);

drop policy if exists krakon_role_permissions_manage on public.krakon_role_permissions;
create policy krakon_role_permissions_manage_custom
on public.krakon_role_permissions for all to authenticated
using (
  krakon_has_permission(business_id, 'roles.manage')
  and exists (
    select 1 from public.krakon_business_roles r
    where r.id = role_id and r.business_id = business_id and r.is_system = false
  )
)
with check (
  krakon_has_permission(business_id, 'roles.manage')
  and exists (
    select 1 from public.krakon_business_roles r
    where r.id = role_id and r.business_id = business_id and r.is_system = false
  )
);

drop policy if exists krakon_roles_manage on public.krakon_business_roles;
drop policy if exists krakon_roles_create_managed on public.krakon_business_roles;
create policy krakon_roles_manage_custom
on public.krakon_business_roles for all to authenticated
using (krakon_has_permission(business_id, 'roles.manage') and is_system = false)
with check (krakon_has_permission(business_id, 'roles.manage') and is_system = false);

create policy krakon_memberships_assign_managed
on public.krakon_business_memberships for update to authenticated
using (
  krakon_has_permission(business_id, 'members.manage')
  and exists (
    select 1 from public.krakon_business_roles target_role
    where target_role.id = role_id and target_role.business_id = business_id and target_role.role_key <> 'owner'
  )
)
with check (
  krakon_has_permission(business_id, 'members.manage')
  and exists (
    select 1 from public.krakon_business_roles target_role
    where target_role.id = role_id and target_role.business_id = business_id and target_role.role_key <> 'owner'
  )
);
