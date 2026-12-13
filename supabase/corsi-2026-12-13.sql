-- Da incollare una volta in Supabase → SQL Editor → Run. Si può rieseguire senza danni.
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
select 'fatto' as esito;
