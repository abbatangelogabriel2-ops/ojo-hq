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
select 'fatto' as esito;
