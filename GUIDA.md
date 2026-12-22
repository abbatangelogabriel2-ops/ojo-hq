# Mettere online REGIA e RADAR

Circa 30 minuti, una volta sola. Le chiavi già pronte sono nel file **Chiavi pronte.txt**.

## 1. Il codice su GitHub
Se hai collegato GitHub a Claude, lo carica Claude. Altrimenti:
1. github.com → **New repository** → nome `ojo-hq` → **Private** → Create.
2. Nella pagina del repository: **uploading an existing file** → trascina dentro **tutto il contenuto** della cartella `ojo-hq` (non la cartella stessa) → **Commit changes**.
   La cartella `.github` a volte non viene caricata trascinando: controlla che ci sia, altrimenti caricala a parte.

## 2. Il database (Supabase)
1. supabase.com → entra con GitHub → **New project** → nome `ojo-hq`, regione **Central EU (Frankfurt)**, scegli una password del database e salvala.
2. Menu a sinistra **SQL Editor** → **New query** → incolla tutto il file `supabase/schema.sql` → **Run**.
3. **Authentication → Users → Add user → Create new user**: la tua email e una password, spunta *Auto Confirm User*. Il primo utente creato è l'admin (tu).
4. Rifai lo stesso per tua madre: lei vedrà solo agenda e clienti.
5. **Authentication → Sign In / Providers → Email**: disattiva *Allow new users to sign up*.
6. **Project Settings → API Keys**: ti servono il Project URL, la **publishable key** e la **secret key**.

## 3. Le app online (Vercel)
1. vercel.com → entra con GitHub → **Add New → Project** → scegli `ojo-hq` → **Import**.
2. In **Environment Variables** aggiungi:

| Nome | Valore |
|---|---|
| `VITE_SUPABASE_URL` | Project URL di Supabase |
| `VITE_SUPABASE_ANON_KEY` | publishable key |
| `VITE_VAPID_PUBLIC_KEY` | da Chiavi pronte |
| `SUPABASE_URL` | Project URL di Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | secret key (solo qui, mai nell'app) |
| `MCP_KEY` | da Chiavi pronte |

3. **Deploy**. Avrai un indirizzo tipo `ojo-hq.vercel.app`.

## 4. Il motore di RADAR (GitHub Actions)
1. console.anthropic.com → **API Keys → Create Key**. Carica 10–20 € di credito (Billing).
2. GitHub, nel repository: **Settings → Secrets and variables → Actions → New repository secret**. Aggiungi:
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (scrivi `mailto:` + la tua email).
3. Scheda **Actions** → se chiede, abilita i workflow → **RADAR report del giorno → Run workflow**. Il primo report arriva in 3–5 minuti.
   Poi parte da solo ogni giorno verso le 12:20 ed è pronto entro le 13. Gli allarmi girano ogni 3 ore, i promemoria ogni ora.

Facoltativi (più dati per RADAR, anche dopo):
- `YOUTUBE_API_KEY`: gratis da console.cloud.google.com (YouTube Data API v3).
- `APIFY_TOKEN`: apify.com, piano gratuito (5 $ al mese) per TikTok e Instagram.
- `IG_ACCESS_TOKEN`: i numeri del tuo profilo. Ti guida Claude.

## 5. Sul tuo iPhone
1. Safari → `https://ojo-hq.vercel.app/regia/` → **Condividi** → **Aggiungi alla schermata Home**.
2. Stessa cosa con `https://ojo-hq.vercel.app/radar/`.
3. Apri REGIA **dall'icona** sulla Home, entra, poi **Altro → Impostazioni**: attiva Face ID e notifiche. In RADAR: **Fonti**.
4. Tua madre: solo REGIA, con il suo account, e attiva le notifiche per gli appuntamenti.

## 6. Collegare Claude
claude.ai → **Impostazioni → Connettori → Aggiungi connettore personalizzato**.
Indirizzo: `https://ojo-hq.vercel.app/api/mcp?key=` + la tua `MCP_KEY`.
Poi in chat: «com'è andato il mese?», «aggiungi un appuntamento con un cliente venerdì alle 15», «cosa dice RADAR oggi?».

## Costi
- Supabase, Vercel, GitHub: 0 €.
- RADAR con Claude: circa 0,15–0,50 € al giorno tra report e allarmi, quindi 5–15 € al mese.
- Apify: 0 € finché resti nei 5 $ gratuiti. In tutto resti sotto i 50 € al mese.
- Il costo di ogni report lo vedi in RADAR → Fonti, e i crediti Claude scendono da soli in REGIA → Crediti AI.

## Il piano privato

Settimane, listino, messaggi pronti e dati di partenza non stanno nel codice. Stanno in un file che hai solo tu (`piano-regia-privato.json`).
REGIA → Altro → Piano → **Importa il mio piano** → scegli il file. Da quel momento resta nel tuo database e lo vedi solo tu.
Per cambiarlo: modifica il file e importalo di nuovo.

## Sicurezza

Cosa protegge i dati e i tre passi che puoi fare solo tu sono in `SICUREZZA.md`.

## Numeri dei video

REGIA → Altro → **Numeri dei video**. Per ogni video: gancio usato, visualizzazioni, like, condivisioni, quanti sono ancora lì dopo 3 secondi.
L'app calcola condivisioni e like ogni 100 visualizzazioni e li confronta con il metro (1,5 e 3,3: i tassi del video più forte).
Da Claude: «segna i numeri del video …» oppure «come stanno andando i video?».

## Demo dell'agente

`/demo/` è una pagina pubblica da far vedere ai clienti sul telefono: mostra come risponde un agente (orari, prenotazione, altre lingue, passaggio al titolare). Le risposte sono di esempio.

## Agenti
Tre cose diverse, tutte in REGIA → Altro.

**Squadra di agenti.** Ogni mattina verso le 6:25 cinque agenti leggono REGIA e lasciano il loro rapporto in **Squadra**: il Regista (la cosa di oggi), il Venditore (chi risentire, con i messaggi pronti, e i contatti arrivati dagli agenti dei clienti), il Contabile (conti e distanza dal traguardo), l'Analista (numeri dei video), il Custode (controlla che tutto giri). I conti li fa il codice; il modello scrive solo i testi. La cosa di oggi compare anche in cima alla pagina Oggi e arriva come notifica.
Per accenderla servono gli stessi secrets di RADAR su GitHub (punto 4). Per provarla subito: Actions → **Squadra · giro del mattino → Run workflow**. Senza la chiave di Claude il giro si fa lo stesso, con i soli conti.

**Domande alla squadra.** Nella stessa pagina puoi scrivere a Regista, Venditore, Contabile o Analista: leggono i dati veri di REGIA e li cambiano solo se lo chiedi. Serve `ANTHROPIC_API_KEY` anche su Vercel (Settings → Environment Variables, insieme a `SUPABASE_SERVICE_ROLE_KEY`), poi **Redeploy**. Tetto: 200 domande al giorno.

**Agenti dei clienti.** In **Agenti dei clienti → Nuovo agente** scrivi le informazioni di un'attività (orari, prezzi, domande frequenti, cosa non dire) e lo accendi. Ottieni:
- un link (`/agente/?a=nome`) da mettere in bio, su WhatsApp o in un QR;
- un codice da incollare nel sito del cliente, che fa comparire il pulsante dell'assistente.

L'agente risponde solo con quello che hai scritto, dice che è un'intelligenza artificiale, non conferma prenotazioni e, se la persona lo chiede, ti passa nome e contatto: li trovi nella stessa pagina e nel rapporto del Venditore. Servono le stesse due chiavi su Vercel.

Limiti e costi: ogni agente ha un tetto di messaggi al giorno (150, lo cambi tu) e ogni visitatore ne ha 40. Le conversazioni non vengono salvate: si salva solo il messaggio di chi chiede di essere ricontattato. Ogni risposta consuma credito della chiave di Claude: nella console di Anthropic imposta un limite di spesa mensile. Per cambiare modello: `AGENT_MODEL` e `SQUADRA_MODEL` su Vercel, `SQUADRA_MODEL` tra le variabili di GitHub.

Prima di darlo a un cliente vero: fagli firmare l'allegato «agente AI» dell'accordo e fatti dare il link alla sua informativa privacy (c'è il campo apposta nella scheda dell'agente).

Database: le tabelle degli agenti sono in `supabase/agenti-2026-12-13.sql` (già dentro `schema.sql` per chi parte da zero).

## La pagina per i clienti («Che cosa ti serve?»)
È la pagina iniziale del sito: il link da mettere in bio. Chi la apre tocca che cosa gli serve, scrive due righe, lascia nome e contatto e può proporre una chiamata.

- **Accenderla**: REGIA → Altro → Richieste dalla pagina → Pagina pubblica. Servono il tuo nome con partita IVA e un'email (compaiono nella spiegazione sull'uso dei dati); senza, resta spenta e mostra solo il rimando a Instagram. Lì cambi anche le voci («Nome | descrizione», una per riga).
- **Le richieste** arrivano in REGIA → Richieste e in cima alla pagina Oggi. Un appuntamento esiste solo quando tocchi **Conferma la chiamata**: va in agenda, la persona finisce tra i clienti e si apre WhatsApp (o la mail) con la conferma già scritta, da mandare dal tuo numero.
- **Avvisi**: se su Vercel ci sono anche `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` la notifica parte subito; altrimenti arriva con il promemoria orario di GitHub. Dopo 40 richieste in un giorno i telefoni non suonano più: le altre sono in REGIA.
- **Se l'invio non riesce** (server fermo, troppe richieste, linea che cade) la pagina propone di mandare la stessa richiesta su Instagram, con il testo già pronto.
- **Dopo dodici mesi** le richieste si cancellano da sole. Chi hai aggiunto ai clienti resta.
- **Calendario del telefono**: nella stessa scheda, «Crea il collegamento» e poi «Abbonati da questo telefono». Chi ha quel link vede l'agenda: se lo perdi, «Rigenera».
- **Chiavi**: basta `SUPABASE_SERVICE_ROLE_KEY` su Vercel (qui la chiave di Claude non serve). Tabelle: `supabase/richieste-2026-12-13.sql`.
- Il testo sull'uso dei dati è una base: fallo leggere a chi ti segue per la parte legale.

## Quando il server è chiuso
La pagina pubblica funziona anche senza server (chiavi non ancora messe su Vercel, oppure pagina spenta da REGIA): mostra le stesse risposte, chiede solo il nome e due righe, poi copia la richiesta e apre la chat di Instagram (`https://ig.me/m/<nome>`). In quel caso non salva e non manda niente: il messaggio lo invia la persona dalla sua chat. Quando il server risponde e la pagina è accesa, torna da sola al modulo completo con le richieste in REGIA.

## Stato del sistema
In REGIA, Altro → «Stato del sistema: cosa è acceso» (`src/regia/stato.tsx`): archivio, tabelle nuove, server del sito, pagina per i clienti, squadra di agenti, notifiche, calendario. Per ogni pezzo spento dice che cosa fare e se si fa dal telefono o dal computer. Legge soltanto.

## Grafica
Lo stile è in `src/shared/ui.css`. **App (REGIA, RADAR, chat):** grafite oliva in quattro piani distinti da luminosità e fili sottili, venom pieno solo come luce (pulsante principale, spie), menta per parole e numeri, forme a quadrato arrotondato; Inter per testi e numeri, Instrument Serif per i titoli, JetBrains Mono maiuscolo per le etichette; la luce sotto il dito sulle schede è in `src/shared/fx.ts`. **Pagina pubblica:** l'idea è una carta della valle. Carta chiara e inchiostro, dietro le curve di livello che si muovono piano e si alzano sotto il dito (`src/landing/valle.ts`; se il telefono non le regge la pagina resta uguale senza curve, con «riduci movimento» stanno ferme). Il venom è l'evidenziatore: la passata sotto «ti serve?», la riga scelta, il pulsante. Serif per la voce, grottesco pesante per il fatto. Sezioni: testa chiara, risposte su scuro con i due nastri (cosa faccio, dove), modulo su carta con righe da riempire, piede con il nome grande. Lo studio da cui viene: i siti premiati su Awwwards nel 2025–26 (su tutti il sito dell'anno 2025), di cui è stata presa la meccanica, non la grafica.

## Togliere l'accesso a un collaboratore
REGIA → Altro → Impostazioni → Collaboratori → **Togli**. Da quel momento non vede più niente, anche se ha l'app aperta, e non riceve più notifiche né WhatsApp. Se lo inviti di nuovo riparte con una password nuova.

## Prima di pubblicare una modifica
`npm run build` e `npm run prove`: devono finire senza errori. Vercel pubblica da solo quello che arriva sul ramo `main`; gli altri rami creano un'anteprima.
