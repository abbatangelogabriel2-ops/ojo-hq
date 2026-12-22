// Pagina pubblica da mettere in bio: una domanda («Che cosa ti serve?») e le risposte da toccare.
// Manda la richiesta al server; in REGIA arriva come «nuova». Un appuntamento esiste solo dopo la conferma di Gabriel.
import { type MutableRefObject, type ReactNode, useEffect, useRef, useState } from "react";
import { FINE_FASCIA, leggiContatto } from "../../api/_contatto";
import { type Comandi, scena } from "./scena";

type Prodotto = { id: string; nome: string; descr: string };
type Cfg = { attiva: boolean; sottotitolo: string; prodotti: Prodotto[]; chiamate: boolean; instagram: string; titolare: string; email: string };
type Fascia = { giorno: string; fascia: string };
type Errore = { testo: string; campo?: string };
const FASCE: [string, string, string][] = [["mattina", "Mattina", "9–12"], ["pranzo", "Pranzo", "12–14"], ["pomeriggio", "Pomeriggio", "14–18"], ["sera", "Sera", "18–21"]];
const p2 = (n: number) => String(n).padStart(2, "0");
const day = (plus: number) => { const d = new Date(); d.setDate(d.getDate() + plus); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const BOZZA = "richiesta-bozza", BOZZA_GIORNI = 7;
// La pagina si vede subito, senza aspettare il server: questi sono i testi di partenza, uguali a quelli di api/richiesta.ts.
const PARTENZA: Cfg = { attiva: true, sottotitolo: "", chiamate: true, instagram: "gab.riel.it", titolare: "Gabriel", email: "",
  prodotti: [{ id: "video-mese", nome: "Video per i social, ogni mese", descr: "Li penso, li giro e li monto io. Tu pubblichi." }, { id: "spot", nome: "Uno spot o un video speciale", descr: "Per un lancio, un evento, una stagione." },
    { id: "agente", nome: "Un agente AI", descr: "Risponde ai tuoi clienti o sbriga lavoro al posto tuo, anche quando sei chiuso." }, { id: "sito", nome: "Un sito internet", descr: "Una pagina che spiega cosa fai e ti porta richieste." }, { id: "non-so", nome: "Non lo so ancora", descr: "Raccontami l'attività e ti dico io da dove partire." }] };
const copia = async (t: string) => {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* provo il modo vecchio */ }
  try { const a = document.createElement("textarea"); a.value = t; a.setAttribute("readonly", ""); a.style.position = "fixed"; a.style.opacity = "0"; document.body.appendChild(a); a.select(); const ok = document.execCommand("copy"); a.remove(); return ok; } catch { return false; }
};
/** Un tempo massimo per le chiamate: sui telefoni vecchi AbortSignal.timeout non c'è. */
const tempo = (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
const PASSI: [string, string][] = [["Scegli e proponi un orario", "Due minuti, senza impegno."], ["Ti chiamo io", "Una chiamata breve per capire il progetto."], ["Ci vediamo dal vivo", "Con un'idea chiara e un prezzo chiaro."]];
const BUDGET = ["", "Meno di 500 €", "500–1.000 €", "1.000–2.000 €", "Più di 2.000 €"];
/** Una fascia di oggi già finita non si può proporre. */
const passata = (giorno: string, fascia: string) => giorno === day(0) && new Date().getHours() >= (FINE_FASCIA[fascia] ?? 24);
const SUB = "Video, spot e agenti AI per le attività della Valtellina. Dimmi che cosa ti serve: ti rispondo io.";

/** La valle dietro a tutta la pagina: l'immagine ferma si vede subito, poi la scheda grafica la rende viva (scena.ts). */
function Valle({ cmd }: { cmd: MutableRefObject<Comandi | null> }) {
  const qui = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const pagina = qui.current?.closest<HTMLElement>(".lp4");
    if (!pagina) return;
    const s = scena(pagina); cmd.current = s;
    return () => { cmd.current = null; s.fine(); };
  }, []);
  return (
    <>
      <div className="lp4-scena" ref={qui} aria-hidden="true">
        <picture><source media="(min-aspect-ratio: 105/100)" srcSet="/valle/giorno-pc.webp" /><img src="/valle/giorno-tel.webp" alt="" decoding="async" /></picture>
        <canvas />
      </div>
      <div className="lp4-segni" aria-hidden="true">
        {["Tirano", "Sondrio", "Bormio", "Morbegno", "Teglio"].map((l) => <span key={l} data-luogo={l} className={l === "Tirano" ? "qui" : undefined}><i /><b>{l === "Tirano" ? "Tirano, sono qui" : l}</b></span>)}
      </div>
    </>
  );
}
/** Poche risposte da toccare: più veloce di un menu a tendina, soprattutto con il pollice. */
function Tocca({ nome, voci, valore, onScegli, spenta, ...resto }: { nome: string; voci: [string, string, string?][]; valore: string; onScegli: (v: string) => void; spenta?: (v: string) => boolean; id?: string; className?: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) {
  return (
    <div {...resto} className={"lp-tocca " + (resto.className ?? "")} role="group" aria-label={nome} tabIndex={-1}>
      {voci.map(([v, a, b]) => <button key={v} type="button" aria-pressed={v === valore} disabled={spenta?.(v)} onClick={() => onScegli(v)}><b>{a}</b>{b && <span>{b}</span>}</button>)}
    </div>
  );
}
const giornoCorto = (g: string) => new Date(g + "T12:00:00").toLocaleDateString("it-IT", { weekday: "short" });
/** Il giorno e l'ora della chiamata: i prossimi sette giorni si toccano, per gli altri c'è il calendario del telefono. */
function Quando({ n, x, onCambia, segno }: { n: number; x: Fascia; onCambia: (x: Fascia) => void; segno: Record<string, unknown> }) {
  const oggi = FASCE.some(([v]) => !passata(day(0), v)) ? 0 : 1, vicini = Array.from({ length: 7 }, (_, i) => day(i + oggi));
  const [altro, setAltro] = useState(false);
  const fuori = !vicini.includes(x.giorno), scegli = (giorno: string) => onCambia({ giorno, fascia: passata(giorno, x.fascia) ? FASCE.find(([v]) => !passata(giorno, v))?.[0] ?? x.fascia : x.fascia });
  return (
    <div className="lp-quando">
      <Tocca {...segno} className="giorni" nome={"Giorno, proposta " + n} valore={altro || fuori ? "altro" : x.giorno} onScegli={(v) => { setAltro(v === "altro"); if (v !== "altro") scegli(v); }}
        voci={[...vicini.map((g): [string, string, string] => [g, String(Number(g.slice(8))), giornoCorto(g)]), ["altro", "Altro", "giorno"]]} />
      {(altro || fuori) && <input className="input" type="date" min={day(0)} max={day(60)} value={x.giorno} aria-label={"Data, proposta " + n} onChange={(e) => scegli(e.target.value)} />}
      <Tocca className="ore" nome={"Orario, proposta " + n} valore={x.fascia} onScegli={(fascia) => onCambia({ ...x, fascia })} spenta={(v) => passata(x.giorno, v)} voci={FASCE} />
    </div>
  );
}

export default function App() {
  const [cfg, setCfg] = useState<Cfg>(PARTENZA);
  const [pronto, setPronto] = useState(false);
  // Senza server (chiavi non ancora messe, o pagina spenta da REGIA) la pagina funziona lo stesso: la richiesta si copia e parte dalla chat di Instagram.
  const [diretto, setDiretto] = useState(false);
  const [testo, setTesto] = useState("");
  const [copiato, setCopiato] = useState(false);
  const [scelti, setScelti] = useState<string[]>([]);
  const [f, setF] = useState({ messaggio: "", nome: "", attivita: "", contatto: "", vuoto: "" });
  const contatto = leggiContatto(f.contatto), eTel = contatto?.tipo === "telefono", eIg = contatto?.tipo === "instagram";
  const [budget, setBudget] = useState("");
  const [fasce, setFasce] = useState<Fascia[]>([{ giorno: day(1), fascia: "pomeriggio" }]);
  const [consenso, setConsenso] = useState(false);
  const [stato, setStato] = useState<"form" | "invio" | "ok" | "copiato">("form");
  const [errore, setErrore] = useState<Errore | null>(null);
  // Se il server non prende la richiesta, si può mandare lo stesso dalla chat di Instagram: nessuno resta a mani vuote.
  const [riserva, setRiserva] = useState(false);
  const t0 = useRef(Date.now());
  const modulo = useRef<HTMLElement>(null);
  const [inModulo, setInModulo] = useState(false);
  const luce = useRef<Comandi | null>(null);

  // La bozza resta su questo telefono: se la pagina si ricarica (succede spesso dentro Instagram) non si perde quello che si è scritto.
  useEffect(() => {
    try {
      const b = JSON.parse(localStorage.getItem(BOZZA) || "null");
      if (b && typeof b === "object" && Date.now() - Number(b.quando || 0) > BOZZA_GIORNI * 864e5) localStorage.removeItem(BOZZA);
      else if (b && typeof b === "object") {
        setF((p) => ({ ...p, messaggio: String(b.messaggio || "").slice(0, 1500), nome: String(b.nome || "").slice(0, 80), attivita: String(b.attivita || "").slice(0, 100), contatto: String(b.contatto || "").slice(0, 120) }));
        if (Array.isArray(b.scelti)) setScelti(b.scelti.filter((x: unknown) => typeof x === "string").slice(0, 8));
      }
    } catch { /* senza bozza */ }
    // Chi arriva dalla demo trova già scelto quello che ha appena provato.
    const voluto = new URLSearchParams(location.search).get("scelta") ?? "";
    if (/^[a-z0-9-]{1,40}$/.test(voluto)) setScelti((p) => (p.includes(voluto) ? p : [...p, voluto]));
  }, []);
  useEffect(() => {
    try {
      if (stato === "ok" || !(f.messaggio || f.nome || f.attivita || f.contatto || scelti.length)) localStorage.removeItem(BOZZA);
      else localStorage.setItem(BOZZA, JSON.stringify({ messaggio: f.messaggio, nome: f.nome, attivita: f.attivita, contatto: f.contatto, scelti, quando: Date.now() }));
    } catch { /* memoria non disponibile */ }
  }, [f.messaggio, f.nome, f.attivita, f.contatto, scelti, stato]);
  useEffect(() => {
    const el = modulo.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((e) => setInModulo(e[0].isIntersecting), { rootMargin: "0px 0px -35% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [stato]);

  useEffect(() => {
    const scegliTra = (prodotti: Prodotto[]) => setScelti((p) => p.filter((id) => prodotti.some((x) => x.id === id)));
    const locale = () => { setDiretto(true); setPronto(true); scegliTra(PARTENZA.prodotti); };
    fetch("/api/richiesta", { signal: tempo(10000) }).then(async (r) => {
      const j = r.ok ? await r.json() : null;
      if (j && j.attiva === true && Array.isArray(j.prodotti) && j.prodotti.length) { setCfg(j); setPronto(true); scegliTra(j.prodotti); }
      else locale();
    }).catch(locale);
  }, []);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const tocca = (id: string) => { if (!scelti.includes(id)) luce.current?.lampo(); setScelti((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])); };

  // Dopo l'invio la pagina è più corta: si torna in cima quando la schermata nuova c'è già, e subito (uno scorrimento lento si fermerebbe a metà).
  useEffect(() => { if (stato === "ok" || stato === "copiato") window.scrollTo({ top: 0, behavior: "instant" }); }, [stato]);

  /** Ferma l'invio, dice che cosa manca e porta il dito sul campo giusto. */
  const manca = (testo: string, campo?: string) => {
    setErrore({ testo, campo });
    const el = campo ? document.getElementById("c-" + campo) : null;
    if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.focus({ preventScroll: true }); }
  };
  /** La stessa richiesta scritta come messaggio, pronta da incollare nella chat di Instagram. */
  const suInstagram = async () => {
    const nomi = cfg.prodotti.filter((p) => scelti.includes(p.id)).map((p) => p.nome);
    const t = ["Ciao Gabriel, sono " + f.nome.trim() + (f.attivita.trim() ? " (" + f.attivita.trim() + ")" : "") + ".", nomi.length ? "Mi serve: " + nomi.join(", ") + "." : "", budget ? "Budget indicativo: " + budget + "." : "", f.messaggio.trim(), eTel ? "Il mio numero: " + f.contatto.trim() : ""].filter(Boolean).join("\n");
    setErrore(null); setTesto(t); setCopiato(await copia(t)); setStato("copiato");
  };

  const invia = async () => {
    if (stato === "invio") return;
    if (!scelti.length && f.messaggio.trim().length < 10) return manca("Scegli che cosa ti serve nella lista qui sopra, oppure raccontamelo in due righe.", "messaggio");
    if (f.nome.trim().length < 2) return manca("Scrivi come ti chiami.", "nome");
    if (diretto) return suInstagram();
    if (!eTel && !eIg) return manca(contatto ? "Per chiamarti mi serve il numero, oppure il tuo nome Instagram." : "Scrivi il numero completo di prefisso, oppure il tuo nome Instagram.", "contatto");
    const orari = cfg.chiamate && !eIg ? fasce : [];
    for (const [i, x] of orari.entries()) {
      if (!x.giorno || x.giorno < day(0) || x.giorno > day(60)) return manca("Scegli un giorno, da oggi ai prossimi due mesi.", "giorno-" + (i + 1));
      if (passata(x.giorno, x.fascia)) return manca("Quell'orario di oggi è già passato: scegline un altro.", "giorno-" + (i + 1));
    }
    if (!consenso) return manca("Metti la spunta: mi serve per poterti rispondere.", "consenso");
    setErrore(null); setRiserva(false); setStato("invio");
    let perche = "Non sono riuscito a mandare la richiesta. Controlla la connessione e riprova.";
    try {
      const r = await fetch("/api/richiesta", { method: "POST", headers: { "content-type": "application/json" }, signal: tempo(20000),
        body: JSON.stringify({ nome: f.nome, attivita: f.attivita, contatto: f.contatto, vuoto: f.vuoto, messaggio: ((budget ? "Budget indicativo: " + budget + ".\n" : "") + f.messaggio).slice(0, 1500), prodotti: scelti, chiamata: orari.length > 0, fasce: orari, consenso: true, ms: Date.now() - t0.current }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { setStato("ok"); setTimeout(() => luce.current?.lampo(), 500); return; }
      perche = typeof j.errore === "string" && r.status < 500 ? j.errore : "Il modulo in questo momento non risponde.";
      setRiserva(r.status >= 429);
    } catch { setRiserva(true); }
    setErrore({ testo: perche }); setStato("form");
  };

  const ig = cfg.instagram;
  // L'errore si legge sotto il campo che lo riguarda; quelli generali sotto il pulsante di invio.
  const avviso = (campo?: string) => (errore && errore.campo === campo ? <p className="lp-err" id={campo ? "e-" + campo : undefined} role="alert">{errore.testo}</p> : null);
  const segno = (campo: string) => ({ id: "c-" + campo, "aria-invalid": errore?.campo === campo || undefined, "aria-describedby": errore?.campo === campo ? "e-" + campo : undefined });
  // La testa: la domanda grande sulla carta, e la valle vera dietro. Il venom è l'evidenziatore.
  const testa = (stato: [string, boolean], a: string, b: string | undefined, sotto: ReactNode) => (
    <>
      <Valle cmd={luce} />
      <section className="lp4-hero">
        <header className="lp4-top">
          <span className="lp4-mark" role="img" aria-label="Gabriel">G<i /></span>
          <a className="lp4-ig" href={"https://instagram.com/" + ig} rel="noopener noreferrer">@{ig}</a>
        </header>
        <div className="lp4-body">
          <h1 className="lp4-h">{b ? <><span className="s">{a}</span> <span className="g"><mark>{b}</mark></span></> : <span className="g"><mark>{a}</mark></span>}</h1>
          <div className="lp4-lato">
            {sotto}
            <p className="lp4-leg"><i className={"dot" + (stato[1] ? " on" : "")} aria-hidden="true" />{stato[0]}</p>
          </div>
        </div>
      </section>
    </>
  );
  const piede = (
    <footer className="lp4-foot">
      <div className="lp4-word" aria-hidden="true"><span>Gab</span><b>riel</b></div>
      <p>Video, spot e agenti AI. Tirano, Valtellina. <a href={"https://instagram.com/" + ig} rel="noopener noreferrer">@{ig}</a></p>
      <p className="lp4-legal">{!diretto && <>{cfg.titolare}. </>}Il rilievo è quello vero della valle: dati Copernicus EU-DEM e USGS SRTM.</p>
    </footer>
  );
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
        <p className="lp4-sub">Grazie {f.nome.trim().split(/\s+/)[0]}. Leggo io la tua richiesta e {eIg ? "ti scrivo su Instagram." : cfg.chiamate ? "ti scrivo su WhatsApp per confermare la chiamata." : "ti richiamo io."}</p>
        {cfg.chiamate && !eIg && <p className="lp4-sub">L'orario della chiamata vale quando te lo confermo io.</p>}
        <a className="btn lp-send" href={"https://instagram.com/" + ig} rel="noopener noreferrer">Intanto guarda i miei lavori</a>
      </>)}
      {piede}
    </main>
  );
  const nomiScelti = cfg.prodotti.filter((p) => scelti.includes(p.id)).map((p) => p.nome);
  return (
    <main className="lp4">
      {testa([!pronto ? "Un momento" : diretto ? "Rispondo su Instagram" : "Richieste aperte", pronto], "Che cosa", "ti serve?", <>
        <p className="lp4-sub">{cfg.sottotitolo || SUB}</p>
        <a className="lp4-go" href="#scegli"><span>Dimmelo in due minuti</span><i aria-hidden="true" /></a>
      </>)}

      <section className="lp4-dark" id="scegli">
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
      </section>

      <section className="lp4-form" id="modulo" ref={modulo}>
          {nomiScelti.length > 0 && <p className="lp4-scelti">Hai scelto <b>{nomiScelti.join(", ")}</b>.</p>}
          <h2 className="lp-q">Raccontami in due righe</h2>
          <p className="lp-hint">Che attività hai e che cosa vorresti ottenere: più clienti, farti conoscere, rispondere più in fretta. Anche due parole vanno bene.</p>
          <textarea className="input" rows={4} maxLength={1400} value={f.messaggio} onChange={set("messaggio")} aria-label="Raccontami in due righe" {...segno("messaggio")} />
          {avviso("messaggio")}

          <h2 className="lp-q">{diretto ? "Chi sei?" : "Come ti trovo?"}</h2>
          <p className="lp-hint">{diretto ? "Ti rispondo io, nella chat." : "Il numero mi serve solo per chiamarti. Niente pubblicità, e non lo vendo a nessuno."}</p>
          <label className="field"><span>Come ti chiami</span><input className="input" maxLength={80} autoComplete="name" value={f.nome} onChange={set("nome")} {...segno("nome")} /></label>
          {avviso("nome")}
          <label className="field"><span>La tua attività (se ne hai una)</span><input className="input" maxLength={100} autoComplete="organization" value={f.attivita} onChange={set("attivita")} /></label>
          {!diretto && <label className="field"><span>Il tuo numero, oppure il tuo nome Instagram</span><input className="input" maxLength={80} type="text" autoComplete="tel" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={f.contatto} onChange={set("contatto")} {...segno("contatto")} /></label>}
          {avviso("contatto")}
          {!diretto && <div className="field"><span>Budget indicativo (se ce l'hai già in mente)</span><Tocca className="budget" nome="Budget indicativo" valore={budget} onScegli={setBudget} voci={BUDGET.map((b): [string, string] => [b, b || "Ne parliamo in chiamata"])} /></div>}
          <div className="lp-trap" aria-hidden="true"><label>Lascia vuoto<input name="lascia-vuoto" tabIndex={-1} autoComplete="off" value={f.vuoto} onChange={set("vuoto")} /></label></div>

          {cfg.chiamate && !diretto && !eIg && (
            <>
              <h2 className="lp-q">Quando posso chiamarti?</h2>
              <p className="lp-hint">Prima una chiamata breve per capire il progetto, poi ci vediamo dal vivo. L'orario vale quando te lo confermo io.</p>
              <div>
                {fasce.map((x, i) => (
                  <div key={i}>
                    <Quando n={i + 1} x={x} onCambia={(y) => { setFasce(fasce.map((z, k) => (k === i ? y : z))); if (errore?.campo === "giorno-" + (i + 1)) setErrore(null); }} segno={segno("giorno-" + (i + 1))} />
                    {avviso("giorno-" + (i + 1))}
                  </div>
                ))}
                {fasce.length < 2
                  ? <button type="button" className="btn sm" onClick={() => setFasce([...fasce, { giorno: day(2), fascia: "mattina" }])}>Aggiungi un'altra possibilità</button>
                  : <button type="button" className="btn sm" onClick={() => setFasce(fasce.slice(0, 1))}>Togli la seconda</button>}
              </div>
            </>
          )}

          {!diretto && <label className="lp-check">
            <input type="checkbox" checked={consenso} onChange={(e) => { setConsenso(e.target.checked); if (errore?.campo === "consenso") setErrore(null); }} {...segno("consenso")} />
            <i className="lp-box" aria-hidden="true" />
            <span>Ho letto come vengono usati i miei dati e voglio essere ricontattato.</span>
          </label>}
          {avviso("consenso")}
          {avviso()}
          {riserva && errore && <button type="button" className="btn sm lp-riserva" onClick={suInstagram}>Mandamela su Instagram: il testo è già pronto</button>}
          <button type="button" className="btn lp-send" disabled={stato === "invio"} onClick={invia}>{diretto ? "Copia e continua su Instagram" : stato === "invio" ? "Mando la richiesta…" : "Chiedi la chiamata"}</button>
          {!diretto && <p className="lp-note lp4-rass">Nessun impegno e nessun costo: prima ci parliamo, poi decidi tu.</p>}
          {diretto && <p className="lp-note">Qui non salvo niente: il messaggio lo mandi tu, dalla tua chat.</p>}
          {!diretto && <details>
            <summary>Come vengono usati i tuoi dati</summary>
            <p>Li riceve {cfg.titolare}{cfg.email && <> (<a href={"mailto:" + cfg.email}>{cfg.email}</a>)</>}, che li usa solo per rispondere alla tua richiesta e, se lo chiedi, per fissare una chiamata. Li legge lui e chi lavora con lui.</p>
            <p>Non li vende e non li usa per la pubblicità. Passano solo dai servizi che fanno funzionare il modulo: chi ospita il sito e l'archivio, chi gli recapita l'avviso (notifiche e WhatsApp) e l'intelligenza artificiale che gli prepara un riassunto della richiesta. Alcuni hanno sede fuori dall'Unione Europea, soprattutto negli Stati Uniti.</p>
            <p>Si cancellano da soli dopo dodici mesi. Quando vuoi puoi chiedere di vederli, correggerli, riceverne una copia o farli cancellare: basta scrivere{cfg.email ? <> a <a href={"mailto:" + cfg.email}>{cfg.email}</a></> : " a Gabriel"}. Se qualcosa non ti convince puoi rivolgerti al Garante per la protezione dei dati personali.</p>
            <p>Finché non tocchi «Chiedi la chiamata», quello che scrivi resta solo su questo telefono.</p>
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
