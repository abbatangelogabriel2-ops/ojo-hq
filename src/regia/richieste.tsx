// Richieste dalla pagina pubblica: si leggono qui e si confermano qui. Un appuntamento nasce solo dalla conferma.
import { useState } from "react";
import { db, type Row } from "../shared/db";
import { Field, Gruppo, go, mailHref, Seg, Sheet, telHref, toast, useList, icons } from "../shared/kit";
import { useSetting } from "./rotta";

// Gli stessi prodotti di partenza che usa il server (api/richiesta.ts) quando non ne hai scritti di tuoi.
const PRODOTTI = [
  { id: "video-mese", nome: "Video per i social, ogni mese", descr: "Li penso, li giro e li monto io. Tu pubblichi." },
  { id: "spot", nome: "Uno spot o un video speciale", descr: "Per un lancio, un evento, una stagione." },
  { id: "agente", nome: "Un agente AI", descr: "Risponde ai tuoi clienti o sbriga lavoro al posto tuo, anche quando sei chiuso." },
  { id: "sito", nome: "Un sito internet", descr: "Una pagina che spiega cosa fai e ti porta richieste." },
  { id: "non-so", nome: "Non lo so ancora", descr: "Raccontami l'attività e ti dico io da dove partire." },
];
const FASCIA: Record<string, [string, number]> = { mattina: ["mattina, tra le 9 e le 12", 10], pranzo: ["pausa pranzo, tra le 12 e le 14", 13], pomeriggio: ["pomeriggio, tra le 14 e le 18", 15], sera: ["sera, tra le 18 e le 21", 18] };
const STATO: Record<string, [string, string]> = { nuova: ["Nuova", "v"], proposta: ["Proposto altro orario", "a"], confermata: ["Confermata", ""], chiusa: ["Chiusa", ""] };
const p2 = (n: number) => String(n).padStart(2, "0");
const giorno = (ymd: string) => new Date(ymd + "T12:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
const quando = (iso: string) => new Date(iso).toLocaleString("it-IT", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
// «@nome» è Instagram, «nome@posta.it» è un'email: contano le lettere prima della chiocciola.
const isIg = (c: unknown) => String(c ?? "").startsWith("@");
const isMail = (c: unknown) => /^[^@\s]+@[^@\s]+$/.test(String(c ?? ""));
/** Link per scrivere alla persona con il testo già pronto: WhatsApp se ha lasciato un numero, email o Instagram altrimenti. */
const via = (c: string) => (isMail(c) ? "per email" : isIg(c) ? "su Instagram" : "su WhatsApp");
function scrivi(contact: string, text: string) {
  if (isIg(contact)) return "https://ig.me/m/" + encodeURIComponent(contact.slice(1));
  if (isMail(contact)) return mailHref(contact) + "?subject=" + encodeURIComponent("La tua richiesta") + "&body=" + encodeURIComponent(text);
  let d = contact.replace(/\D/g, "").replace(/^00/, "");
  if (!contact.trim().startsWith("+") && d.length <= 10) d = "39" + d; // numero italiano scritto senza prefisso
  return "https://wa.me/" + d.slice(0, 15) + "?text=" + encodeURIComponent(text);
}
const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 38).replace(/-+$/, "");
const copy = async (t: string, ok: string) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch { toast("Non riesco a copiare da qui"); } };

/** In cima alla pagina Oggi quando ci sono richieste nuove. */
export function RichiesteCard() {
  const { rows } = useList("requests", { order: "created_at", limit: 50 });
  const n = rows.filter((r) => r.status === "nuova").length;
  if (!n) return null;
  return (
    <button className="card blk-osso mt flex" style={{ width: "100%", textAlign: "left", cursor: "pointer" }} onClick={() => go("/richieste")}>
      <span className="dot on" />
      <span className="title" style={{ flex: 1 }}>{n === 1 ? "1 richiesta nuova dalla pagina" : `${n} richieste nuove dalla pagina`}</span>
      <span className="freccia">{icons.avanti}</span>
    </button>
  );
}

export function Richieste({ admin = true }: { admin?: boolean }) {
  const { rows, err } = useList("requests", { order: "created_at", limit: 100 });
  const [landing] = useSetting<Record<string, any>>("landing", {});
  const [open, setOpen] = useState<Row | null>(null);
  const [pagina, setPagina] = useState(false);
  const lista = Array.isArray(landing.prodotti) && landing.prodotti.length ? landing.prodotti : PRODOTTI;
  const nome = (id: string) => lista.find((p: any) => p.id === id)?.nome ?? id;
  const accesa = landing.attiva === true && String(landing.titolare ?? "").trim().length >= 3 && isMail(landing.email);
  return (
    <>
      <div className="top">{admin ? <button className="btn sm" onClick={() => go("/altro")}>‹ Altro</button> : <span />}{admin && <button className="btn sm" onClick={() => setPagina(true)}>Pagina pubblica</button>}</div>
      <div className="brand">Richieste</div>
      <p className="small mute">Arrivano dalla pagina «Che cosa ti serve?». {!admin ? "Qui puoi leggerle; a rispondere e confermare ci pensa Gabriel." : accesa ? "La pagina è accesa." : "La pagina è spenta: si accende da «Pagina pubblica»."}</p>
      {err && <p className="small" style={{ color: "var(--amber)" }}>La tabella delle richieste non c'è ancora: va incollato il file SQL in Supabase.</p>}
      <div className="rows mt">
        {rows.map((r) => (
          <button key={r.id} className="row" onClick={() => setOpen(r)}>
            <div className="grow">
              <div className="title">{r.name}{r.business ? `, ${r.business}` : ""}</div>
              <div className="sub">{(r.products ?? []).map(nome).join(" + ") || "Ha scritto un messaggio"}{r.wants_call ? ". Vuole una chiamata" : ""}</div>
            </div>
            <span className={"pill " + (STATO[r.status]?.[1] ?? "")}>{STATO[r.status]?.[0] ?? r.status}</span>
          </button>
        ))}
        {rows.length === 0 && !err && <p className="empty">{admin ? "Nessuna richiesta ancora. Metti il link della pagina in bio." : "Nessuna richiesta ancora."}</p>}
      </div>
      <div style={{ height: 76 }} />
      {open && <Dettaglio r={open} nome={nome} admin={admin} onClose={() => setOpen(null)} />}
      {admin && pagina && <Pagina onClose={() => setPagina(false)} />}
    </>
  );
}

function Dettaglio({ r, nome, admin, onClose }: { r: Row; nome: (id: string) => string; admin: boolean; onClose: () => void }) {
  const slots: { giorno: string; fascia: string }[] = Array.isArray(r.slots) ? r.slots : [];
  const s0 = slots[0];
  const [at, setAt] = useState(s0 ? `${s0.giorno}T${p2(FASCIA[s0.fascia]?.[1] ?? 15)}:00` : "");
  const [stato, setStato] = useState<string>(r.status);
  const [conf, setConf] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const first = String(r.name).trim().split(/\s+/)[0];
  const fail = (e: any) => toast("Errore: " + (e?.message ?? e));
  const cliente = async () => {
    if (r.client_id) return r.client_id as string;
    const c = await db.insert("clients", { name: r.name, business: r.business || null, stage: "contattato", phone: isMail(r.contact) || isIg(r.contact) ? null : r.contact, email: isMail(r.contact) ? r.contact : null, instagram: isIg(r.contact) ? r.contact : null,
      next_step: "Rispondere alla richiesta arrivata dalla pagina", notes: [(r.products ?? []).map(nome).join(", "), r.message].filter(Boolean).join("\n").slice(0, 1500) || null });
    await db.update("requests", r.id!, { client_id: c.id });
    r.client_id = c.id;
    return c.id as string;
  };
  const conferma = async () => {
    const start = new Date(at);
    if (!at || Number.isNaN(start.getTime())) return toast("Scegli giorno e ora");
    try {
      const client_id = await cliente();
      const ev = await db.insert("events", { title: "Chiamata con " + r.name, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 30 * 60000).toISOString(), kind: "chiamata", client_id, notes: r.message ? String(r.message).slice(0, 500) : null });
      await db.update("requests", r.id!, { status: "confermata", event_id: ev.id });
      setStato("confermata");
      setConf(`Ciao ${first}, sono Gabriel. Confermo la chiamata di ${start.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })} alle ${p2(start.getHours())}:${p2(start.getMinutes())}. A presto!`);
      toast("Confermata e messa in agenda");
    } catch (e) { fail(e); }
  };
  // Dopo la chiamata: l'incontro dal vivo, in agenda e con il messaggio di conferma pronto.
  const [dal, setDal] = useState(""); const [dove, setDove] = useState(""); const [inc, setInc] = useState<string | null>(null);
  const incontro = async () => {
    const start = new Date(dal);
    if (!dal || Number.isNaN(start.getTime())) return toast("Scegli giorno e ora dell'incontro");
    try {
      const client_id = await cliente();
      await db.insert("events", { title: "Incontro con " + r.name, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 60 * 60000).toISOString(), kind: "appuntamento", client_id, notes: dove.trim().slice(0, 200) || null });
      setInc(`Ciao ${first}, confermo l'incontro di ${start.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })} alle ${p2(start.getHours())}:${p2(start.getMinutes())}${dove.trim() ? ", " + dove.trim() : ""}. A presto!`);
      toast("Incontro messo in agenda");
    } catch (e) { fail(e); }
  };
  const segna = async (status: string, msg: string) => { try { await db.update("requests", r.id!, { status }); setStato(status); toast(msg); } catch (e) { fail(e); } };
  const aperta = admin && (stato === "nuova" || stato === "proposta");
  const riassunto = [`Richiesta di ${r.name}${r.business ? " (" + r.business + ")" : ""}.`, (r.products as string[] ?? []).length ? "Vuole: " + (r.products as string[]).map(nome).join(", ") + "." : "", r.message ? String(r.message) : "", "Contatto: " + r.contact + "."].filter(Boolean).join("\n");
  return (
    <Sheet title={r.name} onClose={onClose}>
      <p className="small mute" style={{ marginTop: -8 }}>{quando(r.created_at)}{r.business ? `, ${r.business}` : ""}. {STATO[stato]?.[0] ?? stato}.</p>
      <div className="card">
        {(r.products as string[] ?? []).map((id) => <div key={id} className="title">{nome(id)}</div>)}
        {r.message && <div className="prose small" style={{ marginTop: 6 }}>{r.message}</div>}
        <div className="flex wrap mt">
          <a className="btn sm" href={isMail(r.contact) ? mailHref(r.contact) : isIg(r.contact) ? "https://instagram.com/" + encodeURIComponent(r.contact.slice(1)) : telHref(r.contact)} target={isIg(r.contact) ? "_blank" : undefined} rel="noopener noreferrer">{r.contact}</a>
          {admin
            ? <a className="btn sm" href={scrivi(r.contact, `Ciao ${first}, sono Gabriel. Ho letto la tua richiesta: `)} target="_blank" rel="noopener noreferrer">{"Rispondi " + via(r.contact)}</a>
            : <a className="btn sm primary" href={"https://wa.me/?text=" + encodeURIComponent(riassunto)} target="_blank" rel="noopener noreferrer">Manda a Gabriel su WhatsApp</a>}
        </div>
      </div>
      {r.wants_call && (
        <div className="card">
          <div className="t-label">Ha proposto</div>
          {slots.length ? slots.map((x, i) => <div key={i} style={{ marginTop: 4 }}>{giorno(x.giorno)}, {FASCIA[x.fascia]?.[0] ?? x.fascia}</div>) : <div style={{ marginTop: 4 }}>Nessun orario: decidilo tu.</div>}
          {aperta && (
            <>
              <div style={{ height: 12 }} />
              <Field label="Giorno e ora che confermi"><input className="input" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></Field>
              <button className="btn primary block" onClick={conferma}>Conferma la chiamata</button>
              <a className="btn block mt" href={scrivi(r.contact, `Ciao ${first}, sono Gabriel. Negli orari che mi hai proposto non riesco. Ti andrebbe bene `)} target="_blank" rel="noopener noreferrer" onClick={() => segna("proposta", "Segnata: hai proposto un altro orario")}>Proponi un altro orario</a>
            </>
          )}
        </div>
      )}
      {conf && (
        <div className="card" style={{ borderColor: "var(--venom)" }}>
          <div className="small">È in agenda. Adesso dillo a {first}:</div>
          <a className="btn primary block mt" href={scrivi(r.contact, conf)} target="_blank" rel="noopener noreferrer">{"Manda la conferma " + via(r.contact)}</a>
        </div>
      )}
      {admin && stato === "confermata" && (
        <div className="card">
          <div className="t-label">Dopo la chiamata</div>
          <div style={{ height: 10 }} />
          <Field label="Incontro dal vivo: giorno e ora"><input className="input" type="datetime-local" value={dal} onChange={(e) => setDal(e.target.value)} /></Field>
          <Field label="Dove (facoltativo)"><input className="input" maxLength={120} placeholder="Da te in negozio, al bar…" value={dove} onChange={(e) => setDove(e.target.value)} /></Field>
          <button className="btn block" onClick={incontro}>Fissa l'incontro</button>
          {inc && <a className="btn primary block mt" href={scrivi(r.contact, inc)} target="_blank" rel="noopener noreferrer">{"Manda la conferma " + via(r.contact)}</a>}
        </div>
      )}
      {admin && !r.client_id && stato !== "confermata" && <button className="btn block mt" onClick={async () => { try { await cliente(); toast("Aggiunto ai clienti"); } catch (e) { fail(e); } }}>Aggiungi ai clienti</button>}
      {aperta && <button className="btn block mt" onClick={() => segna("chiusa", "Richiesta chiusa")}>Chiudi senza appuntamento</button>}
      {admin && <button className="btn block mt" style={{ color: "var(--red)" }} onClick={async () => { if (!sure) return setSure(true); try { await db.remove("requests", r.id!); onClose(); } catch (e) { fail(e); } }}>{sure ? "Tocca ancora per eliminare" : "Elimina"}</button>}
    </Sheet>
  );
}

/** Impostazioni della pagina pubblica e collegamento del calendario al telefono. */
function Pagina({ onClose }: { onClose: () => void }) {
  const [saved, save] = useSetting<Record<string, any>>("landing", {});
  const [calKey, setCalKey] = useSetting<string>("cal_key", "");
  const [c, setC] = useState<Record<string, any> | null>(null);
  const [prod, setProd] = useState<string | null>(null);
  const v = c ?? saved;
  const righe = prod ?? (Array.isArray(saved.prodotti) && saved.prodotti.length ? saved.prodotti : PRODOTTI).map((p: any) => `${p.nome} | ${p.descr ?? ""}`).join("\n");
  const set = (k: string, x: any) => setC({ ...v, [k]: x });
  const link = location.origin + "/";
  const salva = async () => {
    const prodotti = righe.split("\n").map((l) => { const [n, d = ""] = l.split("|"); const nome = n.trim().slice(0, 60); return { id: slugify(nome), nome, descr: d.trim().slice(0, 140) }; }).filter((p) => p.id && p.nome.length >= 2).slice(0, 8);
    const titolare = String(v.titolare ?? "").trim(), email = String(v.email ?? "").trim();
    if (v.attiva === true && (titolare.length < 3 || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email))) return toast("Per accenderla servono il tuo nome e la tua email");
    try {
      await save({ attiva: v.attiva === true, titolare, email, sottotitolo: String(v.sottotitolo ?? "").trim().slice(0, 160), chiamate: v.chiamate !== false, instagram: String(v.instagram ?? "").replace(/[^A-Za-z0-9._]/g, "").slice(0, 40), prodotti });
      toast("Salvato"); onClose();
    } catch (e: any) { toast("Errore: " + (e?.message ?? e)); }
  };
  const nuovaChiave = async () => {
    const b = new Uint8Array(32); crypto.getRandomValues(b);
    try { await setCalKey(Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")); toast("Collegamento creato"); } catch (e: any) { toast("Errore: " + (e?.message ?? e)); }
  };
  const feed = calKey ? `${location.host}/api/calendario?k=${calKey}` : "";
  return (
    <Sheet title="Pagina pubblica" onClose={onClose}>
      <div className="card">
        <div className="small mute" style={{ wordBreak: "break-all" }}>{link}</div>
        <div className="flex wrap mt"><a className="btn sm" href={link} target="_blank" rel="noopener noreferrer">Apri</a><button className="btn sm" onClick={() => copy(link, "Link copiato")}>Copia link</button></div>
      </div>
      <Gruppo label="Stato"><Seg<"off" | "on"> value={v.attiva === true ? "on" : "off"} options={[["off", "Spenta"], ["on", "Accesa"]]} onChange={(x) => set("attiva", x === "on")} /></Gruppo>
      <Field label="Chi riceve i dati: nome, cognome e partita IVA"><input className="input" maxLength={120} value={v.titolare ?? ""} onChange={(e) => set("titolare", e.target.value)} /></Field>
      <Field label="Email per chi vuole farsi cancellare i dati"><input className="input" type="email" maxLength={120} value={v.email ?? ""} onChange={(e) => set("email", e.target.value)} /></Field>
      <Field label="Frase sotto la domanda"><input className="input" maxLength={160} value={v.sottotitolo ?? ""} onChange={(e) => set("sottotitolo", e.target.value)} /></Field>
      <Field label="Cosa offri, una riga per voce: Nome | descrizione"><textarea className="input" rows={6} maxLength={1800} value={righe} onChange={(e) => setProd(e.target.value)} /></Field>
      <Gruppo label="Possono proporre una chiamata"><Seg<"si" | "no"> value={v.chiamate === false ? "no" : "si"} options={[["si", "Sì"], ["no", "No"]]} onChange={(x) => set("chiamate", x === "si")} /></Gruppo>
      <Field label="Instagram, senza chiocciola"><input className="input" maxLength={40} value={v.instagram ?? ""} placeholder="gab.riel.it" onChange={(e) => set("instagram", e.target.value)} /></Field>
      <button className="btn primary block mt" onClick={salva}>Salva</button>
      <div className="card mt">
        <div className="title">Agenda nel calendario del telefono</div>
        <p className="small mute" style={{ margin: "6px 0 10px" }}>Il calendario si abbona a REGIA e mostra gli appuntamenti. Si aggiorna circa ogni ora. Chi ha questo link vede l'agenda: non darlo a nessuno.</p>
        {calKey
          ? <div className="flex wrap"><a className="btn sm" href={"webcal://" + feed}>Abbonati da questo telefono</a><button className="btn sm" onClick={() => copy("https://" + feed, "Link copiato")}>Copia link</button><button className="btn sm" onClick={nuovaChiave}>Rigenera</button></div>
          : <button className="btn sm" onClick={nuovaChiave}>Crea il collegamento</button>}
      </div>
    </Sheet>
  );
}
