-- Recovered from the KRAKON project, where it was already applied.
alter table public.krakon_business_memberships add column if not exists member_email text;
create index if not exists krakon_memberships_email_lookup_idx on public.krakon_business_memberships (business_id, lower(member_email));
