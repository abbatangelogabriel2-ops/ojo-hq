-- Collaboratori: possono LEGGERE le richieste della pagina pubblica (non cambiarle né cancellarle).
-- Da incollare una volta in Supabase → SQL Editor → Run. Si può rieseguire senza danni.
grant select on public.requests to authenticated;
drop policy if exists member_read on public.requests;
create policy member_read on public.requests for select to authenticated using (public.is_member());
select 'fatto' as esito;
