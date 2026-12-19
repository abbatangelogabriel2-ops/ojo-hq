// Pagina pubblica da mettere in bio: una domanda («Che cosa ti serve?») e le risposte da toccare.
// Manda la richiesta al server; in REGIA arriva come «nuova». Un appuntamento esiste solo dopo la conferma di Gabriel.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { valle } from "./valle";

type Prodotto = { id: string; nome: string; descr: string };
type Cfg = { attiva: boolean; sottotitolo: string; prodotti: Prodotto[]; chiamate: boolean; instagram: string; titolare: string; email: string };
type Fascia = { giorno: string; fascia: string };
const FASCE: [string, string][] = [["mattina", "Mattina 9–12"], ["pranzo", "Pranzo 12–14"], ["pomeriggio", "Pomeriggio 14–18"], ["sera", "Sera 18–21"]];
const p2 = (n: number) => String(n).padStart(2, "0");
const day = (plus: number) => { const d = new Date(); d.setDate(d.getDate() + plus); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
// La foto in testa alla pagina: si accende quando il file io.webp è in public/ (VITE_FOTO=1 nella build).
const FOTO = import.meta.env.VITE_FOTO === "1";
const BOZZA = "richiesta-bozza";
const LOCALE: Cfg = { attiva: false, sottotitolo: "", chiamate: false, instagram: "gab.riel.it", titolare: "", email: "",
  prodotti: [{ id: "video-mese", nome: "Video per i social, ogni mese", descr: "Li penso, li giro e li monto io. Tu pubblichi." }, { id: "spot", nome: "Uno spot o un video speciale", descr: "Per un lancio, un evento, una stagione." },
    { id: "agente", nome: "Un agente AI", descr: "Risponde ai tuoi clienti o sbriga lavoro al posto tuo, anche quando sei chiuso." }, { id: "sito", nome: "Un sito internet", descr: "Una pagina che spiega cosa fai e ti porta richieste." }, { id: "non-so", nome: "Non lo so ancora", descr: "Raccontami l'attività e ti dico io da dove partire." }] };
const copia = async (t: string) => {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* provo il modo vecchio */ }
  try { const a = document.createElement("textarea"); a.value = t; a.setAttribute("readonly", ""); a.style.position = "fixed"; a.style.opacity = "0"; document.body.appendChild(a); a.select(); const ok = document.execCommand("copy"); a.remove(); return ok; } catch { return false; }
};
const PASSI: [string, string][] = [["Scegli e proponi un orario", "Due minuti, senza impegno."], ["Ti chiamo io", "Una chiamata breve per capire il progetto."], ["Ci vediamo dal vivo", "Con un'idea chiara e un prezzo chiaro."]];
const BUDGET = ["", "Meno di 500 €", "500–1.000 €", "1.000–2.000 €", "Più di 2.000 €"];
const SUB = "Video, spot e agenti AI per le attività della Valtellina. Dimmi che cosa ti serve: ti rispondo io.";

// Le curve di livello dietro a una sezione (chiara o scura).
function Valle({ dark = false }: { dark?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? valle(ref.current, dark) : undefined), [dark]);
  return <div className="lp4-valle" ref={ref} aria-hidden="true"><canvas /></div>;
}
const COSE = ["Video per i social", "Spot", "Agenti AI", "Caroselli", "Videoclip"];
const PAESI = ["Tirano", "Sondrio", "Bormio", "Morbegno", "Livigno", "Chiavenna", "Teglio"];
const Nastro = ({ voci, cls }: { voci: string[]; cls: string }) => (
  <div className={"lp4-mq " + cls}><div>{[0, 1].map((k) => <span key={k}>{voci.map((v) => <i key={v}>{v}</i>)}</span>)}</div></div>
);

export default function App() {
  const [cfg, setCfg] = useState<Cfg | null>(null);
  // Senza server (chiavi non ancora messe, o pagina spenta da REGIA) la pagina funziona lo stesso: la richiesta si copia e parte dalla chat di Instagram.
  const [diretto, setDiretto] = useState(false);
  const [testo, setTesto] = useState("");
  const [copiato, setCopiato] = useState(false);
  const [scelti, setScelti] = useState<string[]>([]);
  const [f, setF] = useState({ messaggio: "", nome: "", attivita: "", contatto: "", sito: "" });
  const contattoT = f.contatto.trim(), cifreT = contattoT.replace(/\D/g, "");
  const eTel = cifreT.length >= 7 && cifreT.length <= 15 && /^[+\d\s().-]+$/.test(contattoT);
  const eIg = !eTel && /^@?[A-Za-z0-9._]{4,30}$/.test(contattoT) && /[A-Za-z_]/.test(contattoT);
  const [chiamata] = useState(true);
  const [budget, setBudget] = useState("");
  const [fasce, setFasce] = useState<Fascia[]>([{ giorno: day(1), fascia: "pomeriggio" }]);
  const [consenso, setConsenso] = useState(false);
  const [stato, setStato] = useState<"form" | "invio" | "ok" | "copiato">("form");
  const [errore, setErrore] = useState("");
  const t0 = useRef(Date.now());
  const modulo = useRef<HTMLElement>(null);
  const [inModulo, setInModulo] = useState(false);

  // La bozza resta su questo telefono: se la pagina si ricarica (succede spesso dentro Instagram) non si perde quello che si è scritto.
  useEffect(() => {
    try {
      const b = JSON.parse(localStorage.getItem(BOZZA) || "null");
      if (b && typeof b === "object") {
        setF((p) => ({ ...p, messaggio: String(b.messaggio || "").slice(0, 1500), nome: String(b.nome || "").slice(0, 80), attivita: String(b.attivita || "").slice(0, 100), contatto: String(b.contatto || "").slice(0, 120) }));
        if (Array.isArray(b.scelti)) setScelti(b.scelti.filter((x: unknown) => typeof x === "string").slice(0, 12));
      }
    } catch { /* senza bozza */ }
  }, []);
  useEffect(() => {
    try {
      if (stato === "ok") localStorage.removeItem(BOZZA);
      else localStorage.setItem(BOZZA, JSON.stringify({ messaggio: f.messaggio, nome: f.nome, attivita: f.attivita, contatto: f.contatto, scelti }));
    } catch { /* memoria non disponibile */ }
  }, [f.messaggio, f.nome, f.attivita, f.contatto, scelti, stato]);
  useEffect(() => {
    const el = modulo.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((e) => setInModulo(e[0].isIntersecting), { rootMargin: "0px 0px -35% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [cfg, stato]);

  useEffect(() => {
    const locale = () => { setCfg(LOCALE); setDiretto(true); };
    fetch("/api/richiesta").then(async (r) => {
      const j = r.ok ? await r.json() : null;
      if (j && j.attiva === true && Array.isArray(j.prodotti)) { setCfg(j); setScelti((p) => p.filter((id) => j.prodotti.some((x: Prodotto) => x.id === id))); }
      else locale();
    }).catch(locale);
  }, []);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const tocca = (id: string) => setScelti((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const invia = async () => {
    if (stato === "invio" || !cfg) return;
    if (diretto) {
      const nomi = cfg.prodotti.filter((p) => scelti.includes(p.id)).map((p) => p.nome);
      if (!nomi.length && f.messaggio.trim().length < 10) return setErrore("Scegli che cosa ti serve o raccontalo in due righe.");
      if (f.nome.trim().length < 2) return setErrore("Scrivi come ti chiami.");
      const t = ["Ciao Gabriel, sono " + f.nome.trim() + (f.attivita.trim() ? " (" + f.attivita.trim() + ")" : "") + ".", nomi.length ? "Mi serve: " + nomi.join(", ") + "." : "", f.messaggio.trim()].filter(Boolean).join("\n");
      setErrore(""); setTesto(t); setCopiato(await copia(t)); setStato("copiato"); window.scrollTo(0, 0);
      return;
    }
    if (!scelti.length && f.messaggio.trim().length < 10) return setErrore("Scegli che cosa ti serve o raccontalo in due righe.");
    if (f.nome.trim().length < 2) return setErrore("Scrivi come ti chiami.");
    if (!eTel && !eIg) return setErrore("Scrivi il tuo numero di telefono o il tuo nome Instagram.");
    if (!consenso) return setErrore("Metti la spunta qui sopra: mi serve per poterti rispondere.");
    setErrore(""); setStato("invio");
    try {
      const r = await fetch("/api/richiesta", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...f, messaggio: ((budget ? "Budget indicativo: " + budget + ".\n" : "") + f.messaggio).slice(0, 1500), prodotti: scelti, chiamata: chiamata && !eIg, fasce: chiamata && !eIg ? fasce : [], consenso: true, ms: Date.now() - t0.current }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { setStato("ok"); window.scrollTo(0, 0); return; }
      setErrore(typeof j.errore === "string" && r.status < 500 ? j.errore : "Non sono riuscito a mandare la richiesta. Riprova tra poco.");
    } catch { setErrore("Non sono riuscito a mandare la richiesta. Controlla la connessione e riprova."); }
    setStato("form");
  };

  const ig = cfg ? cfg.instagram : "gab.riel.it";
  // La testa: carta chiara, curve di livello, la domanda grande. Il venom è l'evidenziatore.
  const testa = (stato: [string, boolean], a: string, b: string | undefined, sotto: ReactNode) => (
    <section className={"lp4-hero" + (FOTO ? " con-foto" : "")}>
      <Valle />
      <div className="lp4-pin" aria-hidden="true"><i /><span>Tirano</span></div>
      {FOTO && <img className="lp4-me" src="./io.webp" alt="Gabriel" width={832} height={1248} decoding="async" />}
      <header className="lp4-top">
        <span className="lp4-mark" aria-label="Gabriel">G<i /></span>
        <a className="lp4-ig" href={"https://instagram.com/" + ig} rel="noopener noreferrer">@{ig}</a>
      </header>
      <div className="lp4-leg"><span>46°13′N 10°10′E</span><span><i className={"dot" + (stato[1] ? " on" : "")} aria-hidden="true" />{stato[0]}</span></div>
      <div className="lp4-body">
        <h1 className="lp4-h">{b ? <><span className="s">{a}</span> <span className="g"><mark>{b}</mark></span></> : <span className="g"><mark>{a}</mark></span>}</h1>
        {sotto}
      </div>
    </section>
  );
  const piede = (
    <footer className="lp4-foot">
      <div className="lp4-word" aria-hidden="true"><span>Gab</span><b>riel</b></div>
      <p>Video, spot e agenti AI. Tirano, Valtellina. <a href={"https://instagram.com/" + ig} rel="noopener noreferrer">@{ig}</a></p>
      {cfg && !diretto && <p className="lp4-legal">{cfg.titolare}</p>}
    </footer>
  );
  if (cfg === null) return <main className="lp4">{testa(["Un momento", false], "Che cosa", "ti serve?", null)}</main>;
  if (stato === "copiato") return (
    <main className="lp4">
      {testa(["Rispondo su Instagram", true], copiato ? "Copiato." : "Quasi fatto.", undefined, <>
        <p className="lp4-sub">{copiato ? "La tua richiesta è copiata. Apri la chat, tieni premuto nel campo del messaggio e scegli Incolla." : "Copia il testo qui sotto, poi apri la chat e incollalo nel messaggio."}</p>
        <textarea className="input lp4-testo" readOnly rows={5} value={testo} aria-label="La tua richiesta" onFocus={(e) => e.target.select()} />
        <a className="btn lp-send" href={"https://ig.me/m/" + ig} rel="noopener noreferrer">Apri la chat su Instagram</a>
        <p className="lp-note"><button type="button" className="lp4-link" onClick={async () => setCopiato(await copia(testo))}>Copia di nuovo</button> · <button type="button" className="lp4-link" onClick={() => setStato("form")}>Torna a modificare</button></p>
      </>)}
      {piede}
    </main>
  );
  if (stato === "ok") return (
    <main className="lp4">
      {testa(["Richiesta arrivata", true], "Ricevuto.", undefined, <>
        <p className="lp4-sub">Grazie {f.nome.trim().split(/\s+/)[0]}. Leggo io la tua richiesta e {eIg ? "ti scrivo su Instagram." : "ti scrivo su WhatsApp per confermare la chiamata."}</p>
        {chiamata && !eIg && <p className="lp4-sub">L'orario della chiamata vale quando te lo confermo io.</p>}
        <a className="btn lp-send" href={"https://instagram.com/" + ig} rel="noopener noreferrer">Intanto guarda i miei lavori</a>
      </>)}
      {piede}
    </main>
  );
  const nomiScelti = cfg.prodotti.filter((p) => scelti.includes(p.id)).map((p) => p.nome);
  return (
    <main className="lp4">
      {testa([diretto ? "Rispondo su Instagram" : "Richieste aperte", true], "Che cosa", "ti serve?", <>
        <p className="lp4-sub">{cfg.sottotitolo || SUB}</p>
        <a className="lp4-go" href="#scegli"><span>Dimmelo in due minuti</span><i aria-hidden="true" /></a>
      </>)}

      <section className="lp4-dark" id="scegli">
        <Valle dark />
        <h2 className="lp4-k">Tocca quello che ti serve. Anche più di una.</h2>
        <div className="lp-opts">
          {cfg.prodotti.map((p) => (
            <button key={p.id} type="button" className="lp-opt" aria-pressed={scelti.includes(p.id)} onClick={() => tocca(p.id)}>
              <i className="lp-box" aria-hidden="true" />
              <div><b>{p.nome}</b>{p.descr && <span>{p.descr}</span>}</div>
            </button>
          ))}
        </div>
        <p className="lp-note">Vuoi vedere come risponde un agente? <a href="./demo/">Prova la demo</a>.</p>
        <h2 className="lp4-k lp4-k2">Poi che cosa succede</h2>
        <ol className="lp4-steps">{PASSI.map(([a, b], i) => <li key={a}><b>{a}</b><span>{diretto && i === 1 ? "Di persona, nella chat di Instagram." : b}</span></li>)}</ol>
        <div className="lp4-band" aria-hidden="true"><Nastro voci={COSE} cls="s" /><Nastro voci={PAESI} cls="g" /></div>
      </section>

      <section className="lp4-form" id="modulo" ref={modulo}>
          {nomiScelti.length > 0 && <p className="lp4-scelti">Hai scelto <b>{nomiScelti.join(", ")}</b>.</p>}
          <h2 className="lp-q">Raccontami in due righe</h2>
          <p className="lp-hint">Che attività hai e che cosa vorresti ottenere: più clienti, farti conoscere, rispondere più in fretta. Anche due parole vanno bene.</p>
          <textarea className="input" rows={4} maxLength={1500} value={f.messaggio} onChange={set("messaggio")} aria-label="Raccontami in due righe" />

          <h2 className="lp-q">{diretto ? "Chi sei?" : "Come ti trovo?"}</h2>
          <p className="lp-hint">{diretto ? "Ti rispondo io, nella chat." : "Il numero mi serve solo per chiamarti. Niente pubblicità e non lo do a nessuno."}</p>
          <label className="field"><span>Come ti chiami</span><input className="input" maxLength={80} autoComplete="name" value={f.nome} onChange={set("nome")} /></label>
          <label className="field"><span>La tua attività (se ne hai una)</span><input className="input" maxLength={100} autoComplete="organization" value={f.attivita} onChange={set("attivita")} /></label>
          {!diretto && <label className="field"><span>Il tuo numero, oppure il tuo nome Instagram</span><input className="input" maxLength={40} type="text" autoComplete="tel" autoCapitalize="none" value={f.contatto} onChange={set("contatto")} /></label>}
          {!diretto && <label className="field"><span>Budget indicativo (se ce l'hai già in mente)</span><select className="input" value={budget} onChange={(e) => setBudget(e.target.value)}>{BUDGET.map((b) => <option key={b} value={b}>{b || "Ne parliamo in chiamata"}</option>)}</select></label>}
          <div className="lp-trap" aria-hidden="true"><label>Sito<input tabIndex={-1} autoComplete="off" value={f.sito} onChange={set("sito")} /></label></div>

          {cfg.chiamate && !diretto && !eIg && (
            <>
              <h2 className="lp-q">Quando posso chiamarti?</h2>
              <p className="lp-hint">Prima una chiamata breve per capire il progetto, poi ci vediamo dal vivo. L'orario vale quando te lo confermo io.</p>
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

          {!diretto && <label className="lp-check">
            <input type="checkbox" checked={consenso} onChange={(e) => setConsenso(e.target.checked)} />
            <i className="lp-box" aria-hidden="true" />
            <span>Ho letto come vengono usati i miei dati e voglio essere ricontattato.</span>
          </label>}
          {errore && <p className="lp-err" role="alert">{errore}</p>}
          <button type="button" className="btn lp-send" disabled={stato === "invio"} onClick={invia}>{diretto ? "Copia e continua su Instagram" : stato === "invio" ? "Mando la richiesta…" : "Chiedi la chiamata"}</button>
          {!diretto && <p className="lp-note lp4-rass">Nessun impegno e nessun costo: prima ci parliamo, poi decidi tu.</p>}
          {diretto && <p className="lp-note">Qui non salvo niente: il messaggio lo mandi tu, dalla tua chat.</p>}
          {!diretto && <details>
            <summary>Come vengono usati i tuoi dati</summary>
            <p>Li riceve {cfg.titolare}, che li usa solo per rispondere alla tua richiesta e, se lo chiedi, per fissare una chiamata. Non li passa ad altri, salvo i servizi tecnici che ospitano il sito e il suo archivio e quelli che gli recapitano l'avviso della richiesta (notifiche e WhatsApp). Li tiene per dodici mesi dall'ultimo contatto, poi li cancella. Puoi chiedere in ogni momento di vederli, correggerli o farli cancellare scrivendo a <a href={"mailto:" + cfg.email}>{cfg.email}</a>.</p>
          </details>}
      </section>
      {piede}
      {/* La barra che accompagna: compare dopo la prima scelta e sparisce quando il modulo è in vista. */}
      <div className={"lp4-bar" + (scelti.length > 0 && !inModulo ? " on" : "")} aria-hidden={!(scelti.length > 0 && !inModulo)}>
        <span>{scelti.length === 1 ? "1 scelta" : scelti.length + " scelte"}</span>
        <a href="#modulo" tabIndex={scelti.length > 0 && !inModulo ? 0 : -1}>Continua</a>
      </div>
    </main>
  );
}
