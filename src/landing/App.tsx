// Pagina pubblica da mettere in bio: una domanda («Che cosa ti serve?») e le risposte da toccare.
// Manda la richiesta al server; in REGIA arriva come «nuova». Un appuntamento esiste solo dopo la conferma di Gabriel.
import { useEffect, useRef, useState } from "react";
import { rays } from "./rays";

type Prodotto = { id: string; nome: string; descr: string };
type Cfg = { attiva: boolean; sottotitolo: string; prodotti: Prodotto[]; chiamate: boolean; instagram: string; titolare: string; email: string };
type Fascia = { giorno: string; fascia: string };
const FASCE: [string, string][] = [["mattina", "Mattina 9–12"], ["pranzo", "Pranzo 12–14"], ["pomeriggio", "Pomeriggio 14–18"], ["sera", "Sera 18–21"]];
const p2 = (n: number) => String(n).padStart(2, "0");
const day = (plus: number) => { const d = new Date(); d.setDate(d.getDate() + plus); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const EMAIL = /^[^\s@<>()"',;]+@[^\s@<>()"',;]+\.[a-z]{2,}$/i;
const SUB = "Video, spot e agenti AI per le attività della Valtellina. Dimmi che cosa ti serve: ti rispondo io.";

// Sta sempre al primo posto nella pagina: così resta acceso mentre il resto cambia.
function Rays() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? rays(ref.current) : undefined), []);
  return <div className="lp3-rays" ref={ref} aria-hidden="true"><canvas /></div>;
}

export default function App() {
  const [cfg, setCfg] = useState<Cfg | null | "spenta">(null);
  const [scelti, setScelti] = useState<string[]>([]);
  const [f, setF] = useState({ messaggio: "", nome: "", attivita: "", contatto: "", sito: "" });
  const [chiamata, setChiamata] = useState(false);
  const [fasce, setFasce] = useState<Fascia[]>([{ giorno: day(1), fascia: "pomeriggio" }]);
  const [consenso, setConsenso] = useState(false);
  const [stato, setStato] = useState<"form" | "invio" | "ok">("form");
  const [errore, setErrore] = useState("");
  const t0 = useRef(Date.now());

  useEffect(() => {
    fetch("/api/richiesta").then(async (r) => { const j = r.ok ? await r.json() : null; setCfg(j && j.attiva === true && Array.isArray(j.prodotti) ? j : "spenta"); }).catch(() => setCfg("spenta"));
  }, []);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const tocca = (id: string) => setScelti((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const invia = async () => {
    if (stato === "invio" || !cfg || cfg === "spenta") return;
    const contatto = f.contatto.trim(), cifre = contatto.replace(/\D/g, "");
    if (!scelti.length && f.messaggio.trim().length < 10) return setErrore("Scegli che cosa ti serve o raccontalo in due righe.");
    if (f.nome.trim().length < 2) return setErrore("Scrivi come ti chiami.");
    if (!EMAIL.test(contatto) && !(cifre.length >= 7 && cifre.length <= 15)) return setErrore("Scrivi un'email o un numero di telefono a cui risponderti.");
    if (!consenso) return setErrore("Metti la spunta qui sopra: mi serve per poterti rispondere.");
    setErrore(""); setStato("invio");
    try {
      const r = await fetch("/api/richiesta", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...f, prodotti: scelti, chiamata, fasce: chiamata ? fasce : [], consenso: true, ms: Date.now() - t0.current }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { setStato("ok"); window.scrollTo(0, 0); return; }
      setErrore(typeof j.errore === "string" && r.status < 500 ? j.errore : "Non sono riuscito a mandare la richiesta. Riprova tra poco.");
    } catch { setErrore("Non sono riuscito a mandare la richiesta. Controlla la connessione e riprova."); }
    setStato("form");
  };

  const ig = cfg && cfg !== "spenta" ? cfg.instagram : "gab.riel.it";
  // La testa della pagina: marchio, spia di stato, domanda grande. Dietro, il fascio di luce.
  const testa = (stato: [string, boolean], a: string, b?: string) => (
    <>
      <header className="lp3-top"><span className="brand">Gabriel<i>.</i></span><a href={"https://instagram.com/" + ig} rel="noopener noreferrer">@{ig}</a></header>
      <p className="lp3-chip"><i className={"dot" + (stato[1] ? " on" : "")} aria-hidden="true" />{stato[0]}</p>
      <h1 className="lp3-h">{b ? <>{a} <em>{b}</em></> : <em>{a}</em>}</h1>
    </>
  );
  if (cfg === null) return <main className="lp3"><Rays />{testa(["Un momento", false], "Che cosa", "ti serve?")}</main>;
  if (cfg === "spenta") return (
    <main className="lp3">
      <Rays />
      {testa(["Il modulo apre a breve", false], "Che cosa", "ti serve?")}
      <p className="lp3-sub">{SUB}</p>
      <a className="btn primary lp-send" href={"https://instagram.com/" + ig} rel="noopener noreferrer">Scrivimi su Instagram</a>
      <p className="lp-note">Il modulo delle richieste apre a breve. Intanto su Instagram ti rispondo io.</p>
    </main>
  );
  if (stato === "ok") return (
    <main className="lp3">
      <Rays />
      {testa(["Richiesta arrivata", true], "Ricevuto.")}
      <p className="lp3-sub">Grazie {f.nome.trim().split(/\s+/)[0]}. Leggo io la tua richiesta e ti rispondo di persona al contatto che mi hai lasciato.</p>
      {chiamata && <p className="lp3-sub">L'orario della chiamata vale quando te lo confermo io.</p>}
      <a className="btn lp-send" href={"https://instagram.com/" + ig} rel="noopener noreferrer">Intanto guarda i miei lavori</a>
    </main>
  );
  return (
    <main className="lp3">
      <Rays />
      {testa(["Richieste aperte", true], "Che cosa", "ti serve?")}
      <p className="lp3-sub">{cfg.sottotitolo || SUB}</p>

      <div className="lp-opts">
        {cfg.prodotti.map((p) => (
          <button key={p.id} type="button" className="lp-opt" aria-pressed={scelti.includes(p.id)} onClick={() => tocca(p.id)}>
            <i className="lp-box" aria-hidden="true" />
            <div><b>{p.nome}</b>{p.descr && <span>{p.descr}</span>}</div>
          </button>
        ))}
      </div>
      <p className="lp-note">Vuoi vedere come risponde un agente? <a href="./demo/">Prova la demo</a>.</p>

      <section className="lp3-sheet">
          <h2 className="lp-q">Raccontami in due righe</h2>
          <p className="lp-hint">Che attività hai e che cosa vorresti ottenere. Se non lo sai ancora, va bene lo stesso.</p>
          <textarea className="input" rows={4} maxLength={1500} value={f.messaggio} onChange={set("messaggio")} aria-label="Raccontami in due righe" />

          <h2 className="lp-q">Dove ti rispondo?</h2>
          <p className="lp-hint">Ti scrivo io, nessun altro.</p>
          <label className="field"><span>Come ti chiami</span><input className="input" maxLength={80} autoComplete="name" value={f.nome} onChange={set("nome")} /></label>
          <label className="field"><span>La tua attività (se ne hai una)</span><input className="input" maxLength={100} autoComplete="organization" value={f.attivita} onChange={set("attivita")} /></label>
          <label className="field"><span>Email o numero di telefono</span><input className="input" maxLength={120} inputMode="email" autoCapitalize="none" autoComplete="email" value={f.contatto} onChange={set("contatto")} /></label>
          <div className="lp-trap" aria-hidden="true"><label>Sito<input tabIndex={-1} autoComplete="off" value={f.sito} onChange={set("sito")} /></label></div>

          {cfg.chiamate && (
            <>
              <h2 className="lp-q">Vuoi parlarne a voce?</h2>
              <div className="lp-opts">
                <button type="button" className="lp-opt" aria-pressed={chiamata} onClick={() => setChiamata(!chiamata)}>
                  <i className="lp-box" aria-hidden="true" />
                  <div><b>Sì, fissiamo una chiamata</b><span>Proponi tu quando. L'orario vale quando te lo confermo io.</span></div>
                </button>
              </div>
              {chiamata && (
                <div style={{ marginTop: 14 }}>
                  {fasce.map((x, i) => (
                    <div className="lp-slot" key={i}>
                      <input className="input" type="date" min={day(0)} max={day(60)} value={x.giorno} aria-label={"Giorno, proposta " + (i + 1)} onChange={(e) => setFasce(fasce.map((y, k) => (k === i ? { ...y, giorno: e.target.value } : y)))} />
                      <select className="input" value={x.fascia} aria-label={"Orario, proposta " + (i + 1)} onChange={(e) => setFasce(fasce.map((y, k) => (k === i ? { ...y, fascia: e.target.value } : y)))}>
                        {FASCE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </div>
                  ))}
                  {fasce.length < 2
                    ? <button type="button" className="btn sm" onClick={() => setFasce([...fasce, { giorno: day(2), fascia: "mattina" }])}>Aggiungi un'altra possibilità</button>
                    : <button type="button" className="btn sm" onClick={() => setFasce(fasce.slice(0, 1))}>Togli la seconda</button>}
                </div>
              )}
            </>
          )}

          <label className="lp-check">
            <input type="checkbox" checked={consenso} onChange={(e) => setConsenso(e.target.checked)} />
            <i className="lp-box" aria-hidden="true" />
            <span>Ho letto come vengono usati i miei dati e voglio essere ricontattato.</span>
          </label>
          {errore && <p className="lp-err" role="alert">{errore}</p>}
          <button type="button" className="btn primary lp-send" disabled={stato === "invio"} onClick={invia}>{stato === "invio" ? "Mando la richiesta…" : "Manda la richiesta"}</button>
          <details>
            <summary>Come vengono usati i tuoi dati</summary>
            <p>Li riceve {cfg.titolare}, che li usa solo per rispondere alla tua richiesta e, se lo chiedi, per fissare una chiamata. Non li passa ad altri, salvo i servizi tecnici che ospitano il sito e il suo archivio. Li tiene per dodici mesi dall'ultimo contatto, poi li cancella. Puoi chiedere in ogni momento di vederli, correggerli o farli cancellare scrivendo a <a href={"mailto:" + cfg.email}>{cfg.email}</a>.</p>
          </details>
      </section>
    </main>
  );
}
