-- Sicurezza di REGIA e RADAR — 13 dicembre 2026
-- Si incolla tutto nel SQL Editor di Supabase e si preme Run. Si può rilanciare senza danni.
--
-- Cosa cambia: prima, chiunque riuscisse a creare un account diventava «collaboratore» e poteva
-- leggere clienti e agenda. Ora chi non è stato invitato resta «in attesa» e non vede niente.
-- Gli account che esistono già non vengono toccati.

-- 1. Nuovo ruolo «in_attesa»: è quello che riceve chi si registra senza invito.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','collab','in_attesa'));
alter table public.profiles alter column role set default 'in_attesa';

-- 2. Inviti: le email che possono diventare collaboratori. Li vede e li cambia solo l'admin.
create table if not exists public.invites (
  email text primary key check (email = lower(email) and length(email) between 3 and 254),
  created_at timestamptz not null default now()
);
alter table public.invites enable row level security;
drop policy if exists admin_all on public.invites;
create policy admin_all on public.invites for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.invites to authenticated;
grant all on public.invites to service_role;

-- 3. «Membro» vuol dire solo admin o collaboratore.
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin','collab'));
$$;

-- 4. Account nuovo: admin solo il primissimo, collaboratore solo se invitato, altrimenti in attesa.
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

-- 5. Chi non ha fatto l'accesso non tocca nessuna tabella.
revoke all on all tables in schema public from anon;
revoke execute on function public.is_admin(), public.is_member() from public, anon;
grant execute on function public.is_admin(), public.is_member() to authenticated, service_role;

-- 6. Controllo finale: chi ha accesso oggi. Devono esserci solo le persone che conosci.
--    Se vedi un nome che non riconosci, cambiagli il ruolo così:
--    update public.profiles set role = 'in_attesa' where id = '<id della riga>';
select p.name, p.role, u.email, p.created_at, p.id
from public.profiles p left join auth.users u on u.id = p.id
order by p.created_at;
