import { useEffect, useMemo, useState } from "react";
import { currentRole, db, DEMO, forgetProfile, myName, rememberedProfile, supabase, type Row } from "../shared/db";
import {
  DemoBanner, enablePush, refreshPush, testPush, eur, faceId, FaceIdGate, fmtDay, fmtTime, go, icons, Login, monthEnd, Sheet, shiftMonth, Tabs, thisMonth, toast, Toaster,
  today, traVirgolette, useList, useRoute, useSession, ymd, handle, mailHref, telHref, waHref, Voce,
} from "../shared/kit";
import { Cresta, Sigla } from "../shared/grafici";
import { daysSince, Messaggi, Piano, Rotta, RottaCard, toCall } from "./rotta";
import { VideoNumeri } from "./video";
import { AgentiClienti, BriefCard, Squadra } from "./agenti";
import { Richieste, RichiesteCard } from "./richieste";
import { Stato, WhatsAppBox } from "./stato";
import { Corsi, daVedere } from "./corsi";
import { Assistente, Bolla, Registro } from "./assistente";
import {
  ClientForm, CreditForm, EventForm, EVENT_KIND, GoalForm, InvoiceForm, RecurringForm, STAGES, TASK_KIND, TASK_STATUS, TaskForm, TxForm,
} from "./forms";

type Open = { kind: string; row?: Row; extra?: any } | null;
let openFn: (o: Open) => void = () => {};
const open = (kind: string, row?: Row, extra?: any) => openFn({ kind, row, extra });

const stageLabel = Object.fromEntries(STAGES);
const statusLabel = Object.fromEntries(TASK_STATUS);
const kindLabel = Object.fromEntries(TASK_KIND);
const evLabel = Object.fromEntries(EVENT_KIND);

// Le voci fisse del mese vengono segnate da sole (una volta per mese, senza doppioni).
async function runRecurring() {
  const rec = await db.list("recurring", { filters: [["active", "eq", true]] });
  const now = new Date(); const m = thisMonth();
  for (const r of rec) {
    if (now.getDate() < r.day_of_month) continue;
    if (r.last_run && r.last_run.slice(0, 7) === m) continue;
    const date = `${m}-${String(r.day_of_month).padStart(2, "0")}`;
    try {
      await db.insert("transactions", { kind: r.kind, amount: r.amount, activity: r.activity, note: r.note, client_id: r.client_id ?? null, date, source: "fissa", external_id: `rec-${r.id}-${m}` });
    } catch { /* già segnata */ }
    await db.update("recurring", r.id!, { last_run: date });
  }
}

export default function App() {
  const session = useSession();
  const [role, setRole] = useState<"admin" | "collab" | "in_attesa" | null>(DEMO ? "admin" : null);
  useEffect(() => { if (session === "out") { setRole(null); forgetProfile(); } }, [session]);
  const [fermo, setFermo] = useState(false);
  useEffect(() => {
    if (session !== "in") return;
    let vivo = true; setFermo(false);
    // Se questo telefono ricorda già il ruolo, l'app si apre subito; il controllo vero continua sotto.
    const r0 = rememberedProfile().role;
    if (r0 && !role) setRole(r0);
    const t = setTimeout(() => vivo && !rememberedProfile().role && setFermo(true), 12000);
    currentRole().then((r) => { if (vivo) { clearTimeout(t); setRole(r ?? "in_attesa"); } }).catch(() => { if (vivo && !r0) setFermo(true); });
    return () => { vivo = false; clearTimeout(t); };
  }, [session]);
  useEffect(() => { if (role === "admin") runRecurring().catch(() => {}); }, [role]);
  useEffect(() => { if (role === "admin" || role === "collab") refreshPush("regia"); }, [role]);
  if (session === "in" && !role && fermo) return (
    <div className="login">
      <p>Non riesco a leggere il tuo account.</p>
      <p className="small mute">Controlla la connessione e riprova.</p>
      <button className="btn mt" onClick={() => location.reload()}>Riprova</button>
      <button className="btn mt" onClick={() => supabase?.auth.signOut()}>Esci</button>
    </div>
  );
  if (session === "loading" || (session === "in" && !role)) return <div className="login mute">Si sta aprendo…</div>;
  if (session === "out") return <Login app="REGIA" />;
  // Chi ha un account ma non è stato invitato non vede niente (e il database gli risponde vuoto comunque).
  if (role !== "admin" && role !== "collab") return (
    <div className="login">
      <p className="mute">Questo account non ha accesso a REGIA.</p>
      <button className="btn mt" onClick={() => supabase?.auth.signOut()}>Esci</button>
    </div>
  );
  return <FaceIdGate><Shell admin={role === "admin"} /></FaceIdGate>;
}

function Shell({ admin }: { admin: boolean }) {
  const route = useRoute();
  const [o, setO] = useState<Open>(null);
  openFn = setO;
  const close = () => setO(null);
  const [quick, setQuick] = useState(false);

  // Chi collabora parte dall'agenda: gli altri indirizzi non sono suoi, e la pagina non deve mai restare vuota.
  const vietata = !admin && !["agenda", "clienti", "altro", "richieste", "corsi", "assistente"].includes(route.parts[0] ?? "");
  useEffect(() => { if (vietata) go("/agenda"); }, [vietata]);
  const p = vietata ? ["agenda"] : route.parts;
  const section = "/" + (p[0] ?? "");
  let screen;
  switch (p[0]) {
    case undefined: screen = <Home />; break;
    case "soldi": screen = <Money />; break;
    case "clienti": screen = p[1] ? <ClientDetail id={p[1]} admin={admin} /> : <Clients filter={route.q.get("f")} admin={admin} />; break;
    case "agenda": screen = <Agenda saluta={!admin} />; break;
    case "lavori": screen = <Work />; break;
    case "rotta": screen = <Rotta />; break;
    case "piano": screen = <Piano />; break;
    case "messaggi": screen = <Messaggi />; break;
    case "video": screen = <VideoNumeri />; break;
    case "squadra": screen = <Squadra />; break;
    case "agenti": screen = <AgentiClienti />; break;
    case "richieste": screen = <Richieste admin={admin} />; break;
    case "stato": screen = <Stato />; break;
    case "corsi": screen = <Corsi admin={admin} />; break;
    case "assistente": screen = <Assistente admin={admin} />; break;
    case "registro": screen = admin ? <Registro /> : <Assistente admin={false} />; break;
    case "altro":
      screen = p[1] === "obiettivi" ? <Goals /> : p[1] === "crediti" ? <Credits /> : p[1] === "fatture" ? <Invoices />
        : p[1] === "impostazioni" ? <Settings admin={admin} /> : <More admin={admin} />;
      break;
    default: screen = <Home />;
  }
  const tabs = admin
    ? [
        { to: "/", label: "Oggi", icon: icons.home },
        { to: "/soldi", label: "Soldi", icon: icons.money },
        { to: "/clienti", label: "Clienti", icon: icons.people },
        { to: "/agenda", label: "Agenda", icon: icons.cal },
        { to: "/lavori", label: "Lavori", icon: icons.tasks },
        { to: "/altro", label: "Altro", icon: icons.more },
      ]
    : [
        { to: "/agenda", label: "Agenda", icon: icons.cal },
        { to: "/richieste", label: "Richieste", icon: icons.inbox },
        { to: "/corsi", label: "Corsi", icon: icons.play },
        { to: "/clienti", label: "Clienti", icon: icons.people },
        { to: "/altro", label: "Altro", icon: icons.more },
      ];
  return (
    <>
      <main className="app">
        <DemoBanner />
        {screen}
      </main>
      <Tabs items={tabs} active={section} prima={!admin && section !== "/assistente" ? <Bolla admin={admin} /> : undefined}
        dopo={<button className="fab" aria-label="Aggiungi" onClick={() => setQuick(true)}>{icons.piu}</button>} />
      {quick && (
        <Sheet title="Aggiungi" onClose={() => setQuick(false)}>
          <div className="tessere">
            {([["tx", "Entrata", icons.entrata, "entrata"], ["tx", "Spesa", icons.spesa, "spesa"], ["event", "Appuntamento", icons.cal], ["task", "Lavoro", icons.tasks], ["client", "Cliente", icons.people]] as [string, string, React.ReactNode, string?][])
              .filter(([k]) => admin || k === "event" || k === "client").map(([k, l, ic, x], i, v) => (
                <button key={l} type="button" className={v.length % 2 && i === v.length - 1 ? "larga" : undefined} onClick={() => { setQuick(false); open(k, undefined, x); }}>{ic}{l}</button>
              ))}
            {admin && <button type="button" className="larga" onClick={() => { setQuick(false); go("/assistente"); }}>{icons.chat}Chiedi all'assistente</button>}
          </div>
        </Sheet>
      )}
      {o?.kind === "tx" && <TxForm initial={o.row} kind={o.extra} onClose={close} />}
      {o?.kind === "rec" && <RecurringForm initial={o.row} onClose={close} />}
      {o?.kind === "event" && <EventForm initial={o.row} clientId={typeof o.extra === "string" ? o.extra : undefined} giorno={o.extra?.giorno} onClose={close} />}
      {o?.kind === "task" && <TaskForm initial={o.row} clientId={o.extra} onClose={close} />}
      {o?.kind === "client" && <ClientForm initial={o.row} onClose={close} />}
      {o?.kind === "goal" && <GoalForm initial={o.row} onClose={close} />}
      {o?.kind === "credit" && <CreditForm initial={o.row} onClose={close} />}
      {o?.kind === "invoice" && <InvoiceForm initial={o.row} onClose={close} />}
      <Toaster />
    </>
  );
}

// ───────── helpers ─────────
function useMonthMoney(month: string) {
  const { rows } = useList("transactions", { filters: [["date", "gte", month + "-01"], ["date", "lte", monthEnd(month)]], order: "date" });
  return useMemo(() => {
    const inc = rows.filter((t: Row) => t.kind === "entrata").reduce((s, t: Row) => s + Number(t.amount), 0);
    const out = rows.filter((t: Row) => t.kind === "spesa").reduce((s, t: Row) => s + Number(t.amount), 0);
    const by: Record<string, { inc: number; out: number }> = {};
    for (const t of rows as Row[]) {
      by[t.activity] ??= { inc: 0, out: 0 };
      by[t.activity][t.kind === "entrata" ? "inc" : "out"] += Number(t.amount);
    }
    return { rows, inc, out, net: inc - out, by };
  }, [rows]);
}
const clientName = (clients: Row[], id?: string | null) => clients.find((c) => c.id === id)?.name;

function EventRow({ e, clients }: { e: Row; clients: Row[] }) {
  const c = clientName(clients, e.client_id);
  return (
    <button className="row" onClick={() => open("event", e)}>
      <span className="ora">{fmtTime(e.starts_at)}</span>
      <div className="grow">
        <div className="title">{e.title}</div>
        <div className="sub">{[evLabel[e.kind], c, e.place].filter(Boolean).join(", ")}</div>
      </div>
    </button>
  );
}
function TaskRow({ t, clients }: { t: Row; clients: Row[] }) {
  const late = t.due && t.due < today() && t.status !== "consegnato";
  return (
    <button className="row" onClick={() => open("task", t)}>
      <span className={"dot" + (t.status === "in_corso" ? " on" : "")} />
      <div className="grow">
        <div className="title">{t.title}</div>
        <div className="sub">{[kindLabel[t.kind], clientName(clients, t.client_id), t.source === "radar" ? "da RADAR" : null].filter(Boolean).join(", ")}</div>
      </div>
      {t.due && <span className={"pill" + (late ? " r" : "")}>{fmtDay(t.due)}</span>}
    </button>
  );
}

// ───────── Oggi ─────────
function Home() {
  const m = useMonthMoney(thisMonth());
  const { rows: clients } = useList("clients");
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(start); end.setDate(end.getDate() + 2);
  const { rows: events } = useList("events", { filters: [["starts_at", "gte", start.toISOString()], ["starts_at", "lte", end.toISOString()]], order: "starts_at", asc: true });
  const { rows: tasks } = useList("tasks", { filters: [["status", "neq", "consegnato"]], order: "due", asc: true });
  const { rows: goals } = useList("goals", { filters: [["month", "eq", thisMonth()]] });
  const { rows: credits } = useList("credits");
  // RADAR salva le idee dalla più forte alla meno forte: qui va la prima che non hai ancora scartato o mandato in lavorazione.
  const { rows: idee } = useList("ideas", { filters: [["date", "eq", today()]], order: "created_at", asc: true, limit: 20 });
  const idea = (idee as any[]).find((i) => i.vote !== -1 && !i.sent_to_regia);
  const low = credits.filter((c: Row) => c.low_at != null && Number(c.balance) <= Number(c.low_at));
  const due = tasks.filter((t: Row) => t.due && t.due <= ymd(new Date(Date.now() + 3 * 864e5))).slice(0, 4);
  const h = new Date().getHours();
  const call = toCall(clients as Row[]);
  return (
    <>
      <div className="testata">
        <div className="top"><div className="brand">REGIA<i>.</i></div><button className="tondo" aria-label="Chiedi all'assistente" onClick={() => go("/assistente")}>{icons.chat}</button></div>
        <div><h1>{h < 12 ? "Buongiorno" : h < 18 ? "Buon pomeriggio" : "Buonasera"}, Gabriel.</h1><p>{new Date().toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}</p></div>
      </div>
      <div className="griglia">
      <div>
      <BriefCard />
      <RichiesteCard />
      <button className="card hl mt" style={{ cursor: "pointer" }} onClick={() => go("/soldi")}>
        <div className="t-label">Netto di {new Date().toLocaleDateString("it-IT", { month: "long" })}</div>
        <div className="t-hero" style={{ margin: "8px 0 8px", color: m.net >= 0 ? "var(--venom-soft)" : "var(--red)" }}>{eur(m.net)}</div>
        <div className="small mute">Entrate {eur(m.inc)}, spese {eur(m.out)}</div>
        <Cresta mov={m.rows as any} mese={thisMonth()} />
      </button>
      <RottaCard />
      {low.length > 0 && (
        <button className="card mt" style={{ boxShadow: "inset 0 0 0 1.5px rgba(255, 200, 87, .5)" }} onClick={() => go("/altro/crediti")}>
          <span className="pill a">Crediti bassi</span>
          <div className="mt">{low.map((c: Row) => `${c.tool}: ${c.balance}`).join(", ")}</div>
        </button>
      )}
      </div>
      <div>
      <div className="t-h2">Prossimi appuntamenti</div>
      <div className="rows">
        {events.length ? events.map((e: Row) => <EventRow key={e.id} e={e} clients={clients} />) : <div className="empty">Niente oggi e domani.</div>}
      </div>
      {call.length > 0 && (
        <>
          <div className="t-h2">Da ricontattare</div>
          <div className="rows">
            {call.slice(0, 5).map((c: Row) => (
              <button className="row" key={c.id} onClick={() => go("/clienti/" + c.id)}>
                <Sigla nome={c.name} fase={c.stage} />
                <div className="grow"><div className="title">{c.name}</div><div className="sub">{[c.business, c.next_step].filter(Boolean).join(", ")}</div></div>
                <span className="pill a">{daysSince(c.updated_at ?? c.created_at)} giorni</span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="t-h2">Da consegnare</div>
      <div className="rows">
        {due.length ? due.map((t: Row) => <TaskRow key={t.id} t={t} clients={clients} />) : <div className="empty">Nessuna scadenza nei prossimi 3 giorni.</div>}
      </div>
      {idea && (
        <>
          <div className="t-h2">Idea di RADAR per oggi</div>
          <a className="card" style={{ display: "block", textDecoration: "none" }} href="../radar/#/idee">
            <span className="pill v">{idea.for_whom ?? "Per te"}</span>
            <div className="t-title mt">{idea.title}</div>
            {idea.hook && <div className="small mute" style={{ marginTop: 8 }}>{traVirgolette(idea.hook)}</div>}
          </a>
        </>
      )}
      {goals.length > 0 && (
        <>
          <div className="t-h2">Obiettivi del mese</div>
          {goals.map((g: Row) => <GoalCard key={g.id} g={g} />)}
        </>
      )}
      </div>
      </div>
    </>
  );
}

function GoalCard({ g }: { g: Row }) {
  const pct = Math.min(100, Math.round((Number(g.current) / Math.max(1, Number(g.target))) * 100));
  const fmt = (n: number) => (g.unit === "€" ? eur(n) : `${n}${g.unit ? " " + g.unit : ""}`);
  return (
    <button className="card" style={{ width: "100%", textAlign: "left", cursor: "pointer", display: "block" }} onClick={() => open("goal", g)}>
      <div className="flex between"><b>{g.title}</b><span className="small mute">{fmt(Number(g.current))} / {fmt(Number(g.target))}</span></div>
      <div className="bar mt"><i style={{ width: pct + "%" }} /></div>
    </button>
  );
}

// ───────── Soldi ─────────
function Money() {
  const [month, setMonth] = useState(thisMonth());
  const m = useMonthMoney(month);
  const { rows: rec } = useList("recurring", { order: "day_of_month", asc: true });
  const { rows: clients } = useList("clients");
  const shift = (n: number) => setMonth(shiftMonth(month, n));
  const sorted = [...m.rows].sort((a: Row, b: Row) => (a.date < b.date ? 1 : -1));
  return (
    <>
      <div className="top">
        <div className="brand">Soldi</div>
        <div className="flex">
          <button className="btn sm" onClick={() => shift(-1)} aria-label="Mese prima">‹</button>
          <span style={{ minWidth: 92, textAlign: "center", textTransform: "capitalize" }}>{new Date(month + "-15").toLocaleDateString("it-IT", { month: "short", year: "numeric" })}</span>
          <button className="btn sm" onClick={() => shift(1)} aria-label="Mese dopo">›</button>
        </div>
      </div>
      <div className="card hl">
        <div className="t-label">Netto</div>
        <div className="t-hero" style={{ margin: "6px 0 0", color: m.net >= 0 ? "var(--venom-soft)" : "var(--red)" }}>{eur(m.net)}</div>
        {m.inc + m.out > 0 && <div className="parti" aria-hidden="true"><i className="v" style={{ flexGrow: m.inc }} /><i style={{ flexGrow: m.out }} /></div>}
        <div className="grid2">
          <div className="stat"><span className="t-label">Entrate</span><b className="venom">{eur(m.inc)}</b></div>
          <div className="stat"><span className="t-label">Spese</span><b>{eur(m.out)}</b></div>
        </div>
        <Cresta mov={m.rows as any} mese={month} alta={120} />
      </div>
      <div className="t-h2">Per attività</div>
      <div className="rows">
        {Object.keys(m.by).length ? Object.entries(m.by).map(([a, v]) => (
          <div className="row" key={a} style={{ cursor: "default" }}>
            <div className="grow"><div className="title">{a}</div><div className="sub">Entrate {eur(v.inc)}, spese {eur(v.out)}</div><div className="bar" style={{ marginTop: 9 }}><i style={{ width: (Math.max(v.inc, v.out) / Math.max(1, ...Object.values(m.by).map((z) => Math.max(z.inc, z.out)))) * 100 + "%", background: v.inc >= v.out ? undefined : "var(--bone2)" }} /></div></div>
            <b className={v.inc - v.out >= 0 ? "venom" : "red"}>{eur(v.inc - v.out)}</b>
          </div>
        )) : <div className="empty">Nessun movimento questo mese.</div>}
      </div>
      <div className="flex mt">
        <button className="btn block" onClick={() => open("tx", undefined, "entrata")}>+ Entrata</button>
        <button className="btn block" onClick={() => open("tx", undefined, "spesa")}>− Spesa</button>
      </div>
      <div className="t-h2">Movimenti</div>
      <div className="rows">
        {sorted.length ? sorted.map((t: Row) => (
          <button className="row" key={t.id} onClick={() => open("tx", t)}>
            <div className="grow">
              <div className="title">{t.note || t.category || t.activity}</div>
              <div className="sub">{[fmtDay(t.date), t.activity, clientName(clients, t.client_id), t.source !== "manuale" ? t.source : null].filter(Boolean).join(", ")}</div>
            </div>
            <b className={t.kind === "entrata" ? "venom" : ""}>{t.kind === "entrata" ? "+" : "−"}{eur(Number(t.amount), 2)}</b>
          </button>
        )) : <div className="empty">Ancora niente.</div>}
      </div>
      <div className="t-h2">Voci fisse</div>
      <div className="rows">
        {rec.map((r: Row) => (
          <button className="row" key={r.id} onClick={() => open("rec", r)}>
            <span className={"dot" + (r.active ? " on" : "")} />
            <div className="grow"><div className="title">{r.note}</div><div className="sub">Ogni mese il giorno {r.day_of_month}, {r.activity}</div></div>
            <b>{r.kind === "entrata" ? "+" : "−"}{eur(Number(r.amount))}</b>
          </button>
        ))}
        <button className="row" onClick={() => open("rec")}><span className="grow venom">+ Aggiungi voce fissa</span></button>
      </div>
    </>
  );
}

// ───────── Clienti ─────────
function Clients({ filter, admin = true }: { filter: string | null; admin?: boolean }) {
  const { rows } = useList("clients", { order: "updated_at" });
  const [q, setQ] = useState("");
  const f = filter ?? "tutti";
  const list = rows.filter((c: Row) =>
    (f === "tutti" ? c.stage !== "perso" : f === "potenziali" ? ["contattato", "preventivo"].includes(c.stage) : f === "attivi" ? ["chiuso", "attivo"].includes(c.stage) : c.stage === "perso") &&
    (!q || (c.name + " " + (c.business ?? "")).toLowerCase().includes(q.toLowerCase())));
  const monthly = rows.filter((c: Row) => c.stage === "attivo").reduce((s, c: Row) => s + Number(c.monthly_value || 0), 0);
  const pipeline = rows.filter((c: Row) => c.stage === "preventivo").reduce((s, c: Row) => s + Number(c.monthly_value || 0), 0);
  return (
    <>
      <div className="top"><div className="brand">Clienti</div><button className="btn sm" onClick={() => open("client")}>+ Nuovo</button></div>
      {admin && <div className="grid2" style={{ marginBottom: 14 }}>
        <div className="card stat"><span className="t-label">Attivi, al mese</span><b className="venom">{eur(monthly)}</b></div>
        <div className="card stat" style={{ marginTop: 0 }}><span className="t-label">In preventivo</span><b>{eur(pipeline)}</b></div>
      </div>}
      <div className="fasi" role="group" aria-label="Quanti clienti in ogni fase">
        {STAGES.filter(([v]) => v !== "perso").map(([v, l]) => { const n = rows.filter((c: Row) => c.stage === v).length; return <button key={v} type="button" className={v === "attivo" && n ? "piena" : undefined} onClick={() => go("/clienti?f=" + (["contattato", "preventivo"].includes(v) ? "potenziali" : "attivi"))}><b>{n}</b><span>{l}</span></button>; })}
      </div>
      <input className="input" placeholder="Cerca" aria-label="Cerca un cliente" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} />
      <div className="chips" style={{ marginBottom: 12 }}>
        {[["tutti", "Tutti"], ["potenziali", "Potenziali"], ["attivi", "Attivi"], ["persi", "Persi"]].map(([v, l]) => (
          <button key={v} className={"chip" + (f === v ? " on" : "")} onClick={() => go("/clienti?f=" + v)}>{l}</button>
        ))}
      </div>
      <div className="rows">
        {list.length ? list.map((c: Row) => (
          <button className="row" key={c.id} onClick={() => go("/clienti/" + c.id)}>
            <Sigla nome={c.name} fase={c.stage} />
            <div className="grow"><div className="title">{c.name}</div><div className="sub">{[c.business, c.next_step].filter(Boolean).join(", ")}</div></div>
            <span className={"pill" + (c.stage === "attivo" ? " v" : c.stage === "preventivo" ? " a" : "")}>{stageLabel[c.stage]}</span>
          </button>
        )) : <div className="empty">Nessun cliente qui.</div>}
      </div>
    </>
  );
}

function ClientDetail({ id, admin }: { id: string; admin: boolean }) {
  const { rows: all } = useList("clients");
  const c = all.find((x: Row) => x.id === id);
  const { rows: events } = useList("events", { filters: [["client_id", "eq", id]], order: "starts_at" });
  const { rows: tasks } = useList(admin ? "tasks" : "events", admin ? { filters: [["client_id", "eq", id]], order: "due", asc: true } : { limit: 0 });
  const { rows: tx } = useList(admin ? "transactions" : "events", admin ? { filters: [["client_id", "eq", id]], order: "date" } : { limit: 0 });
  if (!c) return <div className="empty">Cliente non trovato.</div>;
  const total = (tx as Row[]).filter((t) => t.kind === "entrata").reduce((s, t) => s + Number(t.amount), 0);
  const setStage = async (s: string) => { await db.update("clients", id, { stage: s }); toast("Fase: " + stageLabel[s]); };
  return (
    <>
      <div className="top"><button className="btn sm" onClick={() => go("/clienti")}>‹ Clienti</button><button className="btn sm" onClick={() => open("client", c)}>Modifica</button></div>
      <div className="flex" style={{ gap: 16 }}><Sigla nome={c.name} fase={c.stage} /><div><div className="t-hero" style={{ fontSize: 42 }}>{c.name}</div>{c.business && <div className="mute" style={{ marginTop: 5 }}>{c.business}</div>}</div></div>
      <div className="chips mt" style={{ flexWrap: "wrap" }}>{STAGES.map(([v, l]) => <button key={v} className={"chip" + (c.stage === v ? " on" : "")} onClick={() => setStage(v)}>{l}</button>)}</div>
      <div className="card mt">
        {c.next_step && <p style={{ marginTop: 0 }}><span className="t-label">Prossimo passo</span><br />{c.next_step}</p>}
        <div className="flex wrap">
          {c.phone && <a className="btn sm" href={telHref(c.phone)}>Chiama</a>}
          {c.phone && <a className="btn sm" href={waHref(c.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
          {c.email && <a className="btn sm" href={mailHref(c.email)}>Email</a>}
          {c.instagram && <a className="btn sm" href={"https://instagram.com/" + handle(c.instagram)} target="_blank" rel="noopener noreferrer">Instagram</a>}
        </div>
        {["contattato", "preventivo"].includes(c.stage) && (
          <p className="small mute" style={{ marginBottom: 0 }}>
            Ultimo contatto: {daysSince(c.updated_at ?? c.created_at) === 0 ? "oggi" : daysSince(c.updated_at ?? c.created_at) + " giorni fa"}.{" "}
            <button className="btn sm" onClick={async () => { await db.update("clients", id, { stage: c.stage }); toast("Segnato: sentito oggi"); }}>Sentito oggi</button>
          </p>
        )}
        {admin && c.monthly_value != null && <p className="small mute">Vale {eur(Number(c.monthly_value))} al mese. Incassato in tutto: {eur(total)}.</p>}
        {c.notes && <p className="prose small">{c.notes}</p>}
      </div>
      <div className="t-h2 flex between">Appuntamenti <button className="btn sm" onClick={() => open("event", undefined, id)}>+</button></div>
      <div className="rows">{events.length ? events.map((e: Row) => (
        <button className="row" key={e.id} onClick={() => open("event", e)}>
          <div className="grow"><div className="title">{e.title}</div><div className="sub">{fmtDay(e.starts_at)}, ore {fmtTime(e.starts_at)}</div></div>
        </button>)) : <div className="empty">Nessuno.</div>}</div>
      {admin && (
        <>
          <div className="t-h2 flex between">Lavori <button className="btn sm" onClick={() => open("task", undefined, id)}>+</button></div>
          <div className="rows">{tasks.length ? (tasks as Row[]).map((t) => <TaskRow key={t.id} t={t} clients={all} />) : <div className="empty">Nessuno.</div>}</div>
        </>
      )}
    </>
  );
}

// ───────── Agenda ─────────
function Agenda({ saluta = false }: { saluta?: boolean }) {
  const [past, setPast] = useState(false);
  const [chi, setChi] = useState("");
  useEffect(() => { if (saluta) myName().then(setChi); }, [saluta]);
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const { rows } = useList("events", past
    ? { filters: [["starts_at", "lte", start.toISOString()]], order: "starts_at", limit: 60 }
    : { filters: [["starts_at", "gte", start.toISOString()]], order: "starts_at", asc: true, limit: 200 });
  const { rows: clients } = useList("clients");
  const groups: Record<string, Row[]> = {};
  for (const e of rows as Row[]) (groups[new Date(e.starts_at).toDateString()] ??= []).push(e);
  return (
    <>
      {saluta && chi && <p className="t-h2" style={{ margin: "4px 2px 16px" }}>Ciao {chi}.</p>}
      {saluta && daVedere() > 0 && (
        <button className="card hl" onClick={() => go("/corsi")}>
          <div className="title">{daVedere() === 11 ? "Inizia da qui: 11 video brevi" : `Ti mancano ${daVedere()} video nei Corsi`}</div>
          <div className="sub">Un minuto ciascuno. Parti dal primo, «Come lavoriamo».</div>
        </button>
      )}
      <div className="top"><div className="brand">Agenda</div><button className="btn sm" onClick={() => open("event")}>+ Nuovo</button></div>
      <div className="chips" style={{ marginBottom: 12 }}>
        <button className={"chip" + (!past ? " on" : "")} onClick={() => setPast(false)}>In arrivo</button>
        <button className={"chip" + (past ? " on" : "")} onClick={() => setPast(true)}>Passati</button>
      </div>
      {!past && <div className="settimana" role="group" aria-label="I prossimi sette giorni">
        {Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); const k = d.toDateString(), n = groups[k]?.length ?? 0; return (
          <button key={k} type="button" className={(i ? "" : "oggi") + (n ? " pieno" : "")} aria-label={`${d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric" })}: ${n ? n + (n === 1 ? " appuntamento" : " appuntamenti") : "libero"}`}
            onClick={() => (n ? document.getElementById("g-" + ymd(d))?.scrollIntoView({ behavior: "smooth", block: "start" }) : open("event", undefined, { giorno: ymd(d) }))}><span>{d.toLocaleDateString("it-IT", { weekday: "short" })}</span><b>{d.getDate()}</b><i /></button>
        ); })}
      </div>}
      {Object.keys(groups).length === 0 && <div className="rows"><div className="empty">{past ? "Nessun appuntamento passato." : "Nessun appuntamento. Tocca un giorno per segnarne uno."}</div></div>}
      {Object.entries(groups).map(([day, evs]) => (
        <div key={day} id={"g-" + ymd(new Date(day))} className="giorno">
          <div className="t-label">{new Date(day).toDateString() === new Date().toDateString() ? "Oggi" : new Date(day).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}</div>
          <div className="rows">{evs.map((e) => <EventRow key={e.id} e={e} clients={clients} />)}</div>
        </div>
      ))}
    </>
  );
}

// ───────── Lavori e piano editoriale ─────────
function Work() {
  const [view, setView] = useState<"stato" | "piano">("stato");
  const [st, setSt] = useState("da_fare");
  const { rows } = useList("tasks", { order: "due", asc: true });
  const { rows: clients } = useList("clients");
  const counts = Object.fromEntries(TASK_STATUS.map(([v]) => [v, (rows as Row[]).filter((t) => t.status === v).length]));
  const content = (rows as Row[]).filter((t) => t.kind !== "lavoro" && t.status !== "consegnato");
  const byWeek: Record<string, Row[]> = {};
  for (const t of content) {
    const k = t.due ? (() => { const d = new Date(t.due + "T12:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return "Settimana del " + d.toLocaleDateString("it-IT", { day: "numeric", month: "short" }); })() : "Senza data";
    (byWeek[k] ??= []).push(t);
  }
  return (
    <>
      <div className="top"><div className="brand">Lavori</div><button className="btn sm" onClick={() => open("task")}>+ Nuovo</button></div>
      <div className="seg">
        <button className={view === "stato" ? "on" : ""} onClick={() => setView("stato")}>Stato lavori</button>
        <button className={view === "piano" ? "on" : ""} onClick={() => setView("piano")}>Piano editoriale</button>
      </div>
      {view === "stato" ? (
        <>
          <div className="chips" style={{ marginBottom: 12 }}>
            {TASK_STATUS.map(([v, l]) => <button key={v} className={"chip" + (st === v ? " on" : "")} onClick={() => setSt(v)}>{l} {counts[v]}</button>)}
          </div>
          <div className="rows">
            {(rows as Row[]).filter((t) => t.status === st).map((t) => (
              <div key={t.id} style={{ display: "flex", alignItems: "center" }}>
                <div style={{ flex: 1, minWidth: 0 }}><TaskRow t={t} clients={clients} /></div>
                {st !== "consegnato" && (
                  <button className="btn sm" style={{ marginRight: 14, width: 44, padding: 0 }} aria-label="Avanti" onClick={async () => {
                    const next = TASK_STATUS[TASK_STATUS.findIndex(([v]) => v === st) + 1][0];
                    await db.update("tasks", t.id!, { status: next }); toast(statusLabel[next]);
                  }}><span className="freccia">{icons.avanti}</span></button>
                )}
              </div>
            ))}
            {counts[st] === 0 && <div className="empty">Niente qui.</div>}
          </div>
        </>
      ) : (
        <>
          {Object.keys(byWeek).length === 0 && <div className="rows"><div className="empty">Aggiungi reel, caroselli e post con una data: li vedi qui settimana per settimana.</div></div>}
          {Object.entries(byWeek).map(([w, ts]) => (
            <div key={w} style={{ marginBottom: 14 }}>
              <div className="t-label" style={{ margin: "0 0 10px 4px" }}>{w}</div>
              <div className="rows">{ts.map((t) => <TaskRow key={t.id} t={t} clients={clients} />)}</div>
            </div>
          ))}
        </>
      )}
    </>
  );
}

// ───────── Altro ─────────
function More({ admin }: { admin: boolean }) {
  const G: [string, [string, string, React.ReactNode, string?][]][] = admin
    ? [["Ogni giorno", [["/richieste", "Richieste dalla pagina", icons.inbox], ["/squadra", "Squadra di agenti", icons.squadra], ["/agenti", "Agenti dei clienti", icons.chat], ["/video", "Numeri dei video", icons.numeri]]],
      ["Dove stai andando", [["/rotta", "Rotta verso il traguardo", icons.rotta], ["/piano", "Piano settimana per settimana", icons.piano], ["/altro/obiettivi", "Obiettivi del mese", icons.mira], ["/messaggi", "Listino e messaggi pronti", icons.prezzi]]],
      ["Conti", [["/altro/fatture", "Fatture per il commercialista", icons.fattura], ["/altro/crediti", "Crediti AI", icons.crediti]]],
      ["Chi collabora", [["/corsi", "Corsi e aggiornamenti", icons.play], ["/registro", "Cosa ha risposto l'assistente", icons.registro]]],
      ["Le altre app", [["../radar/", "RADAR", icons.radar, "Cosa va di moda oggi"], ["../voce/", "VOCE", icons.voce, "Il tuo assistente a voce"]]],
      ["Sistema", [["/stato", "Cosa è acceso", icons.stato], ["/altro/impostazioni", "Impostazioni", icons.gear]]]]
    : [["Il tuo telefono", [["/altro/impostazioni", "Impostazioni", icons.gear]]]];
  return (
    <>
      <div className="top"><div className="brand">Altro</div></div>
      {G.map(([titolo, voci]) => (
        <div className="gruppo" key={titolo}>
          <div className="t-label">{titolo}</div>
          <div className="rows">{voci.map(([k, l, ic, sotto]) => k.startsWith("..") ? <Voce key={k} icona={ic} nome={l} sotto={sotto} href={k} /> : <Voce key={k} icona={ic} nome={l} sotto={sotto} onClick={() => go(k)} />)}</div>
        </div>
      ))}
    </>
  );
}
const Back = () => <button className="btn sm" onClick={() => go("/altro")}>‹ Altro</button>;

function Goals() {
  const [month, setMonth] = useState(thisMonth());
  const { rows } = useList("goals", { filters: [["month", "eq", month]] });
  return (
    <>
      <div className="top"><Back /><button className="btn sm" onClick={() => open("goal")}>+ Nuovo</button></div>
      <div className="flex between"><div className="brand">Obiettivi</div><input className="input" style={{ width: 160 }} type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></div>
      <div className="mt">{rows.length ? rows.map((g: Row) => <GoalCard key={g.id} g={g} />) : <div className="rows"><div className="empty">Nessun obiettivo per questo mese.</div></div>}</div>
    </>
  );
}

function Credits() {
  const { rows } = useList("credits", { order: "tool", asc: true });
  return (
    <>
      <div className="top"><Back /><button className="btn sm" onClick={() => open("credit")}>+ Strumento</button></div>
      <div className="brand" style={{ marginBottom: 14 }}>Crediti AI</div>
      {rows.map((c: Row) => {
        const low = c.low_at != null && Number(c.balance) <= Number(c.low_at);
        const pct = c.monthly ? Math.min(100, (Number(c.balance) / Number(c.monthly)) * 100) : null;
        return (
          <button key={c.id} className="card" style={{ width: "100%", textAlign: "left", display: "block", cursor: "pointer" }} onClick={() => open("credit", c)}>
            <div className="flex between"><b>{c.tool}</b>{low && <span className="pill a">Bassi</span>}</div>
            <div className="t-hero" style={{ fontSize: 46, margin: "8px 0 10px" }}>{Number(c.balance).toLocaleString("it-IT")}</div>
            {pct != null && <div className={"bar" + (low ? " warn" : "")}><i style={{ width: pct + "%" }} /></div>}
            <div className="small mute mt">{[c.monthly && `${Number(c.monthly).toLocaleString("it-IT")} al mese`, c.renew_day && `si rinnova il ${c.renew_day}`, c.cost_eur && eur(Number(c.cost_eur)) + "/mese"].filter(Boolean).join(", ") || "Tocca per aggiornare"}</div>
          </button>
        );
      })}
      <p className="small mute">Aggiorna i crediti dopo una sessione di lavoro. Quando scendono sotto la soglia ti arriva una notifica.</p>
    </>
  );
}

function Invoices() {
  const { rows } = useList("invoices", { order: "date" });
  const { rows: clients } = useList("clients");
  const label: Record<string, string> = { bozza: "Bozza", al_commercialista: "Al commercialista", emessa: "Emessa", pagata: "Pagata" };
  const exportCsv = () => {
    const lines = [["Numero", "Data", "Cliente", "Descrizione", "Importo", "Stato", "Scadenza", "Note"].join(";")];
    for (const i of rows as Row[]) lines.push([i.number, i.date, clientName(clients, i.client_id), i.description, String(i.amount).replace(".", ","), label[i.status], i.due, i.notes].map((x) => `"${String(x ?? "").replace(/^(?=[=+\-@\t\r])/, "'").replace(/"/g, '""')}"`).join(";"));
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `fatture-${thisMonth()}.csv`; a.click();
  };
  return (
    <>
      <div className="top"><Back /><button className="btn sm" onClick={() => open("invoice")}>+ Nuova</button></div>
      <div className="brand">Fatture</div>
      <p className="small mute">L'app le prepara, il commercialista le emette. Mandagli il file con tutte le bozze.</p>
      <div className="rows">
        {rows.length ? rows.map((i: Row) => (
          <button className="row" key={i.id} onClick={() => open("invoice", i)}>
            <div className="grow"><div className="title">{clientName(clients, i.client_id) ?? "Senza cliente"} · {i.description}</div><div className="sub">{[i.number, fmtDay(i.date)].filter(Boolean).join(" · ")}</div></div>
            <div style={{ textAlign: "right" }}><b>{eur(Number(i.amount), 2)}</b><br /><span className={"pill" + (i.status === "pagata" ? " v" : i.status === "bozza" ? "" : " a")}>{label[i.status]}</span></div>
          </button>
        )) : <div className="empty">Nessuna fattura.</div>}
      </div>
      {rows.length > 0 && <button className="btn block mt" onClick={exportCsv}>Scarica il file per il commercialista</button>}
    </>
  );
}

/** Chi può entrare come collaboratore: vede agenda, clienti e richieste, mai i soldi. */
function Inviti() {
  const [list, setList] = useState<string[]>([]);
  const [mail, setMail] = useState("");
  const [nome, setNome] = useState("");
  const load = () => { supabase?.from("invites").select("email").order("created_at").then(({ data }) => setList((data ?? []).map((x: any) => x.email))); };
  useEffect(load, []);
  if (!supabase) return null;
  const [pw, setPw] = useState<{ email: string; password?: string; esiste?: boolean } | null>(null);
  const add = async (again?: string) => {
    const e = (again ?? mail).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e)) return toast("Scrivi un'email valida");
    try {
      const { data } = await supabase!.auth.getSession();
      const r = await fetch("/api/invita", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + (data.session?.access_token ?? "") }, body: JSON.stringify({ email: e, nome: again ? "" : nome.trim() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) return toast(r.status === 503 ? "Il server non riesce a creare l'account" : "Invito non riuscito");
      setPw({ email: e, password: j.password, esiste: j.esiste }); setMail(""); setNome(""); load();
    } catch { toast("Invito non riuscito: controlla la connessione"); }
  };
  const rinomina = async (e: string) => {
    const n = (window.prompt("Come si chiama? È il nome del saluto «Ciao …».") ?? "").trim();
    if (n.length < 2) return;
    const { data } = await supabase!.auth.getSession();
    const r = await fetch("/api/invita", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + (data.session?.access_token ?? "") }, body: JSON.stringify({ email: e, nome: n, soloNome: true }) }).catch(() => null);
    toast(r?.ok ? "Nome salvato: " + n : r?.status === 404 ? "Prima crea il suo account" : "Non riesco a salvare il nome");
  };
  // Lo fa il server: oltre all'invito toglie l'accesso vero e proprio, anche a chi ha già l'account.
  const del = async (e: string) => {
    if (!window.confirm(`Tolgo l'accesso a ${e}? Da subito non vede più niente.`)) return;
    try {
      const { data } = await supabase!.auth.getSession();
      const r = await fetch("/api/invita", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + (data.session?.access_token ?? "") }, body: JSON.stringify({ email: e, togli: true }) });
      const j = await r.json().catch(() => ({}));
      toast(r.ok ? "Accesso tolto" : j.errore === "admin" ? "Questo è il tuo account: non lo tolgo" : "Non riesco a togliere l'accesso: riprova");
      load();
    } catch { toast("Non riesco a togliere l'accesso: controlla la connessione"); }
  };
  return (
    <div className="card mt">
      <div className="t-label">Collaboratori</div>
      <p className="small mute" style={{ marginTop: 6 }}>Chi inviti vede agenda, richieste, corsi e clienti. Soldi, lavori e agenti restano solo tuoi. Non parte nessuna email: l'account si crea qui e la password gliela dai tu.</p>
      {list.map((e) => <div key={e} className="flex wrap" style={{ marginTop: 12, gap: 8 }}><span className="small" style={{ flexBasis: "100%", overflowWrap: "anywhere" }}>{e}</span><button className="btn sm" onClick={() => rinomina(e)}>Nome</button><button className="btn sm" onClick={() => add(e)}>Crea account</button><button className="btn sm" onClick={() => del(e)}>Togli</button></div>)}
      <div className="mt"><input className="input" maxLength={40} placeholder="Nome (per il saluto)" value={nome} onChange={(e) => setNome(e.target.value)} /></div>
      <div className="flex" style={{ marginTop: 8 }}><input className="input grow" type="email" placeholder="email@esempio.it" value={mail} onChange={(e) => setMail(e.target.value)} /><button className="btn sm" onClick={() => add()}>Invita</button></div>
      {pw && (
        <div className="card" style={{ borderColor: "var(--venom)" }}>
          {pw.password
            ? <><div className="small">Account pronto per {pw.email}. Password provvisoria, la vedi solo adesso:</div><div className="title" style={{ margin: "8px 0", fontFamily: "ui-monospace, monospace", userSelect: "all" }}>{pw.password}</div><div className="small mute">Dagliela tu. Entra con email e password e la cambia da Impostazioni.</div></>
            : <div className="small">{pw.email} ha già un account: entra con la password che ha.</div>}
          <button className="btn sm mt" onClick={() => setPw(null)}>Ho fatto</button>
        </div>
      )}
    </div>
  );
}

function Settings({ admin }: { admin: boolean }) {
  const [fid, setFid] = useState(faceId.enabled());
  const [can, setCan] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState("");
  useEffect(() => { faceId.supported().then((x) => setCan(!!x)); }, []);
  return (
    <>
      <div className="top"><Back /></div>
      <div className="brand" style={{ marginBottom: 14 }}>Impostazioni</div>
      <div className="rows">
        <div className="row" style={{ cursor: "default" }}>
          <div className="grow"><div className="title">Face ID</div><div className="sub">{can ? "Chiede il viso quando apri l'app" : "Non disponibile su questo dispositivo"}</div></div>
          <button className={"btn sm" + (fid ? " primary" : "")} disabled={!can} onClick={async () => {
            if (fid) { faceId.disable(); setFid(false); toast("Face ID disattivato"); return; }
            try { await faceId.enable("REGIA"); setFid(true); toast("Face ID attivo"); } catch { toast("Face ID non attivato"); }
          }}>{fid ? "Attivo" : "Attiva"}</button>
        </div>
        <div className="row" style={{ cursor: "default" }}>
          <div className="grow"><div className="title">Notifiche</div><div className="sub">{admin ? "Appuntamenti, pagamenti, consegne, crediti, riepilogo del lunedì" : "Richieste nuove e promemoria degli appuntamenti"}</div></div>
          <button className="btn sm" onClick={() => enablePush("regia").then(() => testPush()).then((n) => toast(n ? "Notifiche attive: ti ho mandato una prova" : "Attivate, ma la prova non è arrivata: riapri l'app e riprova")).catch((e) => toast(e.message))}>Attiva e prova</button>
        </div>
        {!DEMO && <button className="row" onClick={() => setPwOpen(true)}><span className="grow title">Imposta o cambia password</span><span className="freccia">{icons.avanti}</span></button>}
        {DEMO
          ? <button className="row" onClick={() => { db.resetDemo(); toast("Anteprima azzerata"); }}><span className="grow title">Rimetti i dati di esempio</span></button>
          : <button className="row" onClick={() => supabase!.auth.signOut()}><span className="grow title red">Esci</span></button>}
      </div>
      <WhatsAppBox />
      {admin && !DEMO && <Inviti />}
      {pwOpen && (
        <Sheet title="Password" onClose={() => setPwOpen(false)}>
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (pw.length < 12) { toast("Almeno 12 caratteri: va bene anche una frase"); return; }
            const { error } = await supabase!.auth.updateUser({ password: pw });
            if (error) toast("Errore: " + error.message); else { toast("Password salvata"); setPw(""); setPwOpen(false); }
          }}>
            <input className="input" type="password" autoComplete="new-password" placeholder="Nuova password (almeno 12 caratteri)" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
            <button className="btn primary block mt">Salva password</button>
          </form>
        </Sheet>
      )}
      <p className="small mute mt">Per le notifiche su iPhone: apri REGIA dall'icona sulla schermata Home, non da Safari.</p>
    </>
  );
}
