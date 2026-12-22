-- Sicurezza, 22 dicembre 2026. Chiude tre avvisi dell'esame automatico di Supabase (Advisors → Security).
-- Si incolla in Supabase → SQL Editor → Run. Si può rilanciare senza danni: non tocca nessun dato.

-- 1. La funzione che prepara un account nuovo parte da sola quando l'account nasce: nessuno deve poterla chiamare da fuori.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 2. La funzione che segna l'ora dell'ultima modifica usa solo le funzioni di sistema.
alter function public.touch() set search_path = '';

-- Controllo: deve rispondere «false, false».
select has_function_privilege('anon', 'public.handle_new_user()', 'execute') as chiunque, has_function_privilege('authenticated', 'public.handle_new_user()', 'execute') as chi_entra;
