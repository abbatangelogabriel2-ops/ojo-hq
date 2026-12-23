// Promemoria di REGIA. Lo chiama ogni ora GitHub Actions (senza chiavi: basta l'indirizzo).
// Ogni avviso parte una volta sola, anche se l'indirizzo viene chiamato più volte:
// appuntamenti segnati come avvisati, richieste segnate, riepiloghi del mattino una volta al giorno.
// Lo chiama anche Vercel, a orari fissi (vercel.json → crons): GitHub arriva spesso con mezz'ora o più di ritardo.
import type { VercelRequest, VercelResponse } from "./_vercel.js";
import { service, supaUrl } from "./_ai.js";
import { sendPush, type Msg } from "./_push.js";
import { waitUntil } from "@vercel/functions";
import { allarmi, report, salvaNumeri, statoGiro } from "./_radar.js";

type Db = ReturnType<typeof service>;

function rome(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", weekday: "short", hour12: false,
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24, weekday: p.weekday as string, month: `${p.year}-${p.month}` };
}
const eur = (n: number) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
const time = (iso: string) => new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const ADMIN = { roles: ["admin"] }, TUTTI = { roles: ["admin", "collab"] };

/** Quello che la pagina promette a chi scrive: le richieste si cancellano dopo dodici mesi. In più i contatori vecchi, che non servono più. */
async function pulizia(db: Db) {
  const fa = (giorni: number) => new Date(Date.now() - giorni * 864e5).toISOString();
  await db.from("requests").delete().lt("created_at", fa(365));
  await db.from("rate_limits").delete().lt("day", fa(14).slice(0, 10));
}

export async function giro(db: Db, now = rome()) {
  const out = { appuntamenti: 0, richieste: 0, mattino: false };
  const send = (m: Msg, o: { roles: string[] }) => sendPush(db, m, o);

  // Lucchetto leggero: due chiamate nello stesso minuto non fanno il giro due volte.
  const { data: lock } = await db.from("settings").select("value").eq("key", "promemoria").maybeSingle();
  const stato: any = lock?.value ?? {};
  if (stato.at && Date.now() - Date.parse(stato.at) < 60e3) return { ...out, saltato: true };
  // Chiamate nello stesso istante: passa solo la prima, il conto lo tiene il database.
  const { data: primo } = await db.rpc("rate_hit", { p_key: `giro:promemoria:${Math.floor(Date.now() / 60e3)}`, p_max: 1 });
  if (primo === false) return { ...out, saltato: true };
  await db.from("settings").upsert({ key: "promemoria", value: { ...stato, at: new Date().toISOString() } });

  // 1) appuntamenti nei prossimi 100 minuti: a Gabriel e a chi collabora
  const from = new Date(), to = new Date(Date.now() + 100 * 60e3);
  const { data: evs } = await db.from("events").select("id,title,starts_at,place").eq("reminded", false).gte("starts_at", from.toISOString()).lte("starts_at", to.toISOString());
  for (const e of evs ?? []) {
    const { data: preso } = await db.from("events").update({ reminded: true }).eq("id", e.id).eq("reminded", false).select("id");
    if (!preso?.length) continue;
    await send({ title: `Alle ${time(e.starts_at)}: ${e.title}`.slice(0, 60), body: e.place ?? "Appuntamento", url: "./#/agenda", tag: "ev-" + e.id }, TUTTI);
    out.appuntamenti++;
  }

  // 2) voci fisse del mese
  const { data: rec } = await db.from("recurring").select("*").eq("active", true);
  const day = Number(now.date.slice(8, 10));
  for (const r of rec ?? []) {
    if (day < r.day_of_month || (r.last_run && String(r.last_run).slice(0, 7) === now.month)) continue;
    const date = `${now.month}-${String(r.day_of_month).padStart(2, "0")}`;
    await db.from("transactions").upsert({ kind: r.kind, amount: r.amount, activity: r.activity, note: r.note, client_id: r.client_id, date, source: "fissa", external_id: `rec-${r.id}-${now.month}` }, { onConflict: "external_id", ignoreDuplicates: true });
    await db.from("recurring").update({ last_run: date }).eq("id", r.id);
  }

  // 3) il mattino, una volta al giorno dalle 8 in poi
  if (now.hour >= 8 && stato.mattino !== now.date) {
    await db.from("settings").upsert({ key: "promemoria", value: { ...stato, at: new Date().toISOString(), mattino: now.date } });
    out.mattino = true;
    await pulizia(db);
    const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    const { data: due } = await db.from("tasks").select("title,due").neq("status", "consegnato").lte("due", tomorrow);
    if (due?.length) {
      const late = due.filter((t: any) => t.due < now.date).length;
      await send({ title: `Da consegnare: ${due.length}`, body: due.slice(0, 3).map((t: any) => t.title).join(" · ") + (late ? ` (${late} in ritardo)` : ""), url: "./#/lavori", tag: "due" }, ADMIN);
    }
    const in3 = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
    const { data: inv } = await db.from("invoices").select("description,amount,due").neq("status", "pagata").not("due", "is", null).lte("due", in3);
    if (inv?.length) await send({ title: `Pagamenti in scadenza: ${inv.length}`, body: inv.map((i: any) => `${i.description} ${eur(Number(i.amount))}`).join(" · ").slice(0, 160), url: "./#/altro/fatture", tag: "inv" }, ADMIN);
    const { data: cr } = await db.from("credits").select("tool,balance,low_at");
    const low = (cr ?? []).filter((c: any) => c.low_at != null && Number(c.balance) <= Number(c.low_at));
    if (low.length) await send({ title: "Crediti AI bassi", body: low.map((c: any) => `${c.tool}: ${c.balance}`).join(" · "), url: "./#/altro/crediti", tag: "credits" }, ADMIN);
    const { data: cold } = await db.from("clients").select("name,updated_at").in("stage", ["contattato", "preventivo"]).lte("updated_at", new Date(Date.now() - 4 * 864e5).toISOString());
    if (cold?.length) await send({ title: `Da ricontattare: ${cold.length}`, body: cold.slice(0, 4).map((c: any) => c.name).join(" · "), url: "./#/", tag: "cold" }, ADMIN);
    if (now.weekday === "Mon") {
      const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
      const { data: tx } = await db.from("transactions").select("kind,amount").gte("date", weekAgo).lt("date", now.date);
      const inc = (tx ?? []).filter((t: any) => t.kind === "entrata").reduce((s: number, t: any) => s + Number(t.amount), 0);
      const spe = (tx ?? []).filter((t: any) => t.kind === "spesa").reduce((s: number, t: any) => s + Number(t.amount), 0);
      const { count } = await db.from("events").select("id", { count: "exact", head: true }).gte("starts_at", new Date().toISOString()).lte("starts_at", new Date(Date.now() + 7 * 864e5).toISOString());
      await send({ title: "La tua settimana", body: `Scorsa: +${eur(inc)} / −${eur(spe)}. Questa: ${count ?? 0} appuntamenti.`, url: "./#/", tag: "week" }, ADMIN);
    }
  }

  // 4) richieste dalla pagina non ancora segnalate
  const { data: nuove, error } = await db.from("requests").select("id,name").eq("notified", false).eq("status", "nuova").limit(300);
  if (!error && nuove?.length) {
    const sent = await send({ title: nuove.length === 1 ? "Nuova richiesta dalla pagina" : `${nuove.length} richieste nuove dalla pagina`, body: nuove.slice(0, 4).map((x: any) => String(x.name).slice(0, 40)).join(", ").slice(0, 120), url: "./#/richieste", tag: "richiesta" }, TUTTI);
    if (sent) await db.from("requests").update({ notified: true }).in("id", nuove.map((x: any) => x.id));
    out.richieste = nuove.length;
  }
  return out;
}

export default async function handler(req: VercelRequest, res: VercelResponse, o: { db?: Db; dopo?: (p: Promise<unknown>) => void } = {}) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET" && req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return res.status(405).json({ errore: "metodo" }); }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !supaUrl()) return res.status(503).json({ errore: "non_attiva" });
  const tipo = String(req.query?.tipo ?? "");
  const db = o.db ?? service(), dopo = o.dopo ?? waitUntil;
  if (tipo === "radar" || tipo === "allarmi") return radar(req, res, tipo, db, dopo);
  // Ogni giro dei promemoria guarda anche RADAR: se il report di oggi manca o è a metà, lo fa andare avanti. Se è tutto a posto non fa niente.
  dopo(report(db, { deadline: Date.now() + 285e3 }).catch(() => null));
  try {
    const r = await giro(db);
    // Fuori si dice solo che il giro è fatto: nessun nome, nessun dato.
    return res.status(200).json({ ok: true, saltato: Boolean((r as any).saltato) });
  } catch {
    return res.status(500).json({ ok: false });
  }
}

// RADAR. GET (lo chiamano gli orologi, senza chiavi): fa o completa il report solo se è l'ora giusta e non è già intero.
// POST con l'accesso di Gabriel: «Rifallo» o «Riprova» dall'app RADAR (al massimo 6 volte al giorno).
// ?stato=1 con l'accesso di Gabriel: com'è andato l'ultimo giro.
const FORZATI_AL_GIORNO = 6;
async function radar(req: VercelRequest, res: VercelResponse, tipo: "radar" | "allarmi", db: Db, dopo: (p: Promise<unknown>) => void) {
  const deadline = Date.now() + 285e3;
  let force = false;
  // Senza accesso si vede solo se il report di oggi c'è (intero, a metà, manca) e se va avanti da solo. Il motivo di un errore lo legge solo Gabriel nell'app.
  if (req.query?.stato && !req.headers.authorization) { const s = await statoGiro(db); return res.status(200).json({ oggi: s.oggi, inCorso: s.inCorso, riprova: s.riprova, ultimo: s.ultimo, esito: s.esito }); }
  if (req.method === "POST" || req.query?.stato) {
    const auth = String(req.headers.authorization ?? "");
    const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    if (!token || token.length > 4000) return res.status(401).json({ errore: "accesso" });
    const { data: u, error } = await db.auth.getUser(token);
    if (error || !u?.user) return res.status(401).json({ errore: "accesso" });
    const { data: p } = await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
    if (p?.role !== "admin") return res.status(403).json({ errore: "solo_admin" });
    if (req.query?.stato) return res.status(200).json(await statoGiro(db));
    if (req.query?.numeri) {
      try { return res.status(200).json(await salvaNumeri(db, (req.body && typeof req.body === "object") ? req.body : String(req.body ?? ""))); }
      catch (e: any) { return res.status(400).json({ errore: String(e?.message ?? "non valido").slice(0, 160) }); }
    }
    if (tipo === "radar") {
      const oggi = rome().date;
      const { data: f } = await db.from("settings").select("value").eq("key", "radar_forzati").maybeSingle();
      const v: any = f?.value ?? {};
      const n = v.date === oggi ? Number(v.n) || 0 : 0;
      if (n >= FORZATI_AL_GIORNO) return res.status(429).json({ errore: "Per oggi l'hai già rifatto 6 volte: riprova domani." });
      await db.from("settings").upsert({ key: "radar_forzati", value: { date: oggi, n: n + 1 } });
      force = true;
    }
  }
  // Da un orologio: risponde subito e lavora dopo (il giro dura minuti, non serve tenere aperta la chiamata).
  if (req.method === "GET") {
    if (tipo === "radar") { const s = await statoGiro(db); if (s.oggi === "intero" && !s.passo) return res.status(200).json({ partito: false, oggi: s.oggi }); }
    dopo((tipo === "radar" ? report(db, { deadline, continua: Boolean(req.query?.continua) }) : allarmi(db, { deadline })).catch(() => null));
    return res.status(202).json({ partito: true });
  }
  try {
    const r = tipo === "radar" ? await report(db, { force, deadline }) : await allarmi(db, { deadline });
    return res.status(200).json(r);
  } catch (e: any) {
    // Solo un messaggio corto: niente dati dei clienti.
    return res.status(500).json({ fatto: false, errore: String(e?.message ?? "errore").slice(0, 200) });
  }
}
