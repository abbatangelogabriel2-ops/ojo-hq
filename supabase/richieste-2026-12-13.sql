-- Richieste dalla pagina pubblica («Che cosa ti serve?») e limiti di invio.
-- Si può incollare più volte senza danni. Serve che lo schema di REGIA ci sia già.

-- 1. Le richieste: arrivano dalla pagina pubblica attraverso il server, le vede solo l'admin.
create table if not exists public.requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  business text check (char_length(business) <= 100),
  contact text not null check (char_length(contact) between 5 and 120),
  products text[] not null default '{}' check (cardinality(products) <= 8),
  message text check (char_length(message) <= 1500),
  wants_call boolean not null default false,
  slots jsonb not null default '[]'::jsonb check (octet_length(slots::text) < 600),
  status text not null default 'nuova' check (status in ('nuova','proposta','confermata','chiusa')),
  consent_at timestamptz not null default now(),
  notified boolean not null default false,
  client_id uuid references public.clients(id) on delete set null,
  event_id uuid references public.events(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists requests_created_idx on public.requests (created_at desc);

-- 2. Contatore generico: quante volte al giorno una stessa chiave può fare una cosa.
create table if not exists public.rate_limits (
  key text not null check (char_length(key) <= 80),
  day date not null,
  n int not null default 0,
  primary key (key, day)
);

-- 3. Accesso: solo l'admin dall'app; la pagina pubblica passa dal server.
grant select, insert, update, delete on public.requests, public.rate_limits to authenticated;
grant all on public.requests, public.rate_limits to service_role;
revoke all on public.requests, public.rate_limits from anon;
do $$
declare t text;
begin
  foreach t in array array['requests','rate_limits']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- 4. Conta un invio e dice se si è ancora dentro il tetto. La può chiamare solo il server.
create or replace function public.rate_hit(p_key text, p_max int)
returns boolean language plpgsql security definer set search_path = public as $$
declare c int; d date := (now() at time zone 'Europe/Rome')::date;
begin
  insert into public.rate_limits (key, day, n) values (left(p_key, 80), d, 1)
    on conflict (key, day) do update set n = public.rate_limits.n + 1 returning n into c;
  return c <= p_max;
end $$;
revoke all on function public.rate_hit(text, int) from public, anon, authenticated;
grant execute on function public.rate_hit(text, int) to service_role;
