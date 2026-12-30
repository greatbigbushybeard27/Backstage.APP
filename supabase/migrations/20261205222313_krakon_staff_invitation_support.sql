-- Recovered from the KRAKON project, where it was already applied.
alter table public.krakon_business_invitations
  add column if not exists invited_user_id uuid references auth.users(id) on delete cascade;
create index if not exists krakon_invitations_pending_email_idx
  on public.krakon_business_invitations (lower(email), expires_at)
  where accepted_at is null;
create index if not exists krakon_memberships_business_status_idx
  on public.krakon_business_memberships (business_id, status);
