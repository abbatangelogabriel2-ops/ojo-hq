// Corsi e aggiornamenti: video e lezioni scelti da Gabriel per chi lavora con lui. Chi collabora li guarda; li aggiunge e li toglie solo l'admin.
import { useState } from "react";
import { db, type Row } from "../shared/db";
import { Field, go, Sheet, toast, useList } from "../shared/kit";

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

export function Corsi({ admin }: { admin: boolean }) {
  const { rows, err, reload } = useList("courses", { order: "position", asc: true, limit: 200 }) as any;
  const [open, setOpen] = useState<Row | null>(null);
  const [nuovo, setNuovo] = useState(false);
  const [visti, setVisti] = useState<string[]>(letti);
  const segna = (id: string) => { const v = visti.includes(id) ? visti.filter((x) => x !== id) : [...visti, id]; setVisti(v); try { localStorage.setItem(VISTI, JSON.stringify(v)); } catch { /* */ } };
  const tutti: Row[] = rows ?? [];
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
      {lista.length === 0 && !err && <p className="empty">Ancora niente qui.</p>}
      {!admin && prossimo && <p className="small mute" style={{ marginTop: 14 }}>Il prossimo esce il {new Date(prossimo + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long" })}.</p>}
      <div style={{ height: 76 }} />
      {open && (
        <Sheet title={open.title} onClose={() => setOpen(null)}>
          <p className="small mute" style={{ marginTop: -8 }}>{TIPI[open.kind] ?? "Video"}{open.minutes ? `, ${open.minutes} ${open.minutes === 1 ? "minuto" : "minuti"}` : ""}{open.lang === "en" ? ". In inglese: su YouTube puoi accendere i sottotitoli tradotti in italiano." : "."}</p>
          {nostro(open.url) && <video src={nostro(open.url)} poster={copertina(open.url)} controls playsInline preload="metadata" style={{ width: "62%", margin: "0 auto 6px", display: "block", aspectRatio: "9 / 16", borderRadius: 16, background: "#000" }} onEnded={() => !visti.includes(open.id!) && segna(open.id!)} />}
          {ytId(open.url) && <a href={sicuro(open.url)} target="_blank" rel="noopener noreferrer" style={{ display: "block", position: "relative" }}><img src={`https://i.ytimg.com/vi/${ytId(open.url)}/hqdefault.jpg`} alt="" style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 14, display: "block" }} /><span aria-hidden="true" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: 44, color: "#fff", textShadow: "0 2px 12px rgba(0,0,0,.6)" }}>▶</span></a>}
          {open.body && <div className="card"><div className="prose small" style={{ whiteSpace: "pre-wrap" }}>{open.body}</div></div>}
          {sicuro(open.url) && !nostro(open.url) && <a className="btn primary block mt" href={sicuro(open.url)} target="_blank" rel="noopener noreferrer">{ytId(open.url) ? "Guarda su YouTube" : "Apri"}</a>}
          <button className="btn block mt" onClick={() => segna(open.id!)}>{visti.includes(open.id!) ? "Segna come da vedere" : "Segna come visto"}</button>
          {admin && <button className="btn block mt" style={{ color: "var(--red)" }} onClick={async () => { try { await db.remove("courses", open.id!); setOpen(null); reload?.(); toast("Tolto"); } catch { toast("Non riesco a toglierlo"); } }}>Elimina</button>}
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
