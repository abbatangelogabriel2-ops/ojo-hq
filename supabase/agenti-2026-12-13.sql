-- Agenti: tabelle per gli agenti dei clienti (pagina pubblica) e per la squadra interna di REGIA.
-- Si può incollare più volte senza danni. Serve che lo schema di REGIA ci sia già.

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

-- 5. Accesso: solo l'admin dall'app; il sito pubblico passa dal server, mai da qui.
grant select, insert, update, delete on public.agents, public.agent_leads, public.agent_usage, public.agent_reports to authenticated;
grant all on public.agents, public.agent_leads, public.agent_usage, public.agent_reports to service_role;
revoke all on public.agents, public.agent_leads, public.agent_usage, public.agent_reports from anon;

do $$
declare t text;
begin
  foreach t in array array['agents','agent_leads','agent_usage','agent_reports']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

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
