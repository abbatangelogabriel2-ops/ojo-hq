import { useEffect, useState } from "react";
import { db, onChange, type Row } from "../shared/db";
import { eur, Field, go, num, Sheet, toast, today, useList } from "../shared/kit";
import { Sentiero } from "../shared/grafici";
import { rotta, ROTTA_DEFAULT, type RottaParams } from "../shared/rotta";
import { EMPTY_PLAN, MAX_PLAN_BYTES, parsePlan, safePlan, type PlanData } from "./piano";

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

/** Il piano privato (settimane, listino, messaggi, dati di partenza): importato da file, salvato nel database. */
export function usePlan(): [PlanData, (v: PlanData) => Promise<void>, boolean] {
  const [st, setSt] = useState<{ plan: PlanData; ready: boolean }>({ plan: EMPTY_PLAN, ready: false });
  useEffect(() => {
    const load = () => db.getSetting<unknown>("piano_data", null)
      .then((raw) => setSt({ plan: raw ? safePlan(raw) : EMPTY_PLAN, ready: true }))
      .catch(() => setSt((x) => ({ ...x, ready: true })));
    load();
    return onChange(load) as any;
  }, []);
  return [st.plan, async (v: PlanData) => { setSt({ plan: v, ready: true }); await db.setSetting("piano_data", v); }, st.ready];
}
export const planEmpty = (p: PlanData) => !p.weeks.length && !p.offers.length && !p.messages.length && !p.starter.clients.length;

/** Tasto che legge il file del piano, lo controlla campo per campo e lo salva. */
export function ImportPlan({ label = "Importa il mio piano" }: { label?: string }) {
  const [, setPlan] = usePlan();
  const onFile = async (f?: File | null) => {
    if (!f) return;
    try {
      if (f.size > MAX_PLAN_BYTES) throw new Error("File troppo grande.");
      const plan = parsePlan(JSON.parse(await f.text()));
      await setPlan(plan);
      toast(`Piano importato: ${plan.weeks.length} settimane, ${plan.messages.length} messaggi`);
    } catch (e: any) {
      toast("Non importato. " + (e instanceof SyntaxError ? "Il file non è valido." : e?.message ?? ""));
    }
  };
  return (
    <label className="btn primary block mt" style={{ cursor: "pointer" }}>
      {label}
      <input type="file" accept="application/json,.json" style={{ display: "none" }} onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
    </label>
  );
}

function NoPlan() {
  return (
    <div className="card mt">
      <b>Il tuo piano è privato</b>
      <p className="small mute">Settimane, listino e messaggi non stanno nel codice dell'app. Stanno in un file che hai solo tu: importalo una volta e resta nel tuo database.</p>
      <ImportPlan />
    </div>
  );
}

/** Mette in REGIA i dati di partenza del piano (clienti e spese fisse) senza doppioni. */
export async function loadStarter(plan: PlanData) {
  const [clients, rec] = await Promise.all([db.list("clients"), db.list("recurring")]);
  const text = (r: Row) => `${r.name ?? ""} ${r.business ?? ""} ${r.note ?? ""}`.toLowerCase();
  const has = (rows: Row[], ...needles: (string | undefined)[]) =>
    rows.some((r) => needles.some((n) => n && n.trim().length > 2 && text(r).includes(n.trim().toLowerCase())));
  let n = 0;
  for (const c of plan.starter.clients)
    if (!has(clients, c.name, c.business?.split(",")[0])) { await db.insert("clients", { stage: "contattato", ...c }); n++; }
  for (const r of plan.starter.recurring)
    if (!has(rec, r.note)) { await db.insert("recurring", { kind: "spesa", amount: r.amount, note: r.note, activity: "Studio", day_of_month: 5, active: true }); n++; }
  return n;
}

const LIGHT = {
  verde: { c: "var(--venom)", t: "Puoi dare il preavviso", s: "Il traguardo è coperto anche senza stipendio e hai i soldi da parte." },
  giallo: { c: "var(--amber)", t: "Ci sei quasi: non ancora", s: "Tieni lo stipendio. Se puoi, scendi a 40 ore e spingi le vendite." },
  rosso: { c: "var(--red)", t: "Non lasciare ancora", s: "Senza stipendio oggi non arrivi al traguardo." },
};

export function RottaCard() {
  const { p, recurring, r } = useRotta();
  const quota = recurring / Math.max(1, r.goal.need);
  return (
    <button className="card mt" style={{ cursor: "pointer" }} onClick={() => go("/rotta")}>
      <div className="flex between"><span className="t-label">Rotta verso {eur(p.target)} puliti</span><span className="dot on" style={{ background: LIGHT[r.light].c, boxShadow: "none" }} /></div>
      <Sentiero quota={quota} />
      <div className="flex between" style={{ alignItems: "baseline" }}><b className="t-title">{eur(recurring)} al mese</b><span className="small mute">su {eur(r.goal.need)}</span></div>
      <div className="small mute" style={{ marginTop: 6 }}>{r.gap > 0 ? `Mancano ${eur(r.gap)} al mese: circa ${r.clientsMissing} ${r.clientsMissing === 1 ? "cliente" : "clienti"}.` : "Canoni sufficienti per lasciare la pizzeria."}</div>
    </button>
  );
}

export function Rotta() {
  const { p, save, recurring, costs, active, topShare, r } = useRotta();
  const [edit, setEdit] = useState(false);
  const [plan, , planReady] = usePlan();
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
      <div className="card hl" style={{ marginTop: 18 }}>
        <div className="t-hero" style={{ fontSize: 46, color: L.c }}>{L.t}</div>
        <div className="small mute" style={{ marginTop: 10 }}>{L.s}</div>
        <Sentiero quota={recurring / Math.max(1, r.goal.need)} />
        <div className="small mute">Traguardo: {goalLabel}.</div>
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
      {(costs === 0 || recurring === 0) && (plan.starter.clients.length + plan.starter.recurring.length > 0 ? (
        <button className="btn primary block mt" onClick={() => loadStarter(plan).then((n) => toast(n ? `Aggiunte ${n} voci: controllale` : "C'era già tutto")).catch((e) => toast("Errore: " + (e.message ?? e)))}>
          Carica i miei dati di partenza
        </button>
      ) : planReady && planEmpty(plan) ? <ImportPlan label="Importa il mio piano e i dati di partenza" /> : null)}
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
  const [plan, , ready] = usePlan();
  const WEEKS = plan.weeks, RULES = plan.rules;
  const t = today();
  const current = WEEKS.find((w) => t >= w.from && t <= w.to) ?? (WEEKS.length && t < WEEKS[0].from ? WEEKS[0] : WEEKS[WEEKS.length - 1]);
  const [picked, setOpenId] = useState<string | null>(null);
  const openId = picked ?? current?.id ?? "";
  const all = Math.max(1, WEEKS.flatMap((w) => w.tasks).length);
  if (!WEEKS.length) return (
    <>
      <div className="top"><button className="btn sm" onClick={() => go("/rotta")}>‹ Rotta</button></div>
      <div className="brand">Piano</div>
      {ready ? <NoPlan /> : <p className="mute mt">…</p>}
    </>
  );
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
            <button className="row" style={{ width: "100%", background: "var(--card)", borderRadius: 14, border: w.id === current?.id ? "1px solid var(--venom)" : "1px solid var(--line)" }} onClick={() => setOpenId(isOpen ? "" : w.id)}>
              <div className="grow"><div className="title">{w.title}{w.id === current?.id ? " · questa settimana" : ""}</div><div className="sub">{day(w.from)} – {day(w.to)}</div></div>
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
      {RULES.yes.length > 0 && <div className="t-h2">A cosa dire sì</div>}
      <div className="rows">{RULES.yes.map((x) => <div key={x} className="row" style={{ cursor: "default" }}><span className="dot on" /><span className="grow">{x}</span></div>)}</div>
      {RULES.no.length > 0 && <div className="t-h2">A cosa dire no, per ora</div>}
      <div className="rows">{RULES.no.map((x) => <div key={x} className="row" style={{ cursor: "default" }}><span className="dot" style={{ background: "var(--red)" }} /><span className="grow">{x}</span></div>)}</div>
    </>
  );
}

// ───── Listino e messaggi pronti ─────
export function Messaggi() {
  const [plan, , ready] = usePlan();
  const OFFERS = plan.offers, MESSAGES = plan.messages;
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast("Copiato"); }
    catch { toast("Tieni premuto sul testo per copiarlo"); }
  };
  return (
    <>
      <div className="top"><button className="btn sm" onClick={() => go("/rotta")}>‹ Rotta</button></div>
      <div className="brand">Listino</div>
      {ready && !OFFERS.length && !MESSAGES.length && <NoPlan />}
      <div className="rows mt">
        {OFFERS.map((o) => (
          <div key={o.name} className="row" style={{ cursor: "default", alignItems: "flex-start" }}>
            <div className="grow"><div className="title">{o.name}</div><div className="sub" style={{ whiteSpace: "normal" }}>{o.what}</div></div>
            <b className="venom" style={{ textAlign: "right", maxWidth: 130 }}>{o.price}</b>
          </div>
        ))}
      </div>
      {OFFERS.length > 0 && <p className="small mute">I prezzi nuovi sono una proposta: cambiali con me prima di usarli.</p>}
      {MESSAGES.length > 0 && <div className="t-h2">Messaggi pronti</div>}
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
