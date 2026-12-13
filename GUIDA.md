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
