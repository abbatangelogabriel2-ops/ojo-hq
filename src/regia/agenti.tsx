// Agenti: la squadra interna (rapporti del mattino e domande) e gli agenti dei clienti (pagina pubblica).
import { useEffect, useRef, useState } from "react";
import { db, DEMO, refresh, supabase, type Row } from "../shared/db";
import { Field, Gruppo, go, mailHref, num, Seg, Sheet, telHref, toast, useList } from "../shared/kit";

// ───────── La squadra ─────────
const ORDINE = ["regista", "venditore", "contabile", "analista", "custode"] as const;
const NOMI: Record<string, string> = { regista: "Regista", venditore: "Venditore", contabile: "Contabile", analista: "Analista", custode: "Custode" };
const COSA: Record<string, string> = {
  regista: "sceglie la cosa di oggi", venditore: "dice chi risentire e prepara i messaggi", contabile: "tiene i conti e la distanza dal traguardo",
  analista: "legge i numeri dei video", custode: "controlla che tutto giri",
};
const quando = (iso: string) => new Date(iso).toLocaleString("it-IT", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const latest = (rows: Row[]) => { const m: Record<string, Row> = {}; for (const r of rows) if (!m[r.agent]) m[r.agent] = r; return m; };

/** Il rapporto del regista, in cima alla pagina Oggi. Non compare finché la squadra non ha fatto il primo giro. */
export function BriefCard() {
  const { rows } = useList("agent_reports", { order: "created_at", limit: 12 });
  const b = latest(rows).regista;
  if (!b) return null;
  return (
    <button className="card blk-venom mt" style={{ width: "100%", textAlign: "left", cursor: "pointer" }} onClick={() => go("/squadra")}>
      <div className="t-label">Il regista, {quando(b.created_at)}</div>
      <div className="title" style={{ margin: "6px 0 0" }}>{b.title}</div>
    </button>
  );
}

export function Squadra() {
  const { rows, err } = useList("agent_reports", { order: "created_at", limit: 40 });
  const L = latest(rows);
  const [open, setOpen] = useState<string | null>("regista");
  return (
    <>
      <div className="top"><button className="btn sm" onClick={() => go("/altro")}>‹ Altro</button><button className="btn sm" onClick={() => go("/agenti")}>Agenti dei clienti</button></div>
      <div className="brand">Squadra</div>
      <p className="small mute">Cinque agenti leggono REGIA ogni mattina e lasciano qui il loro rapporto. Sotto puoi fare una domanda a uno di loro.</p>
      {err && <p className="small" style={{ color: "var(--amber)" }}>Le tabelle degli agenti non ci sono ancora: va incollato il file SQL in Supabase.</p>}
      <div className="rows mt">
        {ORDINE.map((k) => {
          const r = L[k];
          return (
            <button key={k} className="row" style={{ alignItems: "flex-start" }} onClick={() => setOpen(open === k ? null : k)}>
              <div className="grow" style={{ textAlign: "left" }}>
                <div className="title">{NOMI[k]}{r?.level === "attenzione" && <span style={{ color: "var(--amber)" }} aria-label="da guardare"> ●</span>}</div>
                <div className="sub">{r ? r.title : `Nessun rapporto ancora: ${COSA[k]}.`}</div>
                {open === k && r && <div className="small" style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>{r.body}</div>}
                {open === k && r && <div className="small mute" style={{ marginTop: 6 }}>{quando(r.created_at)}</div>}
              </div>
              <span className="mute">{open === k ? "⌄" : "›"}</span>
            </button>
          );
        })}
      </div>
      <Domanda />
      <div style={{ height: 76 }} />
    </>
  );
}

type Chi = "regista" | "venditore" | "contabile" | "analista";
type Msg = { role: "user" | "assistant"; content: string };

async function chiedi(agent: Chi, messages: Msg[]): Promise<string> {
  if (DEMO || !supabase) return "In anteprima la squadra non risponde: funziona quando l'app è collegata al database e alle chiavi.";
  const { data } = await supabase.auth.getSession();
  const r = await fetch("/api/squadra", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + (data.session?.access_token ?? "") },
    body: JSON.stringify({ agent, messages }),
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 503) return "La squadra non è ancora accesa: mancano le chiavi su Vercel (GUIDA, capitolo Agenti).";
  if (r.status === 429) return "Per oggi hai finito le domande alla squadra.";
  if (r.status === 401 || r.status === 403) return "Non ho potuto verificare il tuo accesso: esci e rientra in REGIA.";
  if (!r.ok) return `Non sono riuscito a rispondere (errore ${r.status}). Riprova tra poco.`;
  if (Array.isArray(j.fatto) && j.fatto.length) refresh();
  return String(j.risposta ?? "");
}

function Domanda() {
  const [chi, setChi] = useState<Chi>("regista");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [testo, setTesto] = useState("");
  const [attesa, setAttesa] = useState(false);
  const fondo = useRef<HTMLDivElement>(null);
  useEffect(() => { if (msgs.length) fondo.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [msgs, attesa]);
  const cambia = (v: Chi) => { setChi(v); setMsgs([]); };
  const invia = async () => {
    const t = testo.trim();
    if (!t || attesa) return;
    const next: Msg[] = [...msgs, { role: "user", content: t }];
    setMsgs(next); setTesto(""); setAttesa(true);
    let risposta: string;
    try { risposta = await chiedi(chi, next.slice(-11)); } catch { risposta = "Non sono riuscito a rispondere. Controlla la connessione e riprova."; }
    setMsgs([...next, { role: "assistant", content: risposta || "Non ho una risposta." }]);
    setAttesa(false);
  };
  return (
    <div className="card mt">
      <div className="t-label">Fai una domanda</div>
      <div className="chips mt">
        {(["regista", "venditore", "contabile", "analista"] as Chi[]).map((k) => <button key={k} type="button" className={"chip" + (chi === k ? " on" : "")} onClick={() => cambia(k)}>{NOMI[k]}</button>)}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }} aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "88%", padding: "8px 12px", borderRadius: 14, whiteSpace: "pre-wrap", background: m.role === "user" ? "var(--venom)" : "var(--bg)", color: m.role === "user" ? "#101010" : "inherit", border: m.role === "user" ? "none" : "1px solid var(--line)" }}>{m.content}</div>
        ))}
        {attesa && <div className="small mute">{NOMI[chi]} sta guardando i dati…</div>}
        <div ref={fondo} />
      </div>
      <form style={{ display: "flex", gap: 8, marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); invia(); }}>
        <input className="input" style={{ flex: 1 }} maxLength={2000} placeholder={`Scrivi al ${NOMI[chi].toLowerCase()}`} value={testo} onChange={(e) => setTesto(e.target.value)} aria-label="Domanda" />
        <button className="btn primary" type="submit" disabled={attesa}>Invia</button>
      </form>
      <p className="small mute" style={{ marginTop: 8 }}>Legge i dati veri di REGIA e li cambia solo se glielo chiedi. Ogni domanda consuma qualche centesimo della tua chiave di Claude.</p>
    </div>
  );
}

// ───────── Gli agenti dei clienti ─────────
const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
const linkOf = (slug: string) => `${location.origin}/agente/?a=${slug}`;
const snippet = (slug: string) => `<script src="${location.origin}/agente.js" data-agente="${slug}" async></script>`;
const copy = async (t: string, ok: string) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch { toast("Non riesco a copiare da qui"); } };
const CAMPI: [string, string, number][] = [
  ["descrizione", "Che cos'è l'attività, in due o tre frasi", 3],
  ["dove", "Dove si trova e come ci si arriva", 2],
  ["orari", "Orari e giorni di chiusura", 3],
  ["servizi", "Servizi e prezzi", 6],
  ["faq", "Le domande che fanno sempre, con la risposta", 6],
  ["note", "Altre cose da sapere", 3],
  ["regole", "Cose che l'agente non deve dire o fare", 3],
];
const CONTATTI: [string, string, string][] = [["telefono", "Telefono", "tel"], ["whatsapp", "WhatsApp (numero con prefisso)", "tel"], ["email", "Email", "email"], ["sito", "Sito", "url"], ["privacy", "Link all'informativa privacy dell'attività", "url"]];

export function AgentiClienti() {
  const { rows: agents, err } = useList("agents", { order: "created_at", asc: true });
  const { rows: leads } = useList("agent_leads", { order: "created_at", limit: 100 });
  const [edit, setEdit] = useState<Row | null>(null);
  const aperti = leads.filter((l) => !l.handled);
  const nome = (id: string) => agents.find((a) => a.id === id)?.name ?? "Agente";
  const fatto = async (l: Row) => { try { await db.update("agent_leads", l.id!, { handled: true }); } catch (e: any) { toast("Errore: " + (e?.message ?? e)); } };
  return (
    <>
      <div className="top"><button className="btn sm" onClick={() => go("/squadra")}>‹ Squadra</button><button className="btn sm primary" onClick={() => setEdit({ active: false, daily_limit: 150, config: {} })}>Nuovo agente</button></div>
      <div className="brand">Agenti dei clienti</div>
      <p className="small mute">Ogni agente risponde ai clienti di un'attività con le informazioni che scrivi qui. Quello che non c'è scritto non lo inventa: propone di lasciare un contatto, che arriva in questa pagina.</p>
      {err && <p className="small" style={{ color: "var(--amber)" }}>Le tabelle degli agenti non ci sono ancora: va incollato il file SQL in Supabase.</p>}
      {aperti.length > 0 && (
        <>
          <div className="t-label mt">Contatti da richiamare ({aperti.length})</div>
          {aperti.map((l) => (
            <div key={l.id} className="card" style={{ marginTop: 8, borderColor: "var(--venom)" }}>
              <div className="title">{l.name || "Senza nome"} <span className="small mute">· {nome(l.agent_id)} · {quando(l.created_at)}</span></div>
              <div className="small" style={{ whiteSpace: "pre-wrap", margin: "6px 0" }}>{l.message}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {l.contact && <a className="btn sm" href={String(l.contact).includes("@") ? mailHref(l.contact) : telHref(l.contact)}>{l.contact}</a>}
                <button className="btn sm primary" onClick={() => fatto(l)}>Fatto</button>
              </div>
            </div>
          ))}
        </>
      )}
      <div className="rows mt">
        {agents.map((a) => (
          <button key={a.id} className="row" onClick={() => setEdit(a)}>
            <div className="grow" style={{ textAlign: "left" }}>
              <div className="title">{a.name}</div>
              <div className="sub">{a.active ? "Acceso" : "Spento"} · /agente/?a={a.slug}</div>
            </div>
            <span className={a.active ? "venom" : "mute"}>{a.active ? "●" : "○"}</span>
          </button>
        ))}
        {agents.length === 0 && !err && <p className="small mute">Nessun agente ancora. Creane uno con le informazioni di un'attività e prova a fargli le domande di un cliente.</p>}
      </div>
      {edit && <AgenteForm a={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function AgenteForm({ a, onClose }: { a: Row; onClose: () => void }) {
  const [r, setR] = useState<Row>({ ...a });
  const [c, setC] = useState<Record<string, any>>({ ...(a.config ?? {}) });
  const [sugg, setSugg] = useState<string>(Array.isArray(a.config?.suggerimenti) ? a.config.suggerimenti.join("\n") : "");
  const [auto, setAuto] = useState(!a.id);
  const [sure, setSure] = useState(false);
  const slug = auto ? slugify(String(r.name ?? "")) : String(r.slug ?? "");
  const save = async () => {
    const name = String(r.name ?? "").trim();
    if (name.length < 2) return toast("Manca il nome dell'attività");
    if (!SLUG.test(slug)) return toast("Il nome nel link: lettere minuscole, numeri e trattini, almeno 3");
    const config: Record<string, any> = { ...c, suggerimenti: sugg.split("\n").map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 5) };
    for (const k of Object.keys(config)) if (typeof config[k] === "string") config[k] = config[k].trim();
    const row = { name, slug, active: Boolean(r.active), daily_limit: Math.min(5000, Math.max(1, Math.round(num(r.daily_limit)) || 150)), config };
    try {
      if (a.id) await db.update("agents", a.id, row); else await db.insert("agents", row);
      toast("Salvato"); onClose();
    } catch (e: any) { toast(/duplicate|unique/i.test(String(e?.message)) ? "C'è già un agente con questo nome nel link" : "Errore: " + (e?.message ?? e)); }
  };
  const remove = async () => { try { await db.remove("agents", a.id!); onClose(); } catch (e: any) { toast("Errore: " + (e?.message ?? e)); } };
  return (
    <Sheet title={a.id ? "Agente" : "Nuovo agente"} onClose={onClose}>
      <Field label="Nome dell'attività"><input className="input" maxLength={80} value={r.name ?? ""} onChange={(e) => setR({ ...r, name: e.target.value })} /></Field>
      <Field label="Nome nel link"><input className="input" maxLength={40} value={slug} onChange={(e) => { setAuto(false); setR({ ...r, slug: e.target.value.toLowerCase() }); }} /></Field>
      <Gruppo label="Stato"><Seg<"off" | "on"> value={r.active ? "on" : "off"} options={[["off", "Spento"], ["on", "Acceso"]]} onChange={(v) => setR({ ...r, active: v === "on" })} /></Gruppo>
      {a.id && (
        <div className="card" style={{ marginTop: 8 }}>
          <div className="small mute" style={{ wordBreak: "break-all" }}>{linkOf(a.slug)}</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            <a className="btn sm" href={linkOf(a.slug)} target="_blank" rel="noopener noreferrer">Apri</a>
            <button className="btn sm" onClick={() => copy(linkOf(a.slug), "Link copiato")}>Copia link</button>
            <button className="btn sm" onClick={() => copy(snippet(a.slug), "Codice copiato")}>Copia codice per il sito</button>
          </div>
        </div>
      )}
      {CAMPI.map(([k, label, rows]) => (
        <Field key={k} label={label}><textarea className="input" rows={rows} maxLength={4000} value={c[k] ?? ""} onChange={(e) => setC({ ...c, [k]: e.target.value })} /></Field>
      ))}
      {CONTATTI.map(([k, label, type]) => (
        <Field key={k} label={label}><input className="input" type={type} maxLength={200} value={c[k] ?? ""} onChange={(e) => setC({ ...c, [k]: e.target.value })} /></Field>
      ))}
      <Field label="Tono (per esempio: cordiale e diretto)"><input className="input" maxLength={120} value={c.tono ?? ""} onChange={(e) => setC({ ...c, tono: e.target.value })} /></Field>
      <Field label="Saluto iniziale"><input className="input" maxLength={300} value={c.saluto ?? ""} onChange={(e) => setC({ ...c, saluto: e.target.value })} /></Field>
      <Field label="Domande suggerite, una per riga (fino a 5)"><textarea className="input" rows={3} maxLength={400} value={sugg} onChange={(e) => setSugg(e.target.value)} /></Field>
      <Field label="Colore del cliente (per esempio #2E7D32)"><input className="input" maxLength={7} value={c.colore ?? ""} onChange={(e) => setC({ ...c, colore: e.target.value })} /></Field>
      <Field label="Messaggi al giorno, al massimo"><input className="input" inputMode="numeric" value={r.daily_limit ?? 150} onChange={(e) => setR({ ...r, daily_limit: e.target.value })} /></Field>
      <button className="btn primary block mt" onClick={save}>Salva</button>
      {a.id && <button className="btn block mt" style={{ color: "var(--red)" }} onClick={() => (sure ? remove() : setSure(true))}>{sure ? "Tocca ancora per eliminare" : "Elimina"}</button>}
    </Sheet>
  );
}
