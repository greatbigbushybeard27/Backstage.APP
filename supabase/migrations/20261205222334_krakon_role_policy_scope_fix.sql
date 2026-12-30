-- Recovered from the KRAKON project, where it was already applied.
drop policy if exists krakon_role_permissions_manage_custom on public.krakon_role_permissions;
create policy krakon_role_permissions_manage_custom
on public.krakon_role_permissions for all to authenticated
using (
  krakon_has_permission(krakon_role_permissions.business_id, 'roles.manage')
  and exists (
    select 1 from public.krakon_business_roles r
    where r.id = krakon_role_permissions.role_id
      and r.business_id = krakon_role_permissions.business_id
      and r.is_system = false
  )
)
with check (
  krakon_has_permission(krakon_role_permissions.business_id, 'roles.manage')
  and exists (
    select 1 from public.krakon_business_roles r
    where r.id = krakon_role_permissions.role_id
      and r.business_id = krakon_role_permissions.business_id
      and r.is_system = false
  )
);
