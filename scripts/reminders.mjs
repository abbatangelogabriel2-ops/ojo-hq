// REGIA: promemoria. Gira ogni ora.
// - appuntamenti: avviso circa 1 ora prima (a Gabriel e a chi ha REGIA, quindi anche tua madre)
// - alle 8: consegne di oggi e domani, fatture in scadenza, crediti bassi, voci fisse del giorno
// - lunedì alle 8: riepilogo della settimana
import { push, rome, sb } from "./lib.mjs";

const db = sb();
const now = rome();
const eur = (n) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
const time = (iso) => new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });

// 1) appuntamenti in arrivo
const from = new Date(), to = new Date(Date.now() + 100 * 60e3);
const { data: evs } = await db.from("events").select("id,title,starts_at,place").eq("reminded", false).gte("starts_at", from.toISOString()).lte("starts_at", to.toISOString());
for (const e of evs ?? []) {
  await push(db, { title: `Alle ${time(e.starts_at)}: ${e.title}`, body: e.place ?? "Appuntamento", url: "./#/agenda", tag: "ev-" + e.id }, { who: "all", app: "regia" });
  await db.from("events").update({ reminded: true }).eq("id", e.id);
}

// 2) voci fisse del mese (stesso controllo dell'app, senza doppioni)
const { data: rec } = await db.from("recurring").select("*").eq("active", true);
const day = Number(now.date.slice(8, 10));
for (const r of rec ?? []) {
  if (day < r.day_of_month || (r.last_run && r.last_run.slice(0, 7) === now.month)) continue;
  const date = `${now.month}-${String(r.day_of_month).padStart(2, "0")}`;
  await db.from("transactions").upsert({ kind: r.kind, amount: r.amount, activity: r.activity, note: r.note, client_id: r.client_id, date, source: "fissa", external_id: `rec-${r.id}-${now.month}` }, { onConflict: "external_id", ignoreDuplicates: true });
  await db.from("recurring").update({ last_run: date }).eq("id", r.id);
}

if (now.hour === 8) {
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const { data: due } = await db.from("tasks").select("title,due").neq("status", "consegnato").lte("due", tomorrow);
  if (due?.length) {
    const late = due.filter((t) => t.due < now.date).length;
    await push(db, { title: `Da consegnare: ${due.length}`, body: due.slice(0, 3).map((t) => t.title).join(" · ") + (late ? ` (${late} in ritardo)` : ""), url: "./#/lavori", tag: "due" }, { app: "regia" });
  }
  const in3 = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  const { data: inv } = await db.from("invoices").select("description,amount,due").neq("status", "pagata").not("due", "is", null).lte("due", in3);
  if (inv?.length) await push(db, { title: `Pagamenti in scadenza: ${inv.length}`, body: inv.map((i) => `${i.description} ${eur(i.amount)}`).join(" · "), url: "./#/altro/fatture", tag: "inv" }, { app: "regia" });
  const { data: cr } = await db.from("credits").select("tool,balance,low_at");
  const low = (cr ?? []).filter((c) => c.low_at != null && Number(c.balance) <= Number(c.low_at));
  if (low.length) await push(db, { title: "Crediti AI bassi", body: low.map((c) => `${c.tool}: ${c.balance}`).join(" · "), url: "./#/altro/crediti", tag: "credits" }, { app: "regia" });

  // potenziali clienti fermi da 4 giorni o più: una vendita si chiude con il secondo e il terzo messaggio
  const { data: cold } = await db.from("clients").select("name,updated_at").in("stage", ["contattato", "preventivo"]).lte("updated_at", new Date(Date.now() - 4 * 864e5).toISOString());
  if (cold?.length) await push(db, { title: `Da ricontattare: ${cold.length}`, body: cold.slice(0, 4).map((c) => c.name).join(" · "), url: "./#/", tag: "cold" }, { app: "regia" });

  if (now.weekday === "Mon") {
    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    const { data: tx } = await db.from("transactions").select("kind,amount").gte("date", weekAgo).lt("date", now.date);
    const inc = (tx ?? []).filter((t) => t.kind === "entrata").reduce((s, t) => s + Number(t.amount), 0);
    const out = (tx ?? []).filter((t) => t.kind === "spesa").reduce((s, t) => s + Number(t.amount), 0);
    const { count } = await db.from("events").select("id", { count: "exact", head: true }).gte("starts_at", new Date().toISOString()).lte("starts_at", new Date(Date.now() + 7 * 864e5).toISOString());
    const { count: delivered } = await db.from("tasks").select("id", { count: "exact", head: true }).eq("status", "consegnato");
    await push(db, { title: "La tua settimana", body: `Scorsa: +${eur(inc)} / −${eur(out)}. Questa: ${count ?? 0} appuntamenti. Lavori consegnati in tutto: ${delivered ?? 0}.`, url: "./#/", tag: "week" }, { app: "regia" });
  }
}
// Richieste dalla pagina pubblica non ancora segnalate (quando l'avviso immediato non è partito).
// Il nome lo ha scritto chi ha compilato la pagina: si mostra come testo, tagliato.
const { data: nuove, error: errR } = await db.from("requests").select("id,name").eq("notified", false).eq("status", "nuova").limit(10);
if (!errR && nuove?.length) {
  const sent = await push(db, { title: nuove.length === 1 ? "Nuova richiesta dalla pagina" : `${nuove.length} richieste nuove dalla pagina`, body: nuove.map((x) => String(x.name).slice(0, 40)).join(", ").slice(0, 120), url: "./#/richieste", tag: "richiesta" }, { app: "regia" });
  if (sent) await db.from("requests").update({ notified: true }).in("id", nuove.map((x) => x.id));
}
console.log(`Promemoria: ${evs?.length ?? 0} appuntamenti avvisati, ${nuove?.length ?? 0} richieste nuove.`);
