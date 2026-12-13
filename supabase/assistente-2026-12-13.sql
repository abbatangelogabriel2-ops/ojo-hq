-- Da incollare una volta in Supabase → SQL Editor → Run. Si può rieseguire senza danni.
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
select 'fatto' as esito;
