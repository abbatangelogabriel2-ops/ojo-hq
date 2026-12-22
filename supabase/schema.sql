-- REGIA + RADAR: schema completo per Supabase.
-- Si incolla tutto in SQL Editor e si preme Run. Si può rilanciare senza danni.

create extension if not exists pgcrypto;

-- ───────── Profili e ruoli ─────────
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  role text not null default 'in_attesa' check (role in ('admin','collab','in_attesa')),
  created_at timestamptz not null default now()
);
-- Per chi aveva già installato la versione precedente: aggiorna i ruoli ammessi.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','collab','in_attesa'));
alter table public.profiles alter column role set default 'in_attesa';

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin','collab'));
$$;

-- Inviti: le email che possono diventare collaboratori. Li vede e li cambia solo l'admin.
create table if not exists public.invites (
  email text primary key check (email = lower(email) and length(email) between 3 and 254),
  created_at timestamptz not null default now()
);

-- Account nuovo: admin solo il primissimo (Gabriel), collaboratore solo se invitato, altrimenti in attesa (non vede niente).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text;
begin
  if not exists (select 1 from public.profiles) then
    r := 'admin';
  elsif exists (select 1 from public.invites i where i.email = lower(new.email)) then
    r := 'collab';
  else
    r := 'in_attesa';
  end if;
  insert into public.profiles (id, name, role)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)), 80), r)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────── REGIA ─────────
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  business text,
  stage text not null default 'contattato'
    check (stage in ('contattato','preventivo','chiuso','attivo','perso')),
  phone text, email text, instagram text,
  monthly_value numeric(10,2),
  next_step text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  place text,
  client_id uuid references public.clients(id) on delete set null,
  kind text not null default 'appuntamento' check (kind in ('appuntamento','riprese','consegna','chiamata','altro')),
  notes text,
  reminded boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  kind text not null check (kind in ('entrata','spesa')),
  amount numeric(10,2) not null check (amount >= 0),
  activity text not null default 'Studio',
  category text,
  note text,
  client_id uuid references public.clients(id) on delete set null,
  source text not null default 'manuale',
  external_id text unique,
  created_at timestamptz not null default now()
);

create table if not exists public.recurring (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('entrata','spesa')),
  amount numeric(10,2) not null,
  activity text not null default 'Studio',
  note text not null,
  day_of_month int not null check (day_of_month between 1 and 28),
  client_id uuid references public.clients(id) on delete set null,
  active boolean not null default true,
  last_run date
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  status text not null default 'idea' check (status in ('idea','da_fare','in_corso','consegnato')),
  kind text not null default 'lavoro' check (kind in ('lavoro','post','reel','carosello','storia')),
  channel text,
  due date,
  publish_at timestamptz,
  client_id uuid references public.clients(id) on delete set null,
  source text not null default 'manuale',
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  month text not null,             -- '2026-12'
  title text not null,
  target numeric not null default 1,
  current numeric not null default 0,
  unit text
);

create table if not exists public.credits (
  id uuid primary key default gen_random_uuid(),
  tool text not null unique,
  balance numeric not null default 0,
  monthly numeric,
  renew_day int,
  low_at numeric,
  cost_eur numeric(10,2),
  updated_at timestamptz not null default now()
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  number text,
  client_id uuid references public.clients(id) on delete set null,
  date date not null default current_date,
  description text not null,
  amount numeric(10,2) not null,
  status text not null default 'bozza' check (status in ('bozza','al_commercialista','emessa','pagata')),
  due date,
  notes text
);

create table if not exists public.social_stats (
  account text not null,
  date date not null,
  followers int, reach int, views int, interactions int,
  primary key (account, date)
);

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  app text not null default 'regia',
  subscription jsonb not null,
  created_at timestamptz not null default now()
);

-- ───────── RADAR ─────────
create table if not exists public.radar_reports (
  date date primary key,
  headline text,
  summary text,
  sources jsonb not null default '[]',
  raw jsonb,
  cost_eur numeric(10,3),
  created_at timestamptz not null default now()
);

create table if not exists public.trends (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  niche text not null check (niche in ('ai_creator','attivita_locali','meme_magliette','marketing')),
  title text not null,
  why text,
  how_to_use text,
  heat int not null default 50 check (heat between 0 and 100),
  region text default 'IT',
  links jsonb not null default '[]',
  vote int check (vote in (-1,1)),
  created_at timestamptz not null default now()
);

create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  client_id uuid references public.clients(id) on delete set null,
  for_whom text,
  title text not null,
  hook text,
  format text,
  script text,
  trend_id uuid references public.trends(id) on delete set null,
  vote int check (vote in (-1,1)),
  sent_to_regia boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  title text not null,
  body text not null,
  method_update text,
  method_status text default 'proposto' check (method_status in ('proposto','accettato','scartato')),
  vote int check (vote in (-1,1))
);

create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  niche text,
  title text not null,
  body text,
  links jsonb not null default '[]',
  seen boolean not null default false
);

create table if not exists public.watch_accounts (
  id uuid primary key default gen_random_uuid(),
  platform text not null,
  handle text not null,
  niche text,
  why text,
  found_by text not null default 'radar',
  unique (platform, handle)
);

create table if not exists public.settings (
  key text primary key,
  value jsonb not null
);

-- ───────── Agenti (clienti e squadra interna) ─────────
-- 1. Gli agenti dei clienti: uno per attività. Le informazioni dell'attività stanno in "config".
create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  name text not null check (char_length(name) between 2 and 80),
  active boolean not null default false,
  config jsonb not null default '{}'::jsonb check (octet_length(config::text) < 40000),
  daily_limit int not null default 150 check (daily_limit between 1 and 5000),
  client_id uuid references public.clients(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. I messaggi lasciati dalle persone che vogliono essere ricontattate.
create table if not exists public.agent_leads (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents(id) on delete cascade,
  name text check (char_length(name) <= 80),
  contact text check (char_length(contact) <= 120),
  message text not null check (char_length(message) <= 800),
  handled boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists agent_leads_agent_idx on public.agent_leads (agent_id, created_at desc);

-- 3. Il contatore dei messaggi: per giorno, per agente e per visitatore (un codice, mai l'indirizzo vero).
create table if not exists public.agent_usage (
  agent_id uuid not null references public.agents(id) on delete cascade,
  day date not null,
  bucket text not null check (char_length(bucket) <= 40),
  n int not null default 0,
  primary key (agent_id, day, bucket)
);

-- 4. I rapporti della squadra interna.
create table if not exists public.agent_reports (
  id uuid primary key default gen_random_uuid(),
  agent text not null check (agent in ('regista','venditore','contabile','analista','custode')),
  day date not null default current_date,
  title text not null check (char_length(title) <= 200),
  body text not null check (char_length(body) <= 6000),
  level text not null default 'ok' check (level in ('ok','attenzione')),
  created_at timestamptz not null default now()
);
create index if not exists agent_reports_day_idx on public.agent_reports (created_at desc);

-- ───────── Richieste dalla pagina pubblica ─────────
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

create index if not exists events_start_idx on public.events (starts_at);
create index if not exists tx_date_idx on public.transactions (date);
create index if not exists trends_date_idx on public.trends (date);
create index if not exists ideas_date_idx on public.ideas (date);

-- ───────── Accesso alle tabelle (i progetti nuovi non lo danno più da soli) ─────────
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
revoke all on all tables in schema public from anon;
revoke execute on function public.is_admin(), public.is_member() from public, anon;
-- La funzione che prepara un account nuovo parte da sola: nessuno la chiama da fuori.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.is_admin(), public.is_member() to authenticated, service_role;

-- ───────── Sicurezza (RLS) ─────────
-- Admin: tutto. Collaboratori (tua madre): solo clienti e agenda. Chi è «in attesa»: niente.
do $$
declare t text;
begin
  foreach t in array array['profiles','clients','events','transactions','recurring','tasks','goals','credits','invoices',
    'social_stats','push_subscriptions','radar_reports','trends','ideas','lessons','alerts','watch_accounts','settings','invites','agents','agent_leads','agent_usage','agent_reports','requests','rate_limits']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

drop policy if exists member_rw on public.clients;
create policy member_rw on public.clients for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists member_rw on public.events;
create policy member_rw on public.events for all to authenticated using (public.is_member()) with check (public.is_member());
-- Chi collabora legge le richieste, senza poterle cambiare.
drop policy if exists member_read on public.requests;
create policy member_read on public.requests for select to authenticated using (public.is_member());

-- Corsi e aggiornamenti: li leggono admin e collaboratori, li scrive solo l'admin.
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 120),
  url text check (url is null or (url ~* '^https://' and char_length(url) <= 500)),
  area text not null default 'Altro' check (char_length(area) <= 40),
  kind text not null default 'video' check (kind in ('video','lezione','aggiornamento')),
  lang text not null default 'it' check (lang in ('it','en')),
  minutes int check (minutes is null or minutes between 1 and 600),
  body text check (body is null or char_length(body) <= 4000),
  position int not null default 0,
  publish_at date,
  created_at timestamptz not null default now()
);
alter table public.courses enable row level security;
grant select, insert, update, delete on public.courses to authenticated;
grant all on public.courses to service_role;
drop policy if exists admin_all on public.courses;
create policy admin_all on public.courses for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists member_read on public.courses;
create policy member_read on public.courses for select to authenticated using (public.is_member());

-- Registro dell'assistente: ogni domanda e risposta, da rileggere in REGIA. Lo legge solo l'admin.
create table if not exists public.assistant_log (
  id uuid primary key default gen_random_uuid(),
  convo uuid not null,
  user_id uuid not null,
  name text check (char_length(name) <= 40),
  question text not null check (char_length(question) <= 1500),
  answer text not null check (char_length(answer) <= 8000),
  created_at timestamptz not null default now()
);
create index if not exists assistant_log_created_idx on public.assistant_log (created_at desc);
alter table public.assistant_log enable row level security;
grant select, delete on public.assistant_log to authenticated;
grant all on public.assistant_log to service_role;
drop policy if exists admin_read on public.assistant_log;
create policy admin_read on public.assistant_log for select to authenticated using (public.is_admin());
drop policy if exists admin_delete on public.assistant_log;
create policy admin_delete on public.assistant_log for delete to authenticated using (public.is_admin());

drop policy if exists own_profile on public.profiles;
create policy own_profile on public.profiles for select to authenticated using (id = auth.uid());

drop policy if exists own_push on public.push_subscriptions;
create policy own_push on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Le colonne updated_at dei clienti
create or replace function public.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists clients_touch on public.clients;
create trigger clients_touch before update on public.clients for each row execute function public.touch();

-- 6. Conta un messaggio e dice se si è ancora dentro i limiti. La può chiamare solo il server.
create or replace function public.agent_hit(p_agent uuid, p_bucket text, p_max_bucket int, p_max_tot int, p_tot boolean default true)
returns boolean language plpgsql security definer set search_path = public as $$
declare t int := 0; b int; d date := (now() at time zone 'Europe/Rome')::date;
begin
  if p_tot then
    insert into public.agent_usage (agent_id, day, bucket, n) values (p_agent, d, 'tot', 1)
      on conflict (agent_id, day, bucket) do update set n = public.agent_usage.n + 1 returning n into t;
  end if;
  insert into public.agent_usage (agent_id, day, bucket, n) values (p_agent, d, left(p_bucket, 40), 1)
    on conflict (agent_id, day, bucket) do update set n = public.agent_usage.n + 1 returning n into b;
  return t <= p_max_tot and b <= p_max_bucket;
end $$;
revoke all on function public.agent_hit(uuid, text, int, int, boolean) from public, anon, authenticated;
grant execute on function public.agent_hit(uuid, text, int, int, boolean) to service_role;

-- 7. La data di modifica degli agenti si aggiorna da sola.
drop trigger if exists agents_touch on public.agents;
create trigger agents_touch before update on public.agents for each row execute function public.touch();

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

-- Valori iniziali
insert into public.credits (tool, balance, monthly, renew_day, low_at) values
  ('Higgsfield', 0, null, 1, 200),
  ('ElevenLabs', 0, null, 1, 5000),
  ('Claude API (RADAR)', 15, null, null, 3)
on conflict (tool) do nothing;

insert into public.settings (key, value) values
  ('radar', '{"report_hour":"13:00","regions":["IT","US","GLOBAL"],"niches":["ai_creator","attivita_locali","meme_magliette","marketing"],"subreddits":["aivideo","SocialMediaMarketing","marketing","InstagramMarketing","Tiktokhelp","smallbusiness","memes","PrintOnDemand","italy"]}')
on conflict (key) do nothing;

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

-- VOCE: l'agenda personale di Gabriel (turni, impegni, sveglie, cose da ricordare). La vede solo l'admin.
create table if not exists public.vita (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'impegno' check (kind in ('turno','impegno','promemoria','sveglia','nota')),
  title text not null check (char_length(title) between 1 and 200),
  starts_at timestamptz,
  ends_at timestamptz,
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists vita_start_idx on public.vita (starts_at);
alter table public.vita enable row level security;
drop policy if exists admin_all on public.vita;
create policy admin_all on public.vita for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.vita from anon;
grant select, insert, update, delete on public.vita to authenticated;
grant all on public.vita to service_role;
