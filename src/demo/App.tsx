// Dimostrazione da far vedere a un cliente: come risponde un agente ai messaggi di un'attività.
// È tutta scritta a mano e gira solo nel telefono di chi la apre: nessun dato esce, nessun costo, niente da proteggere.
import { useEffect, useRef, useState } from "react";

type Msg = { da: "cliente" | "agente" | "nota"; testo: string };
const ATTIVITA = "Rifugio Esempio";
const DOMANDE = ["Siete aperti domenica?", "Avete posto per 4 sabato sera?", "Do you have vegetarian dishes?", "Haben Sie am Samstag ein Zimmer frei?", "Posso parlare con una persona?"];

/** Risposte di esempio. Nell'agente vero qui c'è l'intelligenza artificiale con le informazioni dell'attività. */
function rispondi(t: string, stato: { passo: string; dati: Record<string, string> }): Msg[] {
  const s = t.toLowerCase();
  if (stato.passo === "nome") {
    stato.dati.nome = t.trim().slice(0, 40); stato.passo = "";
    return [
      { da: "agente", testo: `Grazie ${stato.dati.nome}. Ho segnato: 4 persone, sabato alle 20:00. Il titolare ti conferma entro un'ora su questo numero.` },
      { da: "nota", testo: `Al titolare arriva su WhatsApp: «Richiesta tavolo — ${stato.dati.nome}, 4 persone, sabato ore 20:00. Rispondi SÌ per confermare.»` },
    ];
  }
  if (/persona|titolare|umano|qualcuno|operatore/.test(s)) return [{ da: "agente", testo: "Certo. Avviso subito il titolare: ti scrive lui appena è libero. Nel frattempo, se vuoi, dimmi di cosa hai bisogno così glielo anticipo." }, { da: "nota", testo: "L'agente passa la conversazione a una persona ogni volta che glielo chiedono o quando non è sicuro." }];
  if (/prenot|posto|tavolo|sabato sera|stasera|domani sera/.test(s)) { stato.passo = "nome"; return [{ da: "agente", testo: "Sabato sera abbiamo ancora posto alle 19:30 e alle 20:00. Ti segno le 20:00 per 4 persone? Dimmi solo il nome per la prenotazione." }]; }
  if (/apert|orari|chius|domenica|quando/.test(s)) return [{ da: "agente", testo: "Sì, domenica siamo aperti dalle 9 alle 17, con la cucina dalle 12 alle 15. Il lunedì siamo chiusi." }];
  if (/vegetarian|vegan|gluten/.test(s)) return [{ da: "agente", testo: "Yes, we do. Pizzoccheri and polenta with local cheese are vegetarian, and we always have a seasonal vegetable dish. Tell us about any allergy when you book." }, { da: "nota", testo: "Risponde nella lingua in cui gli scrivono." }];
  if (/zimmer|frei|übernacht|room|camera|dormire/.test(s)) return [{ da: "agente", testo: "Für Samstag haben wir noch ein Doppelzimmer frei, 90 € mit Frühstück. Soll ich es für Sie reservieren?" }, { da: "nota", testo: "Prezzi e disponibilità li legge dal foglio che l'attività aggiorna." }];
  if (/prezz|cost|quanto/.test(s)) return [{ da: "agente", testo: "Il menù del giorno costa 22 € con primo, secondo e dolce. Vuoi che ti mandi il menù completo?" }];
  if (/ciao|buongiorno|salve|hello|hallo/.test(s)) return [{ da: "agente", testo: `Ciao! Sono l'assistente del ${ATTIVITA}. Posso dirti orari e prezzi o prendere una prenotazione. Come ti aiuto?` }];
  return [{ da: "agente", testo: "In questa dimostrazione so rispondere solo ad alcune domande di esempio: prova una di quelle qui sotto. Nell'agente vero qui c'è la risposta con le informazioni della tua attività." }];
}

export default function App() {
  const [msg, setMsg] = useState<Msg[]>([{ da: "agente", testo: `Ciao! Sono l'assistente del ${ATTIVITA}: un'intelligenza artificiale. Rispondo subito, a qualsiasi ora. Come ti aiuto?` }]);
  const [testo, setTesto] = useState("");
  const [scrive, setScrive] = useState(false);
  const stato = useRef({ passo: "", dati: {} as Record<string, string> });
  const fine = useRef<HTMLDivElement>(null);
  useEffect(() => { fine.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msg, scrive]);
  const invia = (t: string) => {
    const pulito = t.trim().slice(0, 300);
    if (!pulito || scrive) return;
    setMsg((m) => [...m.slice(-40), { da: "cliente", testo: pulito }]);
    setTesto(""); setScrive(true);
    const risposte = rispondi(pulito, stato.current);
    setTimeout(() => { setMsg((m) => [...m, ...risposte]); setScrive(false); }, 700);
  };
  const bolla = (m: Msg): React.CSSProperties => m.da === "nota"
    ? { alignSelf: "center", maxWidth: "92%", fontSize: 13, color: "var(--mute)", border: "1px dashed var(--line)", borderRadius: 12, padding: "8px 12px", textAlign: "center" }
    : { alignSelf: m.da === "cliente" ? "flex-end" : "flex-start", maxWidth: "84%", background: m.da === "cliente" ? "var(--venom)" : "var(--card)", color: m.da === "cliente" ? "#101010" : "var(--bone)", border: m.da === "cliente" ? "none" : "1px solid var(--line)", borderRadius: 16, padding: "10px 14px", lineHeight: 1.4, whiteSpace: "pre-wrap", overflowWrap: "anywhere" };
  return (
    <div style={{ maxWidth: 520, margin: "0 auto", minHeight: "100dvh", display: "flex", flexDirection: "column", padding: "16px 14px calc(14px + env(safe-area-inset-bottom))" }}>
      <div className="top" style={{ marginBottom: 6 }}><div className="brand">Agente<i>.</i></div><a className="btn sm" href="../">‹ Torna al sito</a></div>
      <p className="small mute" style={{ margin: "4px 0 10px" }}>Dimostrazione con risposte di esempio, per far vedere come lavora. L'agente vero è un'intelligenza artificiale, lo dice a chi gli scrive e usa le informazioni della tua attività.</p>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, paddingBottom: 8 }} aria-live="polite">
        {msg.map((m, i) => <div key={i} style={bolla(m)}>{m.testo}</div>)}
        {scrive && <div style={{ alignSelf: "flex-start", color: "var(--mute)", padding: "6px 14px" }}>sta scrivendo…</div>}
        <div ref={fine} />
      </div>
      <div style={{ display: "flex", gap: 8, overflowX: "auto", padding: "6px 0" }}>
        {DOMANDE.map((d) => <button key={d} className="chip" onClick={() => invia(d)}>{d}</button>)}
      </div>
      <form style={{ display: "flex", gap: 8, marginTop: 6 }} onSubmit={(e) => { e.preventDefault(); invia(testo); }}>
        <input className="input" style={{ flex: 1 }} placeholder="Scrivi come farebbe un cliente" maxLength={300} value={testo} onChange={(e) => setTesto(e.target.value)} aria-label="Messaggio" />
        <button className="btn primary" type="submit">Invia</button>
      </form>
      <a className="btn block" style={{ marginTop: 14 }} href="../?scelta=agente#modulo">Ne voglio uno per la mia attività</a>
    </div>
  );
}
