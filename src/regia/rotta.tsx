import { useEffect, useState } from "react";
import { db, onChange, type Row } from "../shared/db";
import { eur, Field, go, num, Sheet, toast, today, useList } from "../shared/kit";
import { rotta, ROTTA_DEFAULT, type RottaParams } from "../shared/rotta";
import { MESSAGES, OFFERS, RULES, WEEKS } from "./piano";

// ───── dati salvati per chiave ─────
export function useSetting<T>(key: string, fallback: T): [T, (v: T) => Promise<void>] {
  const [v, setV] = useState<T>(fallback);
  useEffect(() => {
    const load = () => db.getSetting<T>(key, fallback).then(setV).catch(() => {});
    load();
    return onChange(load) as any;
  }, [key]); // eslint-disable-line
  return [v, async (x: T) => { setV(x); await db.setSetting(key, x); }];
}

/** Canoni dei clienti attivi, costi fissi dell'attività e stato della Rotta. */
export function useRotta() {
  const { rows: clients } = useList("clients");
  const { rows: rec } = useList("recurring");
  const [saved, save] = useSetting<Partial<RottaParams>>("rotta", {});
  const p: RottaParams = { ...ROTTA_DEFAULT, ...saved };
  const active = (clients as Row[]).filter((c) => c.stage === "attivo");
  const recurring = active.reduce((s, c) => s + Number(c.monthly_value || 0), 0);
  const costs = (rec as Row[]).filter((r) => r.active && r.kind === "spesa" && r.activity !== "Pizzeria").reduce((s, r) => s + Number(r.amount), 0);
  const top = active.reduce((m, c) => Math.max(m, Number(c.monthly_value || 0)), 0);
  return { p, save, recurring, costs, active: active.length, topShare: recurring ? top / recurring : 0, r: rotta(recurring, costs, p) };
}

/** Mette in REGIA i dati di partenza (clienti e spese fisse) senza doppioni: un tocco invece di dieci minuti. */
export async function loadStarter() {
  const [clients, rec] = await Promise.all([db.list("clients"), db.list("recurring")]);
  const has = (rows: Row[], needle: string) => rows.some((r) => `${r.name ?? ""} ${r.business ?? ""} ${r.note ?? ""}`.toLowerCase().includes(needle));
  const C: [string, Row][] = [
    ["martinelli", { name: "Gaia Martinelli", business: "Vivai Martinelli, Traona", stage: "attivo", monthly_value: 870, instagram: "@vivai_martinelli.traona", next_step: "A febbraio proporre il contratto annuale" }],
    ["pentapack", { name: "Pentapack", business: "Castione Andevenno", stage: "attivo", monthly_value: 590, next_step: "Prova di 3 mesi da gennaio: raccogliere i numeri per il rinnovo" }],
    ["andrea", { name: "Andrea", business: "Falegnameria", stage: "preventivo", monthly_value: 300, instagram: "@andrea_armanasco", next_step: "Messaggio di riattivazione: solo l'agente dei preventivi" }],
  ];
  const S: [string, number][] = [["Higgsfield", 414], ["Claude", 150], ["Fiscozen", 50]];
  let n = 0;
  for (const [k, row] of C) if (!has(clients, k)) { await db.insert("clients", row); n++; }
  for (const [note, amount] of S) if (!has(rec, note.toLowerCase())) { await db.insert("recurring", { kind: "spesa", amount, note, activity: "Studio", day_of_month: 5, active: true }); n++; }
  return n;
}

const LIGHT = {
  verde: { c: "var(--venom)", t: "Puoi dare il preavviso", s: "Il traguardo è coperto anche senza stipendio e hai i soldi da parte." },
  giallo: { c: "var(--amber)", t: "Ci sei quasi: non ancora", s: "Tieni lo stipendio. Se puoi, scendi a 40 ore e spingi le vendite." },
  rosso: { c: "var(--red)", t: "Non lasciare ancora", s: "Senza stipendio oggi non arrivi al traguardo." },
};

export function RottaCard() {
  const { p, recurring, r } = useRotta();
  const pct = Math.min(100, Math.round((recurring / Math.max(1, r.goal.need)) * 100));
  return (
    <button className="card mt" style={{ width: "100%", textAlign: "left", cursor: "pointer", display: "block" }} onClick={() => go("/rotta")}>
      <div className="flex between"><span className="t-label">Rotta verso {eur(p.target)} puliti</span><span className="dot on" style={{ background: LIGHT[r.light].c }} /></div>
      <div className="flex between mt"><b>{eur(recurring)} al mese firmati</b><span className="small mute">servono {eur(r.goal.need)}</span></div>
      <div className="bar mt"><i style={{ width: pct + "%" }} /></div>
      <div className="small mute mt">{r.gap > 0 ? `Mancano ${eur(r.gap)} al mese: circa ${r.clientsMissing} ${r.clientsMissing === 1 ? "cliente" : "clienti"}.` : "Canoni sufficienti per lasciare la pizzeria."}</div>
    </button>
  );
}

export function Rotta() {
  const { p, save, recurring, costs, active, topShare, r } = useRotta();
  const [edit, setEdit] = useState(false);
  const L = LIGHT[r.light];
  const extra = [p.office > 0 ? `ufficio ${eur(p.office)}` : "", p.saving > 0 ? `risparmio ${eur(p.saving)}` : "", "tasse"].filter(Boolean).join(", ");
  const goalLabel = `${eur(p.target)} per vivere, dopo ${extra}`;
  const Line = ({ label, v, need }: { label: string; v: number; need: number }) => (
    <div className="row" style={{ cursor: "default" }}>
      <div className="grow"><div className="title">{label}</div><div className="sub">Per {eur(p.target)} puliti servono {eur(need)} al mese</div></div>
      <b className={v >= p.target ? "venom" : v < 0 ? "red" : ""}>{eur(v)}</b>
    </div>
  );
  return (
    <>
      <div className="top"><button className="btn sm" onClick={() => go("/")}>‹ Oggi</button><button className="btn sm" onClick={() => setEdit(true)}>Numeri</button></div>
      <div className="brand">Rotta</div>
      <div className="card hl mt" style={{ borderColor: L.c }}>
        <div className="t-label">Traguardo: {goalLabel}</div>
        <div className="t-hero" style={{ fontSize: 30, margin: "8px 0", color: L.c }}>{L.t}</div>
        <div className="small mute">{L.s}</div>
      </div>
      <div className="grid2 mt">
        <div className="card stat"><span className="t-label">Canoni firmati</span><b className="venom">{eur(recurring)}</b></div>
        <div className="card stat" style={{ marginTop: 0 }}><span className="t-label">Costi fissi</span><b>{eur(costs)}</b></div>
      </div>
      <div className="t-h2">Quanto ti resta pulito al mese</div>
      <div className="rows">
        <Line label="Oggi, con la pizzeria" v={r.now.net} need={r.now.need} />
        <Line label="Senza pizzeria, senza ufficio" v={r.leftLight.net} need={r.leftLight.need} />
        <Line label={`Senza pizzeria, con ufficio da ${eur(p.office)}`} v={r.leftOffice.net} need={r.leftOffice.need} />
      </div>
      {(costs === 0 || recurring === 0) && (
        <button className="btn primary block mt" onClick={() => loadStarter().then((n) => toast(n ? `Aggiunte ${n} voci: controllale` : "C'era già tutto")).catch((e) => toast("Errore: " + (e.message ?? e)))}>
          Carica i miei dati di partenza
        </button>
      )}
      {costs === 0 && <p className="small" style={{ color: "var(--amber)" }}>Non hai ancora voci fisse di spesa: aggiungile in Soldi (Higgsfield, Claude, Fiscozen), altrimenti la Rotta è troppo ottimista.</p>}
      {recurring === 0 && <p className="small" style={{ color: "var(--amber)" }}>Nessun cliente in fase «Attivo» con un valore al mese: mettili in Clienti.</p>}
      <p className="small mute">Conta solo i canoni dei clienti in fase «Attivo» e le voci fisse di spesa. Lo stipendio non è contato.</p>
      <div className="t-h2">Cosa manca</div>
      <div className="rows">
        <div className="row" style={{ cursor: "default" }}><div className="grow"><div className="title">Canoni in più</div><div className="sub">Circa {r.clientsMissing} {r.clientsMissing === 1 ? "cliente" : "clienti"} da {eur(p.ticket)} al mese</div></div><b>{eur(r.gap)}</b></div>
        <div className="row" style={{ cursor: "default" }}><div className="grow"><div className="title">Soldi da parte</div><div className="sub">{p.cushionMonths} mesi di spese e di netto: {eur(r.cushionNeed)}</div></div><b className={p.cushion >= r.cushionNeed ? "venom" : ""}>{eur(p.cushion)}</b></div>
        {active > 0 && topShare > 0.5 && (
          <div className="row" style={{ cursor: "default" }}><div className="grow"><div className="title">Un cliente pesa troppo</div><div className="sub">Il più grande vale il {Math.round(topShare * 100)}% dei canoni: se va via, crolla tutto.</div></div><span className="pill a">Rischio</span></div>
        )}
      </div>
      <div className="flex mt">
        <button className="btn block" onClick={() => go("/piano")}>Piano</button>
        <button className="btn block" onClick={() => go("/messaggi")}>Listino e messaggi</button>
      </div>
      <p className="small mute mt">Sono stime per una ditta individuale forfettaria: tasse al {Math.round(p.imposta * 100)}% sul {Math.round(p.coeff * 100)}% degli incassi e, senza lavoro dipendente a tempo pieno, contributi INPS. Fai confermare i numeri a Fiscozen.</p>
      {edit && <RottaForm p={p} onSave={save} onClose={() => setEdit(false)} />}
    </>
  );
}

function RottaForm({ p, onSave, onClose }: { p: RottaParams; onSave: (v: Partial<RottaParams>) => Promise<void>; onClose: () => void }) {
  const [r, setR] = useState<Record<string, any>>({ ...p, inpsRate: +(p.inpsRate * 100).toFixed(2), coeff: Math.round(p.coeff * 100), imposta: Math.round(p.imposta * 100) });
  const set = (k: string, v: any) => setR({ ...r, [k]: v });
  const F = ({ k, label }: { k: string; label: string }) => (
    <Field label={label}><input className="input" inputMode="decimal" value={r[k]} onChange={(e) => set(k, e.target.value)} /></Field>
  );
  return (
    <Sheet title="I numeri della Rotta" onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        try {
          await onSave({ target: num(r.target), office: num(r.office), ticket: num(r.ticket), saving: num(r.saving), cushion: num(r.cushion), cushionMonths: num(r.cushionMonths) || 3,
            coeff: num(r.coeff) / 100, imposta: num(r.imposta) / 100, inpsRate: num(r.inpsRate) / 100, inpsMin: num(r.inpsMin), rid35: !!r.rid35 });
          toast("Rotta aggiornata"); onClose();
        } catch (err: any) { toast("Errore: " + (err.message ?? err)); }
      }}>
        <div className="grid2">{F({ k: "target", label: "Per vivere, al mese (€)" })}{F({ k: "cushionMonths", label: "Mesi da parte prima di lasciare" })}</div>
        <div className="grid2">{F({ k: "office", label: "Ufficio al mese (€)" })}{F({ k: "ticket", label: "Cliente medio al mese (€)" })}</div>
        <div className="grid2">{F({ k: "saving", label: "Da mettere da parte al mese (€)" })}{F({ k: "cushion", label: "Soldi da parte oggi (€)" })}</div>
        <div className="grid2">{F({ k: "coeff", label: "Quota tassata (%)" })}{F({ k: "imposta", label: "Imposta (%)" })}</div>
        <div className="grid2">{F({ k: "inpsRate", label: "Contributi INPS (%)" })}{F({ k: "inpsMin", label: "Reddito minimo INPS (€)" })}</div>
        <label className="flex" style={{ margin: "6px 0 14px" }}>
          <input type="checkbox" checked={!!r.rid35} onChange={(e) => set("rid35", e.target.checked)} /> <span>Ho la riduzione del 35% dei contributi</span>
        </label>
        <p className="small mute">I valori fiscali chiedili a Fiscozen e cambiali qui: la Rotta si ricalcola.</p>
        <button className="btn primary block">Salva</button>
      </form>
    </Sheet>
  );
}

// ───── Piano settimana per settimana ─────
export function Piano() {
  const [done, setDone] = useSetting<string[]>("piano_done", []);
  const t = today();
  const current = WEEKS.find((w) => t >= w.from && t <= w.to) ?? (t < WEEKS[0].from ? WEEKS[0] : WEEKS[WEEKS.length - 1]);
  const [openId, setOpenId] = useState(current.id);
  const all = WEEKS.flatMap((w) => w.tasks).length;
  const toggle = (id: string) => setDone(done.includes(id) ? done.filter((x) => x !== id) : [...done, id]).catch((e) => toast("Errore: " + e.message));
  const day = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" });
  return (
    <>
      <div className="top"><button className="btn sm" onClick={() => go("/rotta")}>‹ Rotta</button><span className="small mute">{done.length} di {all} fatte</span></div>
      <div className="brand">Piano</div>
      <div className="bar mt"><i style={{ width: Math.round((done.length / all) * 100) + "%" }} /></div>
      {WEEKS.map((w) => {
        const n = w.tasks.filter(([id]) => done.includes(id)).length;
        const isOpen = openId === w.id;
        return (
          <div key={w.id} className="mt">
            <button className="row" style={{ width: "100%", background: "var(--card)", borderRadius: 14, border: w.id === current.id ? "1px solid var(--venom)" : "1px solid var(--line)" }} onClick={() => setOpenId(isOpen ? "" : w.id)}>
              <div className="grow"><div className="title">{w.title}{w.id === current.id ? " · questa settimana" : ""}</div><div className="sub">{day(w.from)} – {day(w.to)}</div></div>
              <span className={"pill" + (n === w.tasks.length ? " v" : "")}>{n}/{w.tasks.length}</span>
            </button>
            {isOpen && (
              <div className="rows" style={{ marginTop: 6 }}>
                {w.tasks.map(([id, text]) => (
                  <button key={id} className="row" onClick={() => toggle(id)} aria-pressed={done.includes(id)}>
                    <span className={"dot" + (done.includes(id) ? " on" : "")} />
                    <span className="grow" style={{ textAlign: "left", opacity: done.includes(id) ? 0.55 : 1, textDecoration: done.includes(id) ? "line-through" : "none" }}>{text}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <div className="t-h2">A cosa dire sì</div>
      <div className="rows">{RULES.yes.map((x) => <div key={x} className="row" style={{ cursor: "default" }}><span className="dot on" /><span className="grow">{x}</span></div>)}</div>
      <div className="t-h2">A cosa dire no, per ora</div>
      <div className="rows">{RULES.no.map((x) => <div key={x} className="row" style={{ cursor: "default" }}><span className="dot" style={{ background: "var(--red)" }} /><span className="grow">{x}</span></div>)}</div>
    </>
  );
}

// ───── Listino e messaggi pronti ─────
export function Messaggi() {
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast("Copiato"); }
    catch { toast("Tieni premuto sul testo per copiarlo"); }
  };
  return (
    <>
      <div className="top"><button className="btn sm" onClick={() => go("/rotta")}>‹ Rotta</button></div>
      <div className="brand">Listino</div>
      <div className="rows mt">
        {OFFERS.map((o) => (
          <div key={o.name} className="row" style={{ cursor: "default", alignItems: "flex-start" }}>
            <div className="grow"><div className="title">{o.name}</div><div className="sub" style={{ whiteSpace: "normal" }}>{o.what}</div></div>
            <b className="venom" style={{ textAlign: "right", maxWidth: 130 }}>{o.price}</b>
          </div>
        ))}
      </div>
      <p className="small mute">I prezzi nuovi sono una proposta: cambiali con me prima di usarli.</p>
      <div className="t-h2">Messaggi pronti</div>
      {MESSAGES.map((m) => (
        <div key={m.title} className="card mt">
          <div className="flex between"><b>{m.title}</b><button className="btn sm" onClick={() => copy(m.text)}>Copia</button></div>
          <p className="prose small" style={{ whiteSpace: "pre-wrap", userSelect: "text", WebkitUserSelect: "text" }}>{m.text}</p>
        </div>
      ))}
    </>
  );
}

// ───── Chi sentire oggi ─────
export const daysSince = (iso?: string) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 864e5) : 99);
export const toCall = (clients: Row[]) =>
  clients.filter((c) => ["contattato", "preventivo"].includes(c.stage) && daysSince(c.updated_at ?? c.created_at) >= 4)
    .sort((a, b) => Number(b.monthly_value || 0) - Number(a.monthly_value || 0));
