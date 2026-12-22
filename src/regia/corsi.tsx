// Corsi e aggiornamenti: video e lezioni scelti da Gabriel per chi lavora con lui. Chi collabora li guarda; li aggiunge e li toglie solo l'admin.
import { useEffect, useState } from "react";
import { db, supabase, type Row } from "../shared/db";
import { Field, go, Sheet, toast, useList } from "../shared/kit";

// I nostri 11 video: stanno nel sito stesso, quindi ci sono sempre, anche senza righe nell'archivio. Li dà il server solo a chi è entrato (api/avvisa.ts).
const NOSTRI_T: [string, string, string][] = [
  ["Come lavoriamo", "Il percorso dalla richiesta al lavoro, in quattro passi.", "Inizia da qui"],
  ["A che cosa servi tu", "I tuoi tre compiti: leggere le richieste, fare il riassunto, tenere d'occhio l'agenda.", "Inizia da qui"],
  ["Che cosa dire a un cliente, e che cosa no", "Che cosa si può dire, che cosa mai, e la frase che salva sempre.", "Inizia da qui"],
  ["REGIA in due minuti", "Dove trovi che cosa, e la prima cosa da fare: accendere le notifiche.", "Inizia da qui"],
  ["Come nasce un video", "Dall'idea alla pubblicazione in sei passi: perché la data la dà solo Gabriel.", "Inizia da qui"],
  ["I dati dei clienti", "Come si tengono al sicuro nomi, numeri e messaggi.", "Inizia da qui"],
  ["Che cos'è Claude", "Lo strumento con cui lavora Gabriel. Guardalo prima dei video su Claude.", "Prima dei video su YouTube"],
  ["Che cos'è un agente AI", "La differenza tra rispondere e fare. Guardalo prima dei video sugli agenti.", "Prima dei video su YouTube"],
  ["Come funziona Instagram", "Perché un video va lontano e un altro no. Guardalo prima della guida sui Reels.", "Prima dei video su YouTube"],
  ["I video fatti con l'AI", "Come lavora Gabriel con Higgsfield, e perché ogni prova costa.", "Prima dei video su YouTube"],
  ["Parlare con un cliente", "Capire, non vendere: le domande giuste al telefono.", "Prima dei video su YouTube"],
];
export const NOSTRI: Row[] = NOSTRI_T.map(([t, body, area], i) => ({ id: "nostro-" + (i + 1), title: `${i + 1}. ${t}`, url: location.origin + `/corsi/${i + 1}.mp4`, area, kind: "video", lang: "it", minutes: 1, body, position: -200 + i }));
/** Quanti dei nostri video questo telefono non ha ancora visto. */
export const daVedere = () => { const v = letti(); return NOSTRI.filter((r) => !v.includes(r.id!)).length; };
const TIPI: Record<string, string> = { video: "Video", lezione: "Lezione", aggiornamento: "Aggiornamento" };
const VISTI = "regia-corsi-visti";
const letti = (): string[] => { try { return JSON.parse(localStorage.getItem(VISTI) || "[]"); } catch { return []; } };
// Si aprono solo collegamenti https: niente altro tipo di indirizzo arriva al pulsante.
// Anteprima: solo per i video di YouTube, presa dal loro identificativo (11 caratteri).
const ytId = (u: unknown) => (String(u ?? "").match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})(?:[&?#].*)?$/)?.[1] ?? "");
// Video nostri, caricati su questo stesso sito: si guardano dentro REGIA.
const nostro = (u: unknown) => { try { const x = new URL(String(u ?? "")); return x.host === location.host && /^\/corsi\/[\w-]+\.mp4$/.test(x.pathname) ? x.pathname : ""; } catch { return ""; } };
const copertina = (u: unknown) => (ytId(u) ? `https://i.ytimg.com/vi/${ytId(u)}/mqdefault.jpg` : nostro(u) ? nostro(u).replace(/\.mp4$/, ".jpg") : "");
const oggi = () => new Date().toLocaleDateString("en-CA");
const sicuro = (u: unknown) => (/^https:\/\/[^\s<>"']+$/i.test(String(u ?? "")) ? String(u) : "");

/** Il codice per guardare i nostri video: lo dà il server a chi è entrato, vale qualche ora e si chiede una volta sola. */
let codice: { t: string; fino: number } | null = null;
async function chiediCodice() {
  if (codice && codice.fino > Date.now()) return codice.t;
  const { data } = await supabase!.auth.getSession();
  const r = await fetch("/api/avvisa?permesso=1", { headers: { authorization: "Bearer " + (data.session?.access_token ?? "") } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || typeof j.t !== "string") throw new Error("accesso");
  codice = { t: j.t, fino: Date.now() + (Number(j.ore) || 1) * 3600e3 - 600e3 };
  return codice.t;
}
function NostroVideo({ via, poster, finito }: { via: string; poster: string; finito: () => void }) {
  const [t, setT] = useState("");
  const [no, setNo] = useState(false);
  const carica = () => { setNo(false); setT(""); if (!supabase) return setNo(true); chiediCodice().then(setT).catch(() => setNo(true)); };
  useEffect(carica, []); // eslint-disable-line
  if (no) return <div className="card"><div className="small">Il video non si apre. Controlla la connessione e riprova.</div><button className="btn sm mt" onClick={carica}>Riprova</button></div>;
  return <video src={t ? `${via}?t=${encodeURIComponent(t)}` : undefined} poster={poster} controls playsInline preload="metadata" style={{ width: "62%", margin: "0 auto 6px", display: "block", aspectRatio: "9 / 16", borderRadius: 16, background: "#000" }} onError={() => { if (t) { codice = null; setNo(true); } }} onEnded={finito} />;
}

export function Corsi({ admin }: { admin: boolean }) {
  const { rows, err, reload } = useList("courses", { order: "position", asc: true, limit: 200 }) as any;
  const [open, setOpen] = useState<Row | null>(null);
  const [nuovo, setNuovo] = useState(false);
  const [visti, setVisti] = useState<string[]>(letti);
  const segna = (id: string) => { const v = visti.includes(id) ? visti.filter((x) => x !== id) : [...visti, id]; setVisti(v); try { localStorage.setItem(VISTI, JSON.stringify(v)); } catch { /* */ } };
  const dalDb: Row[] = rows ?? [];
  const path = (u: unknown) => { try { return new URL(String(u ?? "")).pathname; } catch { return ""; } };
  // I nostri video vengono sempre dall'app; una loro copia nell'archivio non si mostra due volte.
  const tutti: Row[] = [...NOSTRI, ...dalDb.filter((r) => !NOSTRI.some((n) => path(n.url) === path(r.url)))];
  // Chi collabora vede un contenuto dal giorno in cui esce; l'admin li vede tutti, con la data.
  const lista = admin ? tutti : tutti.filter((r) => !r.publish_at || String(r.publish_at) <= oggi());
  const prossimo = tutti.filter((r) => r.publish_at && String(r.publish_at) > oggi()).map((r) => String(r.publish_at)).sort()[0];
  const aree = [...new Set(lista.map((r) => String(r.area || "Altro")))];
  return (
    <>
      <div className="top">{admin ? <button className="btn sm" onClick={() => go("/altro")}>‹ Altro</button> : <span />}{admin && <button className="btn sm" onClick={() => setNuovo(true)}>+ Nuovo</button>}</div>
      <div className="brand">Corsi</div>
      <p className="small mute">{admin ? "Video, lezioni e aggiornamenti per chi lavora con te. Li vedono anche i collaboratori." : "Video e lezioni scelti da Gabriel. Parti dall'alto: sono in ordine."}{lista.length ? ` Visti ${lista.filter((r) => visti.includes(r.id!)).length} su ${lista.length}.` : ""}</p>
      {err && <p className="small" style={{ color: "var(--amber)" }}>La tabella dei corsi non c'è ancora: va incollato il file SQL in Supabase.</p>}
      {aree.map((a) => (
        <div key={a}>
          <div className="t-label" style={{ margin: "18px 4px 8px" }}>{a}</div>
          <div className="rows">
            {lista.filter((r) => String(r.area || "Altro") === a).map((r) => (
              <button key={r.id} className="row" style={{ alignItems: "flex-start", gap: 12 }} onClick={() => setOpen(r)}>
                {copertina(r.url) && <img src={copertina(r.url)} alt="" loading="lazy" width={112} height={63} style={{ borderRadius: 8, objectFit: "cover", flex: "none", background: "var(--s2)" }} />}
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="title" style={{ whiteSpace: "normal", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{r.title}</div>
                  <div className="sub" style={{ whiteSpace: "normal" }}>
                    {TIPI[r.kind] ?? "Video"}{r.minutes ? `, ${r.minutes} min` : ""}{r.lang === "en" ? ", in inglese" : ""}
                    {admin && r.publish_at && String(r.publish_at) > oggi() ? `. Esce il ${new Date(r.publish_at + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long" })}` : ""}
                    {visti.includes(r.id!) && <span style={{ color: "var(--venom-soft)" }}> · Visto</span>}
                  </div>
                </div>
                <span className="mute" style={{ alignSelf: "center" }}>›</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      {lista.length === 0 && <p className="empty">Ancora niente qui.</p>}
      {!admin && prossimo && <p className="small mute" style={{ marginTop: 14 }}>Il prossimo esce il {new Date(prossimo + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long" })}.</p>}
      <div style={{ height: 76 }} />
      {open && (
        <Sheet title={open.title} onClose={() => setOpen(null)}>
          <p className="small mute" style={{ marginTop: -8 }}>{TIPI[open.kind] ?? "Video"}{open.minutes ? `, ${open.minutes} ${open.minutes === 1 ? "minuto" : "minuti"}` : ""}{open.lang === "en" ? ". In inglese: su YouTube puoi accendere i sottotitoli tradotti in italiano." : "."}</p>
          {nostro(open.url) && <NostroVideo via={nostro(open.url)} poster={copertina(open.url)} finito={() => !visti.includes(open.id!) && segna(open.id!)} />}
          {ytId(open.url) && <a href={sicuro(open.url)} target="_blank" rel="noopener noreferrer" style={{ display: "block", position: "relative" }}><img src={`https://i.ytimg.com/vi/${ytId(open.url)}/hqdefault.jpg`} alt="" style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 14, display: "block" }} /><span aria-hidden="true" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: 44, color: "#fff", textShadow: "0 2px 12px rgba(0,0,0,.6)" }}>▶</span></a>}
          {open.body && <div className="card"><div className="prose small" style={{ whiteSpace: "pre-wrap" }}>{open.body}</div></div>}
          {sicuro(open.url) && !nostro(open.url) && <a className="btn primary block mt" href={sicuro(open.url)} target="_blank" rel="noopener noreferrer">{ytId(open.url) ? "Guarda su YouTube" : "Apri"}</a>}
          <button className="btn block mt" onClick={() => segna(open.id!)}>{visti.includes(open.id!) ? "Segna come da vedere" : "Segna come visto"}</button>
          {admin && !String(open.id).startsWith("nostro-") && <button className="btn block mt" style={{ color: "var(--red)" }} onClick={async () => { try { await db.remove("courses", open.id!); setOpen(null); reload?.(); toast("Tolto"); } catch { toast("Non riesco a toglierlo"); } }}>Elimina</button>}
        </Sheet>
      )}
      {admin && <Avvisa />}
      {admin && nuovo && <Nuovo n={lista.length} onClose={() => { setNuovo(false); reload?.(); }} />}
    </>
  );
}

function Nuovo({ n, onClose }: { n: number; onClose: () => void }) {
  const [v, setV] = useState({ title: "", url: "", area: "", kind: "video", minutes: "", body: "", publish_at: "" });
  const set = (k: string) => (e: any) => setV({ ...v, [k]: e.target.value });
  const salva = async () => {
    const title = v.title.trim().slice(0, 120), url = v.url.trim();
    if (title.length < 3) return toast("Scrivi un titolo");
    if (url && !sicuro(url)) return toast("Il collegamento deve iniziare con https://");
    if (!url && v.body.trim().length < 10) return toast("Metti un collegamento o scrivi il testo");
    try {
      await db.insert("courses", { title, url: url || null, area: v.area.trim().slice(0, 40) || "Altro", kind: v.kind, minutes: Number(v.minutes) > 0 ? Math.min(600, Math.round(Number(v.minutes))) : null, body: v.body.trim().slice(0, 4000) || null, position: (n + 1) * 10, publish_at: v.publish_at || null });
      toast("Aggiunto"); onClose();
    } catch { toast("Non riesco a salvarlo"); }
  };
  return (
    <Sheet title="Nuovo" onClose={onClose}>
      <Field label="Titolo"><input className="input" maxLength={120} value={v.title} onChange={set("title")} /></Field>
      <Field label="Collegamento (YouTube o altro)"><input className="input" type="url" placeholder="https://" value={v.url} onChange={set("url")} /></Field>
      <Field label="Argomento"><input className="input" maxLength={40} placeholder="Claude, Clienti, Video…" value={v.area} onChange={set("area")} /></Field>
      <Field label="Tipo"><select className="input" value={v.kind} onChange={set("kind")}>{Object.entries(TIPI).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      <Field label="Minuti (facoltativo)"><input className="input" inputMode="numeric" value={v.minutes} onChange={set("minutes")} /></Field>
      <Field label="Perché guardarlo, o il testo della lezione"><textarea className="input" rows={5} maxLength={4000} value={v.body} onChange={set("body")} /></Field>
      <Field label="Da quando lo vedono i collaboratori (vuoto = subito)"><input className="input" type="date" value={v.publish_at} onChange={set("publish_at")} /></Field>
      <button className="btn primary block" onClick={salva}>Salva</button>
    </Sheet>
  );
}

/** L'admin manda una notifica ai collaboratori: «ci sono corsi da vedere». */
function Avvisa() {
  const [stato, setStato] = useState("");
  const manda = async () => {
    setStato("Invio…");
    try {
      const { supabase } = await import("../shared/db");
      const { data } = await supabase!.auth.getSession();
      const r = await fetch("/api/avvisa", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + (data.session?.access_token ?? "") }, body: JSON.stringify({ titolo: "Nuovi corsi in REGIA", testo: "Ci sono video da guardare: parti dal primo, «Come lavoriamo»." }) });
      const j = await r.json().catch(() => ({}));
      setStato(!r.ok ? "Non riesco a mandarla adesso." : !j.chiavi ? "Le notifiche non sono ancora accese: mancano le chiavi su Vercel." : j.inviate ? `Mandata a ${j.inviate} ${j.inviate === 1 ? "telefono" : "telefoni"}.` : "Nessun collaboratore ha ancora attivato le notifiche sul telefono.");
    } catch { setStato("Non riesco a mandarla adesso."); }
  };
  return (
    <div className="card mt">
      <div className="small">Avvisa i collaboratori che ci sono corsi da vedere.</div>
      <button className="btn sm mt" onClick={manda}>Manda la notifica</button>
      {stato && <div className="small mute" style={{ marginTop: 8 }}>{stato}</div>}
    </div>
  );
}
