# REGIA + RADAR

- `regia/`, `src/regia/`: centro di controllo (soldi, clienti, agenda, lavori, obiettivi, crediti AI, fatture).
- `radar/`, `src/radar/`: report dei trend, idee per i clienti, lezioni, allarmi.
- `supabase/schema.sql`: database e permessi (admin tutto, collaboratori solo clienti e agenda).
- `api/_radar*.ts`: motore di RADAR (fonti, istruzioni, tre passi salvati). Prove: `npm run prove`.
- `scripts/` + `.github/workflows/`: orologi di riserva e Squadra (GitHub Actions). L'orologio principale è in `vercel.json`.
- `api/mcp.ts`: connettore per Claude.

Senza le variabili di Supabase le app partono in anteprima con dati di esempio.
Come metterle online: `GUIDA.md`.
