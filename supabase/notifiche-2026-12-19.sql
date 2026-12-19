-- Chiavi che solo il server conosce (per esempio quelle delle notifiche).
-- Nessun utente le può leggere: niente permessi, solo la chiave di servizio di Vercel.
create table if not exists public.server_secrets (
  key text primary key,
  value jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.server_secrets enable row level security;
revoke all on public.server_secrets from anon, authenticated;
grant all on public.server_secrets to service_role;
select 'fatto' as esito;
