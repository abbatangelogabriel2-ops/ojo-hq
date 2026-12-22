import { useEffect, useState } from "react";
import { currentRole, db, DEMO, supabase, type Row } from "../shared/db";
import {
  DemoBanner, enablePush, faceId, FaceIdGate, fmtDay, go, icons, Login, Sheet, Tabs, toast, Toaster, today, useList, useRoute, useSession, Vote, ExtLink, handle,
} from "../shared/kit";
import { Quadrante } from "../shared/grafici";

export const NICHES: Record<string, string> = {
  meme_magliette: "Di moda adesso",
  ai_creator: "Video AI e creator",
  attivita_locali: "Attività locali",
  marketing: "Marketing e strategie",
};

const REGIONI: Record<string, string> = { IT: "in Italia", US: "negli Stati Uniti", GLOBAL: "nel mondo" };

export default function App() {
  const session = useSession();
  const [role, setRole] = useState<string | null>(DEMO ? "admin" : null);
  const [fermo, setFermo] = useState(false);
  useEffect(() => { if (session === "in") currentRole().then((r) => setRole(r ?? "in_attesa")).catch(() => setFermo(true)); }, [session]);
  if (session === "in" && !role && fermo) return <div className="login"><p>Non riesco a leggere il tuo account.</p><p className="small mute">Controlla la connessione e riprova.</p><button className="btn mt" onClick={() => location.reload()}>Riprova</button></div>;
  if (session === "loading" || (session === "in" && !role)) return <div className="login mute">Si sta aprendo…</div>;
  if (session === "out") return <Login app="RADAR" />;
  if (role !== "admin") return <div className="login"><p className="mute">RADAR è solo per Gabriel.</p><button className="btn mt" onClick={() => supabase?.auth.signOut()}>Esci</button></div>;
  return <FaceIdGate><Shell /></FaceIdGate>;
}

function Shell() {
  const r = useRoute();
  const sec = "/" + (r.parts[0] ?? "");
  const s = r.parts[0] === "idee" ? <Ideas /> : r.parts[0] === "lezioni" ? <Lessons /> : r.parts[0] === "allarmi" ? <Alerts /> : r.parts[0] === "fonti" ? <Sources /> : <Today />;
  return (
    <>
      <main className="app"><DemoBanner />{s}</main>
      <Tabs active={sec} items={[
        { to: "/", label: "Oggi", icon: icons.radar },
        { to: "/idee", label: "Idee", icon: icons.bulb },
        { to: "/lezioni", label: "Lezioni", icon: icons.book },
        { to: "/allarmi", label: "Allarmi", icon: icons.bell },
        { to: "/fonti", label: "Fonti", icon: icons.gear },
      ]} />
      <Toaster />
    </>
  );
}

function useLatestDate() {
  const { rows } = useList("radar_reports", { order: "date", limit: 1 });
  return rows[0] as Row | undefined;
}

function Today() {
  const rep = useLatestDate();
  const date = rep?.date ?? today();
  const { rows: trends } = useList("trends", { filters: [["date", "eq", date]], order: "heat" });
  const [niche, setNiche] = useState("tutte");
  const list = (trends as Row[]).filter((t) => niche === "tutte" || t.niche === niche);
  const [sel, setSel] = useState<Row | null>(null);
  return (
    <>
      <div className="top"><div className="brand">RADAR<i>.</i></div><span className="small mute">{rep ? fmtDay(rep.date) : ""}</span></div>
      <div className="griglia">
      <div>
      {trends.length > 0 && (
        <>
          <Quadrante segnali={(trends as Row[]).map((t) => ({ id: String(t.id), nome: t.title, calore: Number(t.heat), gruppo: t.niche }))} gruppi={Object.entries(NICHES)} acceso={niche} onApri={(id) => setSel((trends as Row[]).find((t) => String(t.id) === id) ?? null)} />
          <p className="small mute" style={{ textAlign: "center", margin: "14px 0 26px" }}>Più è vicino al centro, più è caldo. Tocca un punto.</p>
        </>
      )}
      {rep ? (
        <div className="card hl">
          <div className="t-title">{rep.headline}</div>
          <div className="prose" style={{ marginTop: 10, color: "var(--bone2)", fontSize: 15 }}>{rep.summary}</div>
          {rep.date !== today() && <p className="small" style={{ color: "var(--amber)" }}>Il report di oggi arriva verso le 13.</p>}
          <Giro primo={false} />
        </div>
      ) : <div className="card hl"><div className="t-title">Ancora nessun report</div><p className="mute">Arriva da solo ogni giorno verso le 13. Il primo puoi farlo partire subito.</p><Giro primo /></div>}
      </div>
      <div>
      <div className="t-h2">Cosa sale</div>
      <div className="chips" style={{ marginBottom: 12 }}>
        <button className={"chip" + (niche === "tutte" ? " on" : "")} onClick={() => setNiche("tutte")}>Tutte</button>
        {Object.entries(NICHES).map(([k, l]) => <button key={k} className={"chip" + (niche === k ? " on" : "")} onClick={() => setNiche(k)}>{l}</button>)}
      </div>
      <div className="rows">
        {list.length ? list.map((t) => (
          <button className="row" key={t.id} onClick={() => setSel(t)}>
            <span className="calore">{t.heat}</span>
            <div className="grow"><div className="title" style={{ whiteSpace: "normal", lineHeight: 1.25 }}>{t.title}</div><div className="heat" style={{ width: t.heat + "%" }} /><div className="sub" style={{ marginTop: 7 }}>{NICHES[t.niche]}{REGIONI[t.region] ? ", " + REGIONI[t.region] : ""}</div></div>
          </button>
        )) : <div className="empty">Nessun trend per questa nicchia.</div>}
      </div>
      </div>
      </div>
      {sel && (
        <Sheet title={sel.title} onClose={() => setSel(null)}>
          <div className="flex" style={{ gap: 14 }}><span className="calore" style={{ width: "auto", fontSize: 52 }}>{sel.heat}</span><div className="grow"><div className="small mute">{NICHES[sel.niche]}{REGIONI[sel.region] ? ", " + REGIONI[sel.region] : ""}</div><div className="heat" style={{ width: sel.heat + "%", marginTop: 6 }} /></div></div>
          {sel.why && <><div className="t-label mt">Perché sale</div><p className="prose">{sel.why}</p></>}
          {sel.how_to_use && <><div className="t-label">Come usarlo</div><p className="prose">{sel.how_to_use}</p></>}
          {(sel.links ?? []).length > 0 && <><div className="t-label">Fonti</div>{sel.links.map((l: any, i: number) => <p key={i} className="small"><ExtLink url={l?.url ?? l}>{String(l?.title ?? l?.url ?? l)}</ExtLink></p>)}</>}
          <div className="flex between mt"><span className="mute small">Ti serve?</span>
            <Vote value={sel.vote} onVote={async (v) => { await db.update("trends", sel.id!, { vote: v }); setSel({ ...sel, vote: v }); toast("Grazie, RADAR impara"); }} /></div>
        </Sheet>
      )}
    </>
  );
}

function Ideas() {
  const { rows } = useList("ideas", { order: "date", limit: 60 });
  const [who, setWho] = useState("tutti");
  const names = Array.from(new Set((rows as Row[]).map((i) => i.for_whom ?? "Per te")));
  const list = (rows as Row[]).filter((i) => who === "tutti" || (i.for_whom ?? "Per te") === who);
  const [sel, setSel] = useState<Row | null>(null);
  const send = async (i: Row) => {
    await db.insert("tasks", { title: i.title, status: "idea", kind: /carosello/i.test(i.format ?? "") ? "carosello" : /storia/i.test(i.format ?? "") ? "storia" : "reel", client_id: i.client_id ?? null, source: "radar", notes: [i.hook && "Gancio: " + i.hook, i.format, i.script].filter(Boolean).join("\n\n") });
    await db.update("ideas", i.id!, { sent_to_regia: true });
    setSel((s) => (s ? { ...s, sent_to_regia: true } : s));
    toast("Mandata in REGIA");
  };
  return (
    <>
      <div className="top"><div className="brand">Idee</div></div>
      <div className="chips" style={{ marginBottom: 12 }}>
        <button className={"chip" + (who === "tutti" ? " on" : "")} onClick={() => setWho("tutti")}>Tutte</button>
        {names.map((n) => <button key={n} className={"chip" + (who === n ? " on" : "")} onClick={() => setWho(n)}>{n}</button>)}
      </div>
      {list.length === 0 && <div className="rows"><div className="empty">Le idee arrivano con il report delle 13.</div></div>}
      {list.map((i) => (
        <div className="card idea" key={i.id}>
          <button className="row" style={{ padding: 0, border: 0 }} onClick={() => setSel(i)}>
            <div className="grow">
              <span className="pill v">{i.for_whom ?? "Per te"}</span> <span className="small mute" style={{ marginLeft: 6 }}>{[fmtDay(i.date), i.format].filter(Boolean).join(", ")}</span>
              <div className="t-title" style={{ marginTop: 12 }}>{i.title}</div>
              {i.hook && <div className="sub" style={{ whiteSpace: "normal", fontSize: 15, marginTop: 7 }}>«{i.hook}»</div>}
            </div>
          </button>
          <div className="flex between mt">
            {i.sent_to_regia ? <span className="pill v">In REGIA</span> : <button className="btn sm primary" onClick={() => send(i)}>Manda in REGIA</button>}
            <Vote value={i.vote} onVote={(v) => db.update("ideas", i.id!, { vote: v })} />
          </div>
        </div>
      ))}
      {sel && (
        <Sheet title={sel.title} onClose={() => setSel(null)}>
          <span className="pill v">{sel.for_whom ?? "Per te"}</span> <span className="small mute">{sel.format}</span>
          {sel.hook && <><div className="t-label mt">Gancio</div><p>«{sel.hook}»</p></>}
          {sel.script && <><div className="t-label">Scaletta</div><p className="prose">{sel.script}</p></>}
          <button className="btn block" onClick={() => { navigator.clipboard?.writeText([sel.title, sel.hook, sel.script].filter(Boolean).join("\n\n")); toast("Copiata"); }}>Copia</button>
          {!sel.sent_to_regia && <button className="btn primary block mt" onClick={() => send(sel)}>Manda in REGIA</button>}
        </Sheet>
      )}
    </>
  );
}

function Lessons() {
  const { rows } = useList("lessons", { order: "date", limit: 40 });
  return (
    <>
      <div className="top"><div className="brand">Lezioni</div></div>
      {rows.length === 0 && <div className="rows"><div className="empty">Ogni giorno una lezione nuova.</div></div>}
      {(rows as Row[]).map((l) => (
        <div className="card" key={l.id}>
          <div className="small mute">{fmtDay(l.date)}</div>
          <div className="t-title" style={{ margin: "6px 0 0" }}>{l.title}</div>
          <p className="prose">{l.body}</p>
          {l.method_update && (
            <div className="card" style={{ background: "var(--s2)" }}>
              <div className="t-label">Proposta per i tuoi metodi</div>
              <p className="prose small">{l.method_update}</p>
              {l.method_status === "proposto" ? (
                <div className="flex">
                  <button className="btn sm primary" onClick={() => { db.update("lessons", l.id!, { method_status: "accettato" }); toast("Accettata: chiedi a Claude di aggiungerla al metodo"); }}>Accetta</button>
                  <button className="btn sm" onClick={() => db.update("lessons", l.id!, { method_status: "scartato" })}>Scarta</button>
                </div>
              ) : <span className={"pill" + (l.method_status === "accettato" ? " v" : "")}>{l.method_status === "accettato" ? "Accettata" : "Scartata"}</span>}
            </div>
          )}
          <div className="flex between mt"><span className="small mute">Utile?</span><Vote value={l.vote} onVote={(v) => db.update("lessons", l.id!, { vote: v })} /></div>
        </div>
      ))}
    </>
  );
}

function Alerts() {
  const { rows } = useList("alerts", { order: "created_at", limit: 50 });
  useEffect(() => { (rows as Row[]).filter((a) => !a.seen).forEach((a) => db.update("alerts", a.id!, { seen: true })); }, [rows.length]); // eslint-disable-line
  return (
    <>
      <div className="top"><div className="brand">Allarmi</div></div>
      <p className="small mute">Quando un trend esplode, RADAR ti manda una notifica. Controlla più volte al giorno.</p>
      {rows.length === 0 && <div className="rows"><div className="empty">Tutto tranquillo.</div></div>}
      {(rows as Row[]).map((a) => (
        <div className={"card" + (!a.seen ? " hl" : "")} key={a.id}>
          <div className="small mute">{new Date(a.created_at).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{a.niche ? ", " + NICHES[a.niche] : ""}</div>
          <div className="t-title" style={{ margin: "6px 0 8px" }}>{a.title}</div>
          {a.body && <p className="prose small" style={{ margin: 0 }}>{a.body}</p>}
          {(a.links ?? []).map((l: any, i: number) => <p key={i} className="small"><ExtLink url={l?.url ?? l}>{String(l?.title ?? l?.url ?? l)}</ExtLink></p>)}
        </div>
      ))}
    </>
  );
}

function Sources() {
  const { rows: acc } = useList("watch_accounts", { order: "platform", asc: true });
  const { rows: reps } = useList("radar_reports", { order: "date", limit: 1 });
  const [fid, setFid] = useState(faceId.enabled());
  const rep = reps[0] as Row | undefined;
  return (
    <>
      <div className="top"><div className="brand">Fonti</div><a className="btn sm" href="../regia/">REGIA ›</a></div>
      <div className="card">
        <div className="t-label">Dove guarda RADAR</div>
        <p className="small">Google Trends (Italia e mondo), Reddit e la ricerca web di Claude; YouTube Shorts, TikTok e Instagram quando aggiungi le loro chiavi. Studia 4 nicchie e i numeri dei tuoi post.</p>
        {rep && <p className="small mute">Ultimo report: {fmtDay(rep.date)}{rep.cost_eur != null ? `, costo ${Number(rep.cost_eur).toFixed(2).replace(".", ",")} €` : ""}</p>}
        {rep && rep.sources?.length > 0 && <p className="small mute">Fonti usate: {rep.sources.join(", ")}</p>}
      </div>
      <Numeri />
      <div className="t-h2">Account che studia</div>
      <div className="rows">
        {acc.length ? (acc as Row[]).map((a) => (
          <a key={a.id} className="row" href={a.platform === "instagram" ? `https://instagram.com/${handle(a.handle)}` : a.platform === "tiktok" ? `https://tiktok.com/@${handle(a.handle)}` : a.platform === "youtube" ? `https://youtube.com/@${handle(a.handle)}` : "#"} target="_blank" rel="noopener noreferrer">
            <div className="grow"><div className="title">{a.handle}</div><div className="sub">{[a.platform, a.niche && NICHES[a.niche], a.why].filter(Boolean).join(", ")}</div></div>
          </a>
        )) : <div className="empty">Li trova RADAR da solo, report dopo report.</div>}
      </div>
      <div className="t-h2">Impostazioni</div>
      <div className="rows">
        <div className="row" style={{ cursor: "default" }}>
          <div className="grow"><div className="title">Notifiche</div><div className="sub">Report delle 13 e allarmi</div></div>
          <button className="btn sm" onClick={() => enablePush("radar").then(() => toast("Notifiche attive")).catch((e) => toast(e.message))}>Attiva</button>
        </div>
        <div className="row" style={{ cursor: "default" }}>
          <div className="grow"><div className="title">Face ID</div></div>
          <button className={"btn sm" + (fid ? " primary" : "")} onClick={async () => {
            if (fid) { faceId.disable(); setFid(false); return; }
            try { await faceId.enable("RADAR"); setFid(true); toast("Face ID attivo"); } catch { toast("Face ID non attivato"); }
          }}>{fid ? "Attivo" : "Attiva"}</button>
        </div>
        {DEMO ? <button className="row" onClick={() => { db.resetDemo(); toast("Anteprima azzerata"); go("/"); }}><span className="grow title">Rimetti i dati di esempio</span></button>
          : <button className="row" onClick={() => supabase!.auth.signOut()}><span className="grow title red">Esci</span></button>}
      </div>
    </>
  );
}

// «Fallo adesso»: chiede al sito di rifare il report di oggi (2-4 minuti). Dice anche se l'ultimo giro è andato male.
function Giro({ primo }: { primo: boolean }) {
  const [st, setSt] = useState<{ inCorso: boolean; esito: string | null; errore: string | null; chiave: boolean } | null>(null);
  const [lavoro, setLavoro] = useState(false);
  const token = async () => (await supabase?.auth.getSession())?.data.session?.access_token ?? "";
  const leggi = async () => {
    if (DEMO || !supabase) return;
    try { const r = await fetch("/api/promemoria?tipo=radar&stato=1", { headers: { authorization: "Bearer " + (await token()) } }); if (r.ok) setSt(await r.json()); } catch { /* niente */ }
  };
  useEffect(() => { leggi(); }, []);
  if (DEMO || !supabase) return null;
  const parti = async () => {
    setLavoro(true);
    toast("Ci vogliono 2-4 minuti: puoi chiudere l'app, ti arriva la notifica.");
    try {
      const r = await fetch("/api/promemoria?tipo=radar", { method: "POST", headers: { authorization: "Bearer " + (await token()) } });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.fatto) { toast(`Report pronto: ${j.trend} trend e ${j.idee} idee.`); setTimeout(() => location.reload(), 1200); return; }
      toast(j.errore || (j.motivo === "già in corso" ? "Lo sta già facendo: aspetta un paio di minuti." : j.motivo ? "Non partito: " + j.motivo : "Non è riuscito: riprova tra poco."));
    } catch { toast("Il collegamento si è interrotto: se stava lavorando, il report arriva lo stesso tra poco."); }
    setLavoro(false);
    leggi();
  };
  return (
    <div className="mt">
      {st && !st.chiave && <p className="small" style={{ color: "var(--amber)" }}>Manca la chiave di Claude: si incolla in REGIA → Altro → Stato.</p>}
      {st?.esito === "errore" && <p className="small" style={{ color: "var(--amber)" }}>L'ultimo giro non è riuscito{st.errore ? ` (${st.errore})` : ""}. Riprova.</p>}
      {st?.esito === "ok" && st.errore && <p className="small" style={{ color: "var(--amber)" }}>{st.errore}</p>}
      <button className={"btn sm" + (primo ? " primary" : "")} disabled={lavoro || st?.inCorso || st?.chiave === false} onClick={parti}>
        {lavoro || st?.inCorso ? "Sto facendo il report…" : primo ? "Fai il primo report adesso" : "Rifallo adesso"}
      </button>
    </div>
  );
}

// I numeri veri dei post presi da Metricool: RADAR li usa per capire quali trend valgono per questo profilo.
function Numeri() {
  const { rows, reload } = useList("settings");
  const v: any = (rows as Row[]).find((r: any) => r.key === "profilo_numeri")?.value;
  const [apri, setApri] = useState(false);
  const [txt, setTxt] = useState("");
  if (DEMO || !supabase) return null;
  const salva = async () => {
    try {
      const token = (await supabase!.auth.getSession()).data.session?.access_token ?? "";
      const r = await fetch("/api/promemoria?tipo=radar&numeri=1", { method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: txt });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return toast(j.errore || "Non salvati.");
      toast(`Numeri salvati: ${j.post} post.`); setTxt(""); setApri(false); reload();
    } catch { toast("Non salvati: riprova."); }
  };
  return (
    <div className="card mt">
      <div className="t-label">I numeri del tuo profilo</div>
      <p className="small">{v?.post?.length ? `${v.post.length} post da ${v.fonte ?? "Metricool"}, aggiornati il ${fmtDay(v.aggiornato)}. RADAR li usa per scegliere i trend e le idee.` : "Non ancora caricati: senza, RADAR non sa cosa funziona da te."}</p>
      <button className="btn sm" onClick={() => setApri(!apri)}>{apri ? "Chiudi" : "Aggiorna"}</button>
      {apri && (
        <div className="mt">
          <textarea aria-label="Numeri del profilo" value={txt} onChange={(e) => setTxt(e.target.value)} rows={5} style={{ width: "100%" }} placeholder="Incolla qui i numeri che ti prepara Claude" />
          <button className="btn sm primary mt" disabled={txt.trim().length < 20} onClick={salva}>Salva i numeri</button>
        </div>
      )}
    </div>
  );
}
