-- Recovered from the KRAKON project, where it was already applied.
drop policy if exists krakon_memberships_assign_managed on public.krakon_business_memberships;
create policy krakon_memberships_assign_managed
on public.krakon_business_memberships for update to authenticated
using (
  krakon_has_permission(krakon_business_memberships.business_id, 'members.manage')
  and exists (
    select 1 from public.krakon_business_roles target_role
    where target_role.id = krakon_business_memberships.role_id
      and target_role.business_id = krakon_business_memberships.business_id
      and target_role.role_key <> 'owner'
  )
)
with check (
  krakon_has_permission(krakon_business_memberships.business_id, 'members.manage')
  and exists (
    select 1 from public.krakon_business_roles target_role
    where target_role.id = krakon_business_memberships.role_id
      and target_role.business_id = krakon_business_memberships.business_id
      and target_role.role_key <> 'owner'
  )
);
