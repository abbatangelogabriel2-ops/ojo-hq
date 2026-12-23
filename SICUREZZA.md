# Sicurezza di REGIA e RADAR

Primo controllo il 13 dicembre 2026, secondo il 22 dicembre 2026 (in fondo). Qui c'è cosa protegge cosa, cosa è stato corretto e i passi che può fare solo il proprietario.

## Cosa protegge i dati

- **Accesso.** Si entra solo con un account. Il database risponde in base al ruolo: l'admin vede tutto, un collaboratore solo clienti e agenda, chi è «in attesa» niente. Le regole stanno nel database, non nell'app: anche chi scrive al database saltando l'app riceve le stesse risposte.
- **Inviti.** Un account nuovo diventa collaboratore solo se la sua email è stata invitata dall'admin. Tutti gli altri restano in attesa.
- **Piano privato.** Settimane, listino, messaggi e dati di partenza non stanno nel codice. Si importano da un file e restano nel database, leggibili solo dall'admin. Il file viene controllato campo per campo prima di essere salvato.
- **Link.** Indirizzi, numeri e nomi profilo che arrivano dal database (anche da RADAR, che legge il web) vengono ripuliti: nei link passano solo `http` e `https`.
- **Pagine.** Il sito manda intestazioni che vietano codice esterno, l'inserimento in altre pagine e i collegamenti verso server diversi da Supabase (`vercel.json`).
- **Collegamento a Claude** (`/api/mcp`). Serve una chiave di almeno 24 caratteri, altrimenti resta chiuso. Ogni dato in ingresso viene controllato (tipo, lunghezza, valori ammessi). Non esistono strumenti che cancellano. Se un nome corrisponde a più clienti, si ferma e chiede.
- **RADAR.** Quello che legge in rete è trattato come informazione, non come ordine. Delle note dei clienti gli arriva solo ciò che serve per un'idea: le frasi su soldi, preventivi e consegne restano in REGIA, e un'idea per un cliente che ne parla viene scartata. I link che salva sono solo `https` e li mette il programma, presi dalle pagine trovate dalla ricerca: il modello può solo indicarne il numero, non scrivere un indirizzo.
- **Demo dell'agente** (`/demo/`). È pubblica apposta, ma è scritta a mano e gira solo nel telefono di chi la apre: non chiama nessun servizio, non costa niente, non tocca nessun dato.
- **Motori automatici** (GitHub Actions). Possono solo leggere il codice. Le azioni usate sono fissate a una versione precisa.

## Cosa è stato corretto il 13 dicembre

1. Chi riusciva a creare un account diventava collaboratore e poteva leggere clienti e agenda. Ora resta in attesa.
2. Nel codice c'erano nomi di clienti e cifre. Tolti: ora ci sono solo dati di esempio inventati.
3. Un link scritto male nei dati (per esempio `javascript:`) poteva eseguire codice al clic. Ora viene mostrato come testo.
4. Mancavano le intestazioni di sicurezza del sito. Aggiunte.
5. Il collegamento a Claude accettava chiavi corte e dati non controllati. Corretto.

## I passi che può fare solo il proprietario

1. **Rendere privato il repository.** GitHub → Settings → in fondo, Change visibility → Make private. Finché è pubblico, la storia delle modifiche resta leggibile da tutti.
2. **Aggiornare il database.** Supabase → SQL Editor → incolla tutto `supabase/sicurezza-2026-12-13.sql` → Run. In fondo compare l'elenco di chi ha accesso: devono esserci solo persone che conosci.
3. **Chiudere le registrazioni.** Supabase → Authentication → Sign In / Providers → spegni «Allow new users to sign up». Per aggiungere un collaboratore: `insert into public.invites (email) values ('email@esempio.it');` e poi riaccendi le registrazioni per il tempo che serve.

In più, quando colleghi Claude: su Vercel la variabile `MCP_KEY` deve avere almeno 24 caratteri a caso.

4. **Accesso in due passaggi** su Google, GitHub, Vercel, Supabase, Anthropic e Instagram. Da questi account dipende tutto il resto.

## Limiti da conoscere

- Il blocco con Face ID è una serratura sullo schermo del telefono, non la vera protezione: quella è l'accesso con l'account.
- Un collaboratore vede le schede dei clienti per intero, compreso il valore al mese scritto nella scheda. Movimenti, fatture e Rotta restano solo dell'admin.
- Chi ha la chiave del collegamento a Claude può leggere e scrivere i dati di REGIA. Non va incollata in chat, email o documenti.

## Prove

Le prove automatiche coprono: regole del database prima e dopo la correzione (19), collegamento a Claude (28), app nel browser con file ostili, link pericolosi e pagine nuove (51).

## Agenti (aggiunti il 13 dicembre)
- **Chiusi finché non li accendi.** Senza le chiavi su Vercel le due funzioni rispondono «non attivo». Un agente di un cliente risponde solo se lo hai messo su «Acceso».
- **Il pubblico non tocca il database.** La pagina dell'agente parla solo con il server. Le tabelle degli agenti le legge e le scrive solo l'admin; chi non ha fatto l'accesso non ha nessun permesso.
- **Tetti.** Ogni agente ha un numero massimo di messaggi al giorno, ogni visitatore 40 messaggi e 3 richieste di contatto. Il visitatore è contato con un codice che cambia ogni giorno: il suo indirizzo non viene salvato.
- **Cosa può fare al massimo chi prova a ingannarlo.** L'agente ha un solo potere: passarti un messaggio. Nome e contatto valgono solo se li ha scritti la persona nella conversazione. Non legge clienti, soldi o agenda e non può scrivere altrove.
- **I messaggi lasciati dal pubblico non passano mai da un modello** nel giro del mattino: compaiono così come sono, come testo.
- **Squadra interna.** Risponde solo all'admin, con il suo accesso all'app. Ogni agente ha i suoi strumenti e basta; i dati che scrive passano gli stessi controlli del collegamento a Claude. Ha un tetto di 200 domande al giorno.
- **Riquadri.** Solo la pagina `/agente/` può essere mostrata dentro un altro sito (serve per il pulsante nel sito del cliente). REGIA, RADAR e il resto no.
- **Prove.** Database 34, funzioni 39, giro del mattino 13, browser 51 (pagina pubblica, pulsante dentro un sito finto, testo con codice dentro mostrato come testo).

## Pagina per i clienti (aggiunta il 13 dicembre)
- **Spenta finché non la accendi** con nome ed email; chiusa se mancano le chiavi.
- **Il server ricontrolla tutto.** Tiene solo i campi previsti, scarta il resto e salva sempre come «nuova»: dal browser non si può segnare una richiesta come confermata né collegarla a un cliente.
- **Tetti.** 8 richieste al giorno per visitatore, 300 in tutto; dopo 40 al giorno i telefoni smettono di suonare e le altre si leggono in REGIA. Il tetto di chi scrive si conta per primo: una persona sola non può chiudere il modulo agli altri. Due trappole fermano i programmi automatici senza dirglielo.
- **Dodici mesi.** Le richieste più vecchie si cancellano da sole ogni mattina, come promette la pagina. I clienti già in REGIA restano.
- **Un appuntamento nasce solo dalla tua conferma** in REGIA.
- **Calendario.** Si apre solo con una chiave di 64 caratteri creata da te; rigenerandola, la vecchia smette di valere.
- **Prove.** Database 16, funzioni 20, browser 37.

## Secondo controllo (22 dicembre)

Fatto sul sito acceso, solo guardando, e sul codice con prove in un ambiente finto. Non sono state fatte prove d'assalto sul sito vero: Vercel non le permette.

**Trovato chiuso:** le 29 tabelle del database rifiutano chi non è entrato, le registrazioni sono spente, le funzioni del server chiedono l'accesso, nessuna chiave nel codice, nessun file nascosto raggiungibile.

**Corretto:**

1. Una persona sola poteva mandare 300 volte il modulo e chiuderlo a tutti per il resto della giornata. Lo stesso per gli agenti dei clienti e per l'assistente dei collaboratori.
2. L'indirizzo che fa partire RADAR è pubblico: finché il report del giorno mancava, chiunque poteva farlo ripartire a pagamento quante volte voleva. Ora parte una volta sola anche con molte chiamate insieme, e ogni passo del report ha un numero massimo di tentativi al giorno (3 per la ricerca, 4 per il report, 4 per le idee). Solo Gabriel, dall'app, può farne partire uno nuovo: al massimo sei volte al giorno.
3. I video dei corsi interni si aprivano senza accesso. Ora stanno in `corsi/`, li dà il server con un codice che scade dopo 6 ore.
4. «Togli» su un collaboratore cancellava solo l'invito: lui continuava a vedere i dati. Ora perde l'accesso subito.
5. Un testo scritto dal pubblico poteva diventare una formula nel file dei movimenti aperto con Excel. Ora resta testo.
6. Le pagine private possono parlare solo con il nostro database, non con qualunque progetto Supabase; le pagine pubbliche solo con il sito stesso.
7. Le password nuove hanno almeno 12 caratteri.
8. Tolte le librerie con difetti noti (erano solo strumenti di costruzione): `npm audit` segna zero.
9. Su un telefono lento chi collabora poteva trovare REGIA vuota all'apertura. Ora la pagina compare sempre.
10. Nei moduli, toccare il titolo di un gruppo di pulsanti premeva il primo: la parola «Stato» poteva spegnere la pagina dei clienti. Ora si preme solo il pulsante.
11. Con il gesto «indietro» una scheda aperta restava sopra alla pagina nuova. Ora si chiude.
12. Nella demo, una domanda scritta a metà prenotazione veniva presa per il nome del cliente. Ora riceve risposta e la prenotazione riprende.

**Esame automatico di Supabase:** 0 errori, 6 avvisi. Tre si chiudono con `supabase/sicurezza-2026-12-22.sql`; due sono voluti (`is_admin` e `is_member` servono alle regole e rispondono solo sì o no su chi chiede); uno, il controllo delle password già rubate altrove, c'è solo nel piano a pagamento.

**Prove che restano nel progetto:** `npm run prove` (23: 18 sul server, 5 sulla demo). Da rifare dopo ogni modifica alle funzioni in `api/`.

**Limiti che restano:**

- Nessun sito è inattaccabile. Un attacco da centinaia di indirizzi diversi può ancora riempire il tetto di 300 richieste al giorno: la pagina allora propone di mandare la richiesta su Instagram.
- I riassunti su WhatsApp passano da CallMeBot, un servizio esterno: nome, contatto e messaggio di chi scrive passano anche da lì. È scritto nell'informativa della pagina.
- Se cambia il progetto Supabase va cambiato anche l'indirizzo in `vercel.json`, altrimenti REGIA non si collega.
