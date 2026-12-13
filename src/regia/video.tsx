// Numeri dei video: per ogni video il gancio usato e come è andato, con i tassi che contano
// (condivisioni e like ogni 100 visualizzazioni). Si salva in settings → "video_stats": lo vede solo l'admin.
import { useState } from "react";
import { Field, go, num, Sheet, toast, today } from "../shared/kit";
import { useSetting } from "./rotta";

export interface VideoStat {
  id: string; title: string; date: string; hook?: string;
  views: number; likes: number; shares: number; saves?: number; comments?: number;
  hold3?: number; follows?: number; note?: string;
}
/** Il metro: i tassi del video più forte finora (circa 30.000 visualizzazioni, 450 condivisioni, 1.000 like). */
export const METRO = { shares: 1.5, likes: 3.3 };
const MAX_VIDEO = 300;
export const per100 = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0);
const f1 = (n: number) => n.toLocaleString("it-IT", { maximumFractionDigits: 1 });
const int = (n: number) => Math.round(n).toLocaleString("it-IT");
const clean = (v: Partial<VideoStat>): VideoStat => ({
  id: v.id || Math.random().toString(36).slice(2, 10),
  title: String(v.title ?? "").trim().slice(0, 120),
  date: /^\d{4}-\d{2}-\d{2}$/.test(String(v.date)) ? String(v.date) : today(),
  hook: String(v.hook ?? "").trim().slice(0, 300) || undefined,
  views: Math.max(0, Math.round(num(v.views))), likes: Math.max(0, Math.round(num(v.likes))), shares: Math.max(0, Math.round(num(v.shares))),
  saves: Math.max(0, Math.round(num(v.saves))) || undefined, comments: Math.max(0, Math.round(num(v.comments))) || undefined,
  hold3: v.hold3 === undefined || String(v.hold3) === "" ? undefined : Math.min(100, Math.max(0, num(v.hold3))),
  follows: Math.max(0, Math.round(num(v.follows))) || undefined,
  note: String(v.note ?? "").trim().slice(0, 500) || undefined,
});

export function VideoNumeri() {
  const [rows, setRows] = useSetting<VideoStat[]>("video_stats", []);
  const [edit, setEdit] = useState<Partial<VideoStat> | null>(null);
  const list = (Array.isArray(rows) ? rows : []).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  const withViews = list.filter((v) => v.views > 0);
  const tot = withViews.reduce((s, v) => ({ views: s.views + v.views, likes: s.likes + v.likes, shares: s.shares + v.shares }), { views: 0, likes: 0, shares: 0 });
  const best = withViews.slice().sort((a, b) => per100(b.shares, b.views) - per100(a.shares, a.views))[0];
  const save = async (v: Partial<VideoStat>) => {
    const c = clean(v);
    if (!c.title) return toast("Manca il titolo");
    const next = list.some((x) => x.id === c.id) ? list.map((x) => (x.id === c.id ? c : x)) : [c, ...list];
    if (next.length > MAX_VIDEO) return toast("Troppi video: elimina i più vecchi");
    try { await setRows(next); setEdit(null); toast("Salvato"); } catch (e: any) { toast("Errore: " + (e?.message ?? e)); }
  };
  const remove = async (id: string) => { try { await setRows(list.filter((x) => x.id !== id)); setEdit(null); } catch (e: any) { toast("Errore: " + (e?.message ?? e)); } };
  const Rate = ({ label, value, metro }: { label: string; value: number; metro: number }) => (
    <div className="card stat" style={{ marginTop: 0 }}>
      <span className="t-label">{label}</span>
      <b className={value >= metro ? "venom" : ""}>{f1(value)}</b>
      <span className="small mute">metro {f1(metro)}</span>
    </div>
  );
  return (
    <>
      <div className="top"><button className="btn sm" onClick={() => go("/altro")}>‹ Altro</button><button className="btn sm primary" onClick={() => setEdit({ date: today() })}>Aggiungi</button></div>
      <div className="brand">Numeri dei video</div>
      {withViews.length > 0 ? (
        <>
          <div className="grid2 mt">
            <Rate label="Condivisioni ogni 100" value={per100(tot.shares, tot.views)} metro={METRO.shares} />
            <Rate label="Like ogni 100" value={per100(tot.likes, tot.views)} metro={METRO.likes} />
          </div>
          {best && <p className="small mute mt">Il più condiviso: «{best.title}»{best.hook ? `, con il gancio «${best.hook}»` : ""} ({f1(per100(best.shares, best.views))} ogni 100).</p>}
        </>
      ) : (
        <p className="small mute mt">Segna qui i numeri di ogni video dopo 3 giorni e dopo 7. Il metro sono i tassi del tuo video più forte: {f1(METRO.shares)} condivisioni e {f1(METRO.likes)} like ogni 100 visualizzazioni.</p>
      )}
      <div className="rows mt">
        {list.map((v) => (
          <button key={v.id} className="row" onClick={() => setEdit(v)}>
            <div className="grow" style={{ textAlign: "left" }}>
              <div className="title">{v.title}</div>
              <div className="sub">
                {new Date(v.date + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" })}
                {v.views > 0 ? ` · ${f1(per100(v.shares, v.views))} cond. · ${f1(per100(v.likes, v.views))} like ogni 100` : ""}
                {v.hold3 !== undefined ? ` · ${f1(v.hold3)}% a 3 s` : ""}
              </div>
            </div>
            <b>{int(v.views)}</b>
          </button>
        ))}
      </div>
      {edit && <VideoForm v={edit} onSave={save} onDelete={edit.id ? () => remove(edit.id!) : undefined} onClose={() => setEdit(null)} />}
    </>
  );
}

function VideoForm({ v, onSave, onDelete, onClose }: { v: Partial<VideoStat>; onSave: (v: Partial<VideoStat>) => void; onDelete?: () => void; onClose: () => void }) {
  const [r, setR] = useState<Record<string, any>>({ ...v });
  const [sure, setSure] = useState(false);
  const set = (k: string, x: any) => setR((p) => ({ ...p, [k]: x }));
  const N = ({ k, label }: { k: string; label: string }) => (
    <Field label={label}><input className="input" inputMode="decimal" value={r[k] ?? ""} onChange={(e) => set(k, e.target.value)} /></Field>
  );
  return (
    <Sheet title={v.id ? "Numeri del video" : "Nuovo video"} onClose={onClose}>
      <Field label="Titolo"><input className="input" maxLength={120} value={r.title ?? ""} onChange={(e) => set("title", e.target.value)} /></Field>
      <Field label="Uscito il"><input className="input" type="date" value={r.date ?? today()} onChange={(e) => set("date", e.target.value)} /></Field>
      <Field label="Gancio usato (scritta o frase del primo secondo)"><input className="input" maxLength={300} value={r.hook ?? ""} onChange={(e) => set("hook", e.target.value)} /></Field>
      <div className="grid2">{N({ k: "views", label: "Visualizzazioni" })}{N({ k: "shares", label: "Condivisioni" })}</div>
      <div className="grid2">{N({ k: "likes", label: "Like" })}{N({ k: "saves", label: "Salvataggi" })}</div>
      <div className="grid2">{N({ k: "comments", label: "Commenti" })}{N({ k: "follows", label: "Nuovi follower" })}</div>
      {N({ k: "hold3", label: "Ancora presenti dopo 3 secondi (%)" })}
      <Field label="Cosa ho imparato"><textarea className="input" rows={3} maxLength={500} value={r.note ?? ""} onChange={(e) => set("note", e.target.value)} /></Field>
      <button className="btn primary block mt" onClick={() => onSave(r)}>Salva</button>
      {onDelete && <button className="btn block mt" style={{ color: "var(--red)" }} onClick={() => (sure ? onDelete() : setSure(true))}>{sure ? "Tocca ancora per eliminare" : "Elimina"}</button>}
    </Sheet>
  );
}
