// Dimostrazione da far vedere a un cliente: come risponde un agente ai messaggi di un'attività.
// È tutta scritta a mano e gira solo nel telefono di chi la apre: nessun dato esce, nessun costo, niente da proteggere.
import { useEffect, useRef, useState } from "react";
import { ATTIVITA, nuovoStato, rispondi, type Msg } from "./risposte";

const DOMANDE = ["Avete posto per 4 sabato sera?", "Haben Sie am Samstag ein Zimmer frei?", "Siete aperti domenica?", "Do you have vegetarian dishes?", "Posso parlare con una persona?"];

const Freccia = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V6M6 11.5L12 5.5l6 6" /></svg>;

export default function App() {
  const [msg, setMsg] = useState<Msg[]>([{ da: "agente", testo: `Ciao! Sono l'assistente del ${ATTIVITA}: un'intelligenza artificiale. Rispondo subito, a qualsiasi ora. Come ti aiuto?` }]);
  const [testo, setTesto] = useState("");
  const [scrive, setScrive] = useState(false);
  const stato = useRef(nuovoStato());
  const lista = useRef<HTMLDivElement>(null);
  // Dopo ogni messaggio si va in fondo: sul telefono scorre la pagina, sul computer solo la chat.
  useEffect(() => {
    if (msg.length < 2 && !scrive) return;
    const l = lista.current;
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    if (l && l.scrollHeight > l.clientHeight + 1) l.scrollTo({ top: l.scrollHeight, behavior });
    else window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
  }, [msg, scrive]);
  const invia = (t: string) => {
    const pulito = t.trim().slice(0, 300);
    if (!pulito || scrive) return;
    setMsg((m) => [...m.slice(-40), { da: "cliente", testo: pulito }]);
    setTesto(""); setScrive(true);
    const risposte = rispondi(pulito, stato.current);
    setTimeout(() => { setMsg((m) => [...m, ...risposte]); setScrive(false); }, 700);
  };
  // Il pulsante si accende quando si è visto che cosa arriva al titolare: prima il verde sarebbe solo rumore.
  const visto = msg.some((m) => m.da === "titolare");
  return (
    <div className="ch prova">
      <header className="ch-testa">
        <a className="tondo" href="../" aria-label="Torna al sito"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg></a>
        <div>
          <h1>Scrivigli come farebbe un cliente.</h1>
          <p>Il rifugio è inventato e le risposte qui sono di esempio. L'agente vero è un'intelligenza artificiale, lo dice a chi gli scrive e usa le informazioni della tua attività.</p>
        </div>
      </header>
      <main className="ch-foglio">
        <div className="ch-chi"><span className="sigla attivo" aria-hidden="true">RE</span><div><b>{ATTIVITA}</b><span>Assistente, risponde giorno e notte</span></div></div>
        <div className="ch-msgs" aria-live="polite" ref={lista}>
          {msg.map((m, i) => m.da === "titolare" ? <div key={i} className="ch-nota"><b>Al titolare arriva su WhatsApp</b>{m.testo}</div>
            : m.da === "nota" ? <div key={i} className="ch-nota spiega">{m.testo}</div>
            : <div key={i} className={"ch-b " + (m.da === "cliente" ? "tu" : "lui")}>{m.testo}</div>)}
          {scrive && <div className="ch-scrive" aria-label="Sta scrivendo"><i /><i /><i /></div>}
        </div>
        <div className="ch-giu">
          <div className="chips">{DOMANDE.map((d) => <button key={d} type="button" className="chip" onClick={() => invia(d)}>{d}</button>)}</div>
          <form className="ch-form" onSubmit={(e) => { e.preventDefault(); invia(testo); }}>
            <input className="input" placeholder="Scrivi come farebbe un cliente" maxLength={300} value={testo} onChange={(e) => setTesto(e.target.value)} aria-label="Messaggio" enterKeyHint="send" />
            <button type="submit" aria-label="Invia" disabled={scrive || !testo.trim()}><Freccia /></button>
          </form>
        </div>
      </main>
      <div className="ch-fondo"><a className={"btn block ch-cta" + (visto ? " primary" : "")} href="../?scelta=agente#modulo">Ne voglio uno per la mia attività</a></div>
    </div>
  );
}
