-- Short-lived, single-use permission for the send-auth-email hook. Stores a keyed hash, never the address.
create table public.bingo_email_approvals (
  email_hash text primary key,
  expires_at timestamptz not null
);

alter table public.bingo_email_approvals enable row level security;
revoke all on public.bingo_email_approvals from public, anon, authenticated;
grant select, insert, update, delete on public.bingo_email_approvals to service_role;
