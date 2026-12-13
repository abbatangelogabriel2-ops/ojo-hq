// La squadra: ogni mattina cinque agenti leggono REGIA e lasciano il loro rapporto nell'app (REGIA → Squadra).
// I conti e i controlli li fa il codice; il modello scrive solo i messaggi da mandare, il commento ai video e la cosa di oggi.
// Senza la chiave di Claude il giro si fa lo stesso, con il solo codice.
import { claude, env, GUARD, push, rome, sb } from "./lib.mjs";
import { ROTTA_DEFAULT, rotta, taxes } from "../src/shared/rotta.ts";

const now = rome();
const FORCE = process.env.FORCE === "true";
// Il lavoro parte due volte in UTC (ora legale e solare): va avanti solo quando a Roma sono le 6.
if (!FORCE && now.hour !== 6) { console.log(`A Roma sono le ${now.hour}: il giro parte alle 6.`); process.exit(0); }

const db = sb();
const AI = Boolean(process.env.ANTHROPIC_API_KEY);
const MODEL = process.env.SQUADRA_MODEL || undefined;
const eur = (n) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" }).format(n);
const int = (n) => new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0, useGrouping: "always" }).format(n);
const days = (iso) => Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
const cut = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const f1 = (n) => n.toLocaleString("it-IT", { maximumFractionDigits: 1 });
const per100 = (a, b) => (b > 0 ? (a / b) * 100 : 0);
const ago = (n) => rome(new Date(Date.now() - n * 864e5)).date;
const q = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data ?? []; };
let cost = 0;
const think = async (system, prompt, maxTokens = 500) => {
  if (!AI) return "";
  try { const r = await claude({ system, prompt, maxTokens, model: MODEL }); cost += r.eur; return r.text.trim(); }
  catch (e) { console.log("modello:", e.message); return ""; }
};

const probe = await db.from("agent_reports").select("id").eq("day", now.date).eq("agent", "regista").limit(1);
if (probe.error) { console.log("::warning::Tabelle degli agenti mancanti: incolla supabase/agenti-2026-12-13.sql nel SQL Editor di Supabase."); process.exit(0); }
if (probe.data.length && !FORCE) { console.log("Giro di oggi già fatto."); process.exit(0); }

const [clients, tx, rec, tasks, events, sets, radar, leads, agents, usage, subs, profiles] = await Promise.all([
  q(db.from("clients").select("name,business,stage,monthly_value,next_step,updated_at")),
  q(db.from("transactions").select("kind,amount,activity").gte("date", now.month + "-01")),
  q(db.from("recurring").select("kind,amount,activity").eq("active", true)),
  q(db.from("tasks").select("title,status,kind,due").neq("status", "consegnato").not("due", "is", null).lte("due", ago(-7)).order("due").limit(12)),
  q(db.from("events").select("title,starts_at,place,kind").gte("starts_at", new Date().toISOString()).lte("starts_at", new Date(Date.now() + 3 * 864e5).toISOString()).order("starts_at").limit(12)),
  q(db.from("settings").select("key,value").in("key", ["rotta", "video_stats", "piano_data", "piano_done"])),
  q(db.from("radar_reports").select("date,headline").order("date", { ascending: false }).limit(1)),
  q(db.from("agent_leads").select("name,contact,message,agent_id").eq("handled", false).order("created_at", { ascending: false }).limit(20)),
  q(db.from("agents").select("id,name,active,daily_limit")),
  q(db.from("agent_usage").select("agent_id,n").eq("day", ago(1)).eq("bucket", "tot")),
  q(db.from("push_subscriptions").select("endpoint").limit(5)),
  q(db.from("profiles").select("role")),
]);
// Le richieste dalla pagina pubblica: se la tabella non c'è ancora, si va avanti senza.
const reqs = (await db.from("requests").select("name,business,contact,wants_call").eq("status", "nuova").order("created_at", { ascending: false }).limit(20)).data ?? [];
const S = Object.fromEntries(sets.map((r) => [r.key, r.value]));
const reports = [];

// ───── Custode: controlla che tutto giri (solo codice) ─────
{
  const warn = [];
  const last = radar[0]?.date;
  if (!last) warn.push("RADAR non ha ancora fatto nessun report.");
  else if (days(last + "T12:00:00Z") >= 2) warn.push(`RADAR è fermo dal ${last}: controlla le chiavi su GitHub.`);
  if (!subs.length) warn.push("Nessun telefono ha le notifiche attive: REGIA → Altro → Impostazioni.");
  const waiting = profiles.filter((p) => p.role === "in_attesa").length;
  if (waiting) warn.push(`${waiting} account in attesa di accesso: se non li conosci, eliminali da Supabase.`);
  try {
    const r = await fetch(env("SUPABASE_URL") + "/auth/v1/settings", { headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY") }, signal: AbortSignal.timeout(15000) });
    if (r.ok && (await r.json()).disable_signup === false) warn.push("Le nuove registrazioni sono aperte: spegnile in Supabase → Authentication.");
  } catch { /* controllo saltato */ }
  const on = agents.filter((a) => a.active);
  const used = (a) => usage.find((u) => u.agent_id === a.id)?.n ?? 0;
  for (const a of on) if (used(a) >= a.daily_limit * 0.8) warn.push(`L'agente «${cut(a.name, 60)}» ieri ha quasi finito i messaggi (${used(a)} su ${a.daily_limit}): alza il tetto.`);
  if (!AI) warn.push("Manca la chiave di Claude su GitHub: la squadra lavora solo con i conti, senza messaggi pronti.");
  const facts = ["Database raggiungibile.", on.length ? `Agenti dei clienti accesi: ${on.map((a) => `${cut(a.name, 40)} (${used(a)} messaggi ieri)`).join(", ")}.` : "Nessun agente dei clienti acceso.", last ? `Ultimo report di RADAR: ${last}.` : ""].filter(Boolean);
  reports.push({ agent: "custode", level: warn.length ? "attenzione" : "ok", title: warn.length ? (warn.length === 1 ? "Una cosa da guardare" : `${warn.length} cose da guardare`) : "Tutto a posto", body: [...warn.map((w) => "• " + w), ...facts].join("\n") });
}

// ───── Contabile: i conti e la distanza dal traguardo (solo codice) ─────
const P = { ...ROTTA_DEFAULT, ...(S.rotta ?? {}) };
const canoni = clients.filter((c) => c.stage === "attivo").reduce((x, c) => x + Number(c.monthly_value || 0), 0);
const fissi = rec.filter((r) => r.kind === "spesa" && r.activity !== "Pizzeria").reduce((x, r) => x + Number(r.amount || 0), 0);
const ro = rotta(canoni, fissi, P);
{
  const sum = (f) => tx.filter(f).reduce((x, t) => x + Number(t.amount || 0), 0);
  const inc = sum((t) => t.kind === "entrata"), out = sum((t) => t.kind === "spesa"), studio = sum((t) => t.kind === "entrata" && t.activity !== "Pizzeria");
  reports.push({
    agent: "contabile", level: inc - out < 0 ? "attenzione" : "ok",
    title: ro.gap > 0 ? `Mancano ${eur(ro.gap)} di canoni al traguardo` : "Il traguardo è coperto dai canoni",
    body: [
      `Questo mese: entrate ${eur(inc)}, spese ${eur(out)}, netto ${eur(inc - out)}.`,
      `Canoni firmati: ${eur(canoni)} al mese. Per avere ${eur(P.target)} da vivere${P.office ? ", ufficio compreso," : ""} ne servono ${eur(ro.goal.need)}${ro.gap > 0 ? `: mancano ${eur(ro.gap)}, circa ${ro.clientsMissing} clienti da ${eur(P.ticket)}` : ""}.`,
      `Semaforo per lasciare la pizzeria: ${ro.light}.`,
      studio > 0 ? `Sull'incassato dell'attività di questo mese (${eur(studio)}) metti via circa ${eur(taxes(studio, P, false))} di imposta.` : "",
      "Tasse e contributi sono stime da forfettario: i numeri veri li conferma il commercialista.",
    ].filter(Boolean).join("\n"),
  });
}

// ───── Analista: cosa dicono i numeri dei video ─────
const METRO = { shares: 1.5, likes: 3.3 };
const vids = (Array.isArray(S.video_stats) ? S.video_stats : []).filter((v) => Number(v.views) > 0).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 6);
{
  if (!vids.length) reports.push({ agent: "analista", level: "ok", title: "Nessun numero segnato", body: "Dopo 3 e dopo 7 giorni da ogni video segna visualizzazioni, like e condivisioni in REGIA → Altro → Numeri dei video. Da lì dico cosa ripetere." });
  else {
    const line = (v) => `«${cut(v.title, 70)}» (${v.date}): ${int(Number(v.views))} visualizzazioni, ${f1(per100(v.shares, v.views))} condivisioni e ${f1(per100(v.likes, v.views))} like ogni 100`;
    const v0 = vids[0], sh = per100(v0.shares, v0.views);
    const comment = vids.length >= 2 ? await think(
      "Sei l'analista dei video di un creator. Rispondi in italiano con tre frasi brevi: cosa ripetere, cosa cambiare, cosa provare nel prossimo video. Usa solo i dati che ricevi. Nessuna promessa di numeri. Il metro è 1,5 condivisioni e 3,3 like ogni 100 visualizzazioni.",
      vids.map((v) => line(v) + (v.hook ? ` · gancio: «${cut(v.hook, 160)}»` : "") + (v.note ? ` · nota: ${cut(v.note, 200)}` : "")).join("\n"), 350) : "";
    reports.push({ agent: "analista", level: "ok", title: `Ultimo video: ${f1(sh)} condivisioni ogni 100 (${sh >= METRO.shares ? "sopra" : "sotto"} il metro di ${f1(METRO.shares)})`, body: [...vids.map(line), comment].filter(Boolean).join("\n") });
  }
}

// ───── Venditore: chi risentire e cosa scrivere ─────
const stuck = clients.filter((c) => ["contattato", "preventivo"].includes(c.stage) && days(c.updated_at) >= 4).sort((a, b) => days(b.updated_at) - days(a.updated_at)).slice(0, 5);
{
  const agentName = (id) => cut(agents.find((a) => a.id === id)?.name ?? "agente", 40);
  const parts = [];
  // I messaggi lasciati dal pubblico si mostrano così come sono e non passano mai dal modello.
  if (leads.length) parts.push(`Nuovi contatti dagli agenti (${leads.length}):`, ...leads.slice(0, 8).map((l) => `• ${cut(l.name, 60)} — ${cut(l.contact, 80)} (${agentName(l.agent_id)}): ${cut(l.message, 240)}`));
  if (reqs.length) parts.push(`Richieste nuove dalla pagina (${reqs.length}):`, ...reqs.slice(0, 8).map((r) => `• ${cut(r.name, 60)}${r.business ? " (" + cut(r.business, 60) + ")" : ""} — ${cut(r.contact, 80)}${r.wants_call ? ", vuole una chiamata" : ""}`));
  if (stuck.length) parts.push("Da risentire:", ...stuck.map((c) => `• ${cut(c.name, 60)}${c.business ? " (" + cut(c.business, 60) + ")" : ""}: fermo da ${days(c.updated_at)} giorni${c.next_step ? ". Prossimo passo: " + cut(c.next_step, 140) : ""}`));
  if (stuck.length) {
    const drafts = await think(
      GUARD + " Scrivi messaggi brevi che Gabriel, creator di video per attività in Valtellina, manderà di persona su WhatsApp o Instagram a potenziali clienti fermi. Regole: dai del tu; al massimo tre frasi; apri con un motivo nuovo e concreto per riscrivere (un'idea per la loro attività), mai «volevo solo sapere se»; una sola domanda alla fine, facile da rispondere; nessuna pressione, nessuno sconto, nessuna promessa di risultati. Un messaggio per riga, nel formato «Nome: messaggio». Niente altro.",
      stuck.slice(0, 4).map((c) => `${cut(c.name, 60)} — attività: ${cut(c.business, 80) || "non indicata"}; fase: ${c.stage}; fermo da ${days(c.updated_at)} giorni; prossimo passo segnato: ${cut(c.next_step, 140) || "nessuno"}`).join("\n"), 600);
    if (drafts) parts.push("Messaggi pronti (rileggili prima di mandarli):", drafts);
  }
  if (!parts.length) parts.push("Nessuno da risentire oggi e nessun contatto nuovo. Buon momento per scrivere a tre attività nuove.");
  reports.push({ agent: "venditore", level: leads.length || reqs.length ? "attenzione" : "ok", title: reqs.length ? (reqs.length === 1 ? "1 richiesta nuova dalla pagina" : `${reqs.length} richieste nuove dalla pagina`) : leads.length ? (leads.length === 1 ? "1 contatto nuovo da un agente" : `${leads.length} contatti nuovi dagli agenti`) : stuck.length ? `${stuck.length} da risentire oggi` : "Nessuno da risentire", body: parts.join("\n") });
}

// ───── Regista: la cosa di oggi ─────
{
  const done = new Set(Array.isArray(S.piano_done) ? S.piano_done : []);
  const week = (S.piano_data?.weeks ?? []).find((w) => w.from <= now.date && now.date <= w.to);
  const todo = (week?.tasks ?? []).filter(([id]) => !done.has(id)).map(([, t]) => cut(t, 160));
  const data = {
    oggi: `${now.weekday} ${now.date}`,
    settimana_del_piano: week ? { titolo: cut(week.title, 100), da_fare: todo.slice(0, 6) } : null,
    lavori_in_scadenza: tasks.map((t) => `${cut(t.title, 90)} (${t.kind}, entro ${t.due}, ${t.status})`),
    agenda_3_giorni: events.map((e) => `${new Date(e.starts_at).toLocaleString("it-IT", { timeZone: "Europe/Rome", weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} · ${cut(e.title, 80)}${e.place ? " · " + cut(e.place, 40) : ""}`),
    conti: reports.find((r) => r.agent === "contabile").title,
    video: reports.find((r) => r.agent === "analista").title,
    da_risentire: stuck.map((c) => cut(c.name, 60)),
    contatti_nuovi_dagli_agenti: leads.length,
    richieste_nuove_dalla_pagina: reqs.length,
    avvisi_del_custode: reports.find((r) => r.agent === "custode").level === "attenzione" ? reports.find((r) => r.agent === "custode").title : null,
  };
  let text = await think(
    `Sei il regista della giornata di Gabriel: 22 anni, pizzaiolo a tempo pieno, crea video e agenti AI per attività della Valtellina e vuole arrivare a vivere solo di questo. Ha poche ore al giorno: scegli tu. ${GUARD}\nRispondi in italiano, al massimo 90 parole, con esattamente queste righe:\nLA COSA DI OGGI: una sola azione concreta, fattibile oggi, quella che avvicina di più a un cliente nuovo o a un video migliore del precedente.\nPOI: al massimo due azioni brevi, in ordine.\nOCCHIO A: una riga solo se c'è un rischio o una scadenza; altrimenti ometti la riga.\nUsa solo i dati che ricevi. Nessuna promessa di numeri.`,
    `<dati>\n${JSON.stringify(data, null, 1)}\n</dati>\n<titolo_di_radar_dal_web>${cut(radar[0]?.headline, 200)}</titolo_di_radar_dal_web>`, 350);
  if (!/LA COSA DI OGGI/i.test(text)) {
    const first = reqs.length ? (reqs.length === 1 ? "Rispondi alla richiesta arrivata dalla pagina (REGIA → Richieste)." : `Rispondi alle ${reqs.length} richieste arrivate dalla pagina (REGIA → Richieste).`) : leads.length ? (leads.length === 1 ? "Rispondi al contatto arrivato da un agente (REGIA → Agenti dei clienti)." : `Rispondi ai ${leads.length} contatti arrivati dagli agenti (REGIA → Agenti dei clienti).`) : todo[0] ?? (tasks[0] ? `Porta avanti «${cut(tasks[0].title, 90)}» (entro ${tasks[0].due}).` : stuck[0] ? `Riscrivi a ${cut(stuck[0].name, 60)}.` : "Scrivi a tre attività nuove della valle.");
    text = `LA COSA DI OGGI: ${first}` + (stuck.length ? `\nPOI: risenti ${stuck.slice(0, 2).map((c) => cut(c.name, 40)).join(" e ")}.` : "");
  }
  const title = cut(text.match(/LA COSA DI OGGI:\s*(.+)/i)?.[1] ?? text, 180);
  reports.push({ agent: "regista", level: "ok", title, body: text.slice(0, 1500) });
}

// ───── Salva, pulisci, avvisa ─────
await q(db.from("agent_reports").delete().eq("day", now.date).select("id"));
await q(db.from("agent_reports").insert(reports.map((r) => ({ ...r, day: now.date, title: cut(r.title, 190), body: String(r.body).slice(0, 5900) })).reverse()).select("id"));
await db.from("agent_reports").delete().lt("day", ago(45));
await db.from("agent_usage").delete().lt("day", ago(14));
const brief = reports.find((r) => r.agent === "regista");
const sent = await push(db, { title: "Il regista · la cosa di oggi", body: brief.title, url: "./#/squadra", tag: "squadra" }, { app: "regia" });
console.log(`Giro fatto: ${reports.length} rapporti, ${sent} notifiche, costo stimato ${cost.toFixed(3)} €.`);
