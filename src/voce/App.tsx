// VOCE: si parla con un tasto, risponde a voce (voce dell'iPhone, oppure ElevenLabs con l'interruttore).
import { useEffect, useRef, useState } from "react";
import { supabase } from "../shared/db";
import { icons, Login, toast, Toaster, useSession } from "../shared/kit";
import { sfera, type Stato } from "./sfera";

type M = { role: "user" | "assistant"; content: string };
type Cfg = { nome: string; cervello: "sonnet" | "haiku"; voce: "iphone" | "eleven"; eleven_voice?: string; cervello_acceso: boolean; eleven: boolean; token: string };

const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* niente */ } } };

async function chiama(path: string, body?: any): Promise<Response> {
  const { data } = await supabase!.auth.getSession();
  return fetch("/api/voce" + path, { method: body === undefined ? "GET" : "POST", headers: { authorization: "Bearer " + (data.session?.access_token ?? ""), "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
}

// ── voce dell'iPhone ──
function vociItaliane() { return (window.speechSynthesis?.getVoices() ?? []).filter((v) => v.lang?.toLowerCase().startsWith("it")); }
function migliore(vs: SpeechSynthesisVoice[]) {
  const pref = store.get("voce_nome");
  return vs.find((v) => v.name === pref) || vs.find((v) => /premium|enhanced|migliorat|siri/i.test(v.name)) || vs.find((v) => /alice|federica|luca|emma/i.test(v.name)) || vs[0];
}
function parlaIphone(testo: string, fine: () => void) {
  const s = window.speechSynthesis;
  if (!s) return fine();
  s.cancel();
  const v = migliore(vociItaliane());
  setTimeout(() => {
  // Frasi corte una dopo l'altra: su iPhone i testi lunghi a volte si interrompono.
  const pezzi = testo.replace(/\s+/g, " ").match(/[^.!?]+[.!?]*/g) ?? [testo];
  pezzi.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p.trim());
    u.lang = "it-IT"; if (v) u.voice = v; u.rate = Number(store.get("voce_vel") || "1.03"); u.pitch = 1;
    if (i === pezzi.length - 1) { u.onend = fine; u.onerror = fine; }
    s.speak(u);
  });
  if (s.paused) s.resume();
  }, 120);
}
/** Su iPhone una pagina può parlare solo se il primo suono parte da un tocco: lo «sblocco» al tocco, poi la risposta può arrivare dopo. */
let sbloccato = false;
const lettore = typeof Audio !== "undefined" ? new Audio() : null;
function sblocca() {
  try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; u.lang = "it-IT"; window.speechSynthesis?.speak(u); } catch { /* niente */ }
  if (lettore && !sbloccato) { lettore.src = "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQxAADB8AhSmxhIIEVCSiJrDCQBTcu3UrAIwUdkRgQbFAZC1CQEwTJ9mjRvBA4UOLD8nKVOWfh+UlK3z/177OXrfOdKl7pyn3Xf//WreyTRUoAWgBgkOAGbZHBgG1OF6zM82DWbZaUmMBptgQhGjsyYqc9ae9XFz280948NMBWInljyzsNRFLPWdnZGWrddDsjK1unuSrVN9jJsK8KuQtQCtMBjCEtImISdNKJOopIpBFpNSMbIHCSRpRR5iakjTiyzLhchUUBwCgyKiweBv/7UsQbg8isVNoMPMjAAAA0gAAABEVFGmgqK////9bP/6XCykxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqq"; lettore.play().then(() => lettore.pause()).catch(() => {}); }
  sbloccato = true;
}

/** Il pulsante per parlare: la sfera cambia movimento con lo stato. */
function Microfono({ stato, etichetta, onTocca }: { stato: Stato; etichetta: string; onTocca: () => void }) {
  const tela = useRef<HTMLCanvasElement>(null), ora = useRef(stato);
  ora.current = stato;
  useEffect(() => (tela.current ? sfera(tela.current, () => ora.current) : undefined), []);
  return <button className={"voce-mic " + stato} onClick={onTocca} aria-label={etichetta}><canvas ref={tela} aria-hidden="true" /><span /></button>;
}

export default function App() {
  const session = useSession();
  if (session === "loading") return <div className="login mute">…</div>;
  if (session === "out") return <Login app="VOCE" />;
  return <><Voce /><Toaster /></>;
}

function Voce() {
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [msgs, setMsgs] = useState<M[]>(() => { try { return JSON.parse(store.get("voce_chat") || "[]").slice(-20); } catch { return []; } });
  const [stato, setStato] = useState<Stato>("fermo");
  const [parziale, setParziale] = useState("");
  const [scrivi, setScrivi] = useState("");
  const [imp, setImp] = useState(false);
  const rec = useRef<any>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

  const carica = () => chiama("").then((r) => r.ok ? r.json() : null).then((j) => j && setCfg(j)).catch(() => {});
  useEffect(() => { carica(); window.speechSynthesis?.getVoices(); }, []);
  useEffect(() => { store.set("voce_chat", JSON.stringify(msgs.slice(-20))); }, [msgs]);

  const stop = () => { window.speechSynthesis?.cancel(); audio.current?.pause(); setStato("fermo"); };
  async function parla(testo: string) {
    setStato("parlo");
    if (cfg?.voce === "eleven") {
      try {
        const r = await chiama("?azione=voce", { testo });
        if (r.ok) {
          const url = URL.createObjectURL(await r.blob());
          const a = lettore ?? new Audio(); audio.current = a; a.src = url;
          a.onended = () => { URL.revokeObjectURL(url); setStato("fermo"); };
          await a.play(); return;
        }
      } catch { /* sotto la voce dell'iPhone */ }
    }
    parlaIphone(testo, () => setStato("fermo"));
  }

  async function manda(testo: string) {
    const t = testo.trim(); if (!t) return;
    sblocca();
    const nuovi: M[] = [...msgs, { role: "user" as const, content: t }].slice(-20);
    while (nuovi.length && nuovi[0].role !== "user") nuovi.shift();
    setMsgs(nuovi); setStato("penso"); setParziale("");
    try {
      const r = await chiama("", { messaggi: nuovi });
      const j = await r.json().catch(() => ({}));
      const risposta = r.ok ? String(j.testo) : String(j.errore || "Qualcosa non va: riprova.");
      setMsgs([...nuovi, { role: "assistant", content: risposta }]);
      parla(risposta);
    } catch { setStato("fermo"); toast("Niente connessione: riprova."); }
  }

  function ascolta() {
    if (stato === "parlo" || stato === "ascolto") { rec.current?.stop?.(); return stop(); }
    sblocca();
    if (!SR) { toast("Qui il microfono diretto non va: usa il microfono della tastiera qui sotto."); return; }
    window.speechSynthesis?.cancel();
    const r = new SR(); rec.current = r;
    r.lang = "it-IT"; r.interimResults = true; r.continuous = false;
    let finale = "";
    r.onresult = (e: any) => { let s = ""; for (let i = 0; i < e.results.length; i++) { s += e.results[i][0].transcript; if (e.results[i].isFinal) finale = s; } setParziale(s); };
    r.onerror = () => { setStato("fermo"); toast("Non ti ho sentito: riprova o scrivi."); };
    r.onend = () => { const t = finale || ""; if (t) manda(t); else setStato("fermo"); };
    setStato("ascolto"); setParziale(""); r.start();
  }

  async function buongiorno() {
    sblocca(); setStato("penso");
    try { const r = await chiama("?azione=mattina", {}); const j = await r.json(); setMsgs((m) => [...m, { role: "assistant", content: j.testo }]); parla(j.testo); }
    catch { setStato("fermo"); }
  }

  const ultimo = [...msgs].reverse().find((m) => m.role === "assistant");
  const etichetta = { fermo: "Tocca e parla", ascolto: "Ti ascolto…", penso: "Ci penso…", parlo: "Tocca per fermarmi" }[stato];
  return (
    <div className="voce">
      <div className="voce-top">
        <div className="brand">{cfg?.nome || "VOCE"}<i>.</i></div>
        <button className="tondo" aria-label="Impostazioni" onClick={() => setImp(true)}>{icons.gear}</button>
      </div>
      {cfg && !cfg.cervello_acceso && <p className="small voce-warn">Manca la chiave di Claude: si mette in REGIA → Altro → Stato del sistema. Intanto funziona solo il buongiorno semplice.</p>}
      <div className="voce-detto">
        {stato === "ascolto" ? <p className="voce-tu">{parziale || "…"}</p> : ultimo ? <p className={ultimo.content.length > 130 ? "lungo" : undefined}>{ultimo.content}</p> : <p>Dimmi i turni della settimana, chiedimi com'è la giornata o fammi una domanda qualsiasi.</p>}
      </div>
      <Microfono stato={stato} etichetta={etichetta} onTocca={ascolta} />
      <div className="voce-label">{etichetta}</div>
      <form className="voce-scrivi" onSubmit={(e) => { e.preventDefault(); manda(scrivi); setScrivi(""); }}>
        <input className="input" placeholder="Oppure scrivi o detta qui" value={scrivi} onChange={(e) => setScrivi(e.target.value)} />
        <button className="btn primary" aria-label="Manda" disabled={!scrivi.trim() || stato === "penso"}>{icons.entrata}</button>
      </form>
      <div className="voce-azioni">
        <button className="btn sm" onClick={buongiorno}>Buongiorno</button>
        <button className="btn sm" onClick={() => manda("Com'è la mia giornata oggi?")}>Oggi</button>
        <button className="btn sm" onClick={() => manda("Cosa ho domani?")}>Domani</button>
        <button className="btn sm" onClick={() => { setMsgs([]); stop(); }}>Ricomincia</button>
      </div>
      {imp && cfg && <Impostazioni cfg={cfg} chiudi={() => { setImp(false); carica(); }} prova={parla} />}
    </div>
  );
}

function Impostazioni({ cfg, chiudi, prova }: { cfg: Cfg; chiudi: () => void; prova: (t: string) => void }) {
  const [nome, setNome] = useState(cfg.nome);
  const [voce, setVoce] = useState(store.get("voce_nome") || "");
  const [vel, setVel] = useState(store.get("voce_vel") || "1.03");
  const [ek, setEk] = useState(""); const [ev, setEv] = useState(cfg.eleven_voice || "");
  const [vs, setVs] = useState<SpeechSynthesisVoice[]>(vociItaliane());
  useEffect(() => { const f = () => setVs(vociItaliane()); window.speechSynthesis?.addEventListener?.("voiceschanged", f); return () => window.speechSynthesis?.removeEventListener?.("voiceschanged", f); }, []);
  const salva = async (b: any) => { const r = await chiama("?azione=impostazioni", b); toast(r.ok ? "Salvato" : "Non salvato"); };
  const base = location.origin + "/api/voce";
  const copia = (t: string) => navigator.clipboard?.writeText(t).then(() => toast("Copiato")).catch(() => toast("Tieni premuto per copiare"));
  return (
    <div className="voce-imp">
      <div className="voce-top"><div className="brand">Impostazioni</div><button className="btn sm" onClick={chiudi}>Chiudi</button></div>

      <div className="card mt">
        <div className="t-label">Come si chiama</div>
        <input className="input mt" value={nome} onChange={(e) => setNome(e.target.value)} />
        <button className="btn sm mt" onClick={() => salva({ nome })}>Salva il nome</button>
      </div>

      <div className="card mt">
        <div className="t-label">Cervello</div>
        <p className="small mute">Sonnet è più sveglio sulle tue cose (circa 5–7 $ al mese). Haiku costa quasi niente (circa 1 $) ma è più semplice.</p>
        <div className="row-btn mt">
          {(["sonnet", "haiku"] as const).map((c) => <button key={c} className={"btn sm" + (cfg.cervello === c ? " primary" : "")} onClick={() => salva({ cervello: c }).then(chiudi)}>{c === "sonnet" ? "Sonnet" : "Haiku"}</button>)}
        </div>
      </div>

      <div className="card mt">
        <div className="t-label">Voce</div>
        <div className="row-btn mt">
          <button className={"btn sm" + (cfg.voce === "iphone" ? " primary" : "")} onClick={() => salva({ voce: "iphone" }).then(chiudi)}>iPhone (gratis)</button>
          <button className={"btn sm" + (cfg.voce === "eleven" ? " primary" : "")} disabled={!cfg.eleven || !cfg.eleven_voice} onClick={() => salva({ voce: "eleven" }).then(chiudi)}>ElevenLabs</button>
        </div>
        <p className="small mute mt">Voce dell'iPhone. Le più belle si scaricano gratis da Impostazioni → Accessibilità → Contenuto letto ad alta voce → Voci → Italiano (scegli una «Migliorata» o «Premium»), poi riapri VOCE.</p>
        <select className="input mt" value={voce} onChange={(e) => { setVoce(e.target.value); store.set("voce_nome", e.target.value); }}>
          <option value="">Scegli da sola</option>
          {vs.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
        </select>
        <label className="small mute mt" style={{ display: "block" }}>Velocità {vel}</label>
        <input type="range" min="0.85" max="1.25" step="0.02" value={vel} onChange={(e) => { setVel(e.target.value); store.set("voce_vel", e.target.value); }} style={{ width: "100%" }} />
        <button className="btn sm mt" onClick={() => prova("Eccomi. Se questa voce ti piace, tienila. Se no, cambiala: non mi offendo. Quasi.")}>Prova la voce</button>
      </div>

      <div className="card mt">
        <div className="t-label">ElevenLabs (quando vuoi)</div>
        <p className="small mute">{cfg.eleven ? "Chiave messa. Non si può rileggere: per cambiarla incollane una nuova." : "Chiave da elevenlabs.io → Developers → API Keys. La provo e la tengo io."}</p>
        <input className="input mt" type="password" autoComplete="off" placeholder="Chiave API di ElevenLabs" value={ek} onChange={(e) => setEk(e.target.value)} />
        <button className="btn sm mt" disabled={!ek.trim()} onClick={async () => { const r = await chiama("?azione=chiave_eleven", { chiave: ek.trim() }); const j = await r.json().catch(() => ({})); toast(r.ok ? "Chiave salvata" : j.errore || "Non salvata"); if (r.ok) { setEk(""); chiudi(); } }}>Prova e salva</button>
        <input className="input mt" placeholder="ID della voce (Voices → la tua voce → ID)" value={ev} onChange={(e) => setEv(e.target.value)} />
        <button className="btn sm mt" disabled={!ev.trim()} onClick={() => salva({ eleven_voice: ev.trim() }).then(chiudi)}>Salva la voce</button>
      </div>

      <div className="card mt">
        <div className="t-label">Sveglia e buongiorno (Comandi dell'iPhone)</div>
        <p className="small mute" style={{ whiteSpace: "normal" }}>Due automazioni nell'app Comandi, una volta sola. Le istruzioni passo passo te le dà Claude in chat. Questi sono i due indirizzi da incollare: tienili per te.</p>
        <button className="btn sm mt" onClick={() => copia(`${base}?sveglia=${cfg.token}`)}>Copia l'indirizzo della sveglia</button>
        <button className="btn sm mt" onClick={() => copia(`${base}?mattina=${cfg.token}`)}>Copia l'indirizzo del buongiorno</button>
        <button className="btn sm mt" onClick={() => { if (confirm("Cambio il codice? Dovrai rimettere i due indirizzi nei Comandi.")) salva({ nuovo_token: true }).then(chiudi); }}>Cambia il codice</button>
      </div>
      <div style={{ height: 60 }} />
    </div>
  );
}
