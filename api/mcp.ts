// Collegamento a Claude (connettore MCP). Indirizzo: https://<tuo-sito>/api/mcp?key=<MCP_KEY>
import { createClient } from "@supabase/supabase-js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { timingSafeEqual } from "node:crypto";

const db = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

const romeDate = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(d);
const eur = (n: number) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(n);
const monthEnd = (m: string) => { const [y, mo] = m.split("-").map(Number); return `${m}-${String(new Date(y, mo, 0).getDate()).padStart(2, "0")}`; };
const S = (description: string) => ({ type: "string", description });
const N = (description: string) => ({ type: "number", description });

type Tool = { name: string; description: string; inputSchema: any; run: (a: any, c: ReturnType<typeof db>) => Promise<any> };

async function findClient(c: ReturnType<typeof db>, name?: string) {
  if (!name) return null;
  const { data } = await c.from("clients").select("id,name").ilike("name", `%${name}%`).limit(2);
  if (!data?.length) throw new Error(`Cliente "${name}" non trovato.`);
  return data[0];
}
async function findOne(c: ReturnType<typeof db>, table: string, col: string, text: string) {
  const { data } = await c.from(table).select("*").ilike(col, `%${text}%`).limit(1);
  if (!data?.length) throw new Error(`Niente trovato con "${text}".`);
  return data[0];
}

const TOOLS: Tool[] = [
  {
    name: "riepilogo_mese", description: "Soldi di un mese in REGIA: entrate, spese e netto, divisi per attività.",
    inputSchema: { type: "object", properties: { mese: S("Mese AAAA-MM, vuoto = questo mese") } },
    async run(a, c) {
      const m = a.mese || romeDate().slice(0, 7);
      const { data } = await c.from("transactions").select("*").gte("date", m + "-01").lte("date", monthEnd(m));
      const by: Record<string, { entrate: number; spese: number }> = {};
      let inc = 0, out = 0;
      for (const t of data ?? []) {
        by[t.activity] ??= { entrate: 0, spese: 0 };
        if (t.kind === "entrata") { inc += +t.amount; by[t.activity].entrate += +t.amount; } else { out += +t.amount; by[t.activity].spese += +t.amount; }
      }
      return { mese: m, entrate: eur(inc), spese: eur(out), netto: eur(inc - out), per_attivita: by, movimenti: (data ?? []).map((t) => `${t.date} ${t.kind} ${eur(+t.amount)} ${t.note ?? ""} (${t.activity})`) };
    },
  },
  {
    name: "aggiungi_movimento", description: "Segna un'entrata o una spesa in REGIA.",
    inputSchema: { type: "object", required: ["tipo", "importo"], properties: { tipo: { type: "string", enum: ["entrata", "spesa"] }, importo: N("Euro"), nota: S("Per cosa"), attivita: S("Studio, Pizzeria, TikTok Shop, Musica, Altro"), data: S("AAAA-MM-GG, vuoto = oggi"), cliente: S("Nome del cliente (facoltativo)") } },
    async run(a, c) {
      const cl = await findClient(c, a.cliente);
      const { error } = await c.from("transactions").insert({ kind: a.tipo, amount: a.importo, note: a.nota, activity: a.attivita || "Studio", date: a.data || romeDate(), client_id: cl?.id ?? null, source: "claude" });
      if (error) throw error;
      return `Segnata ${a.tipo} di ${eur(a.importo)}${cl ? " per " + cl.name : ""}.`;
    },
  },
  {
    name: "lista_clienti", description: "Clienti e potenziali clienti con fase, valore e prossimo passo.",
    inputSchema: { type: "object", properties: { fase: { type: "string", enum: ["contattato", "preventivo", "chiuso", "attivo", "perso"] } } },
    async run(a, c) {
      let q = c.from("clients").select("name,business,stage,monthly_value,next_step,phone,instagram,notes");
      if (a.fase) q = q.eq("stage", a.fase);
      const { data } = await q;
      return data;
    },
  },
  {
    name: "aggiungi_cliente", description: "Aggiunge un cliente o potenziale cliente.",
    inputSchema: { type: "object", required: ["nome"], properties: { nome: S("Nome"), attivita: S("Nome dell'attività"), fase: { type: "string", enum: ["contattato", "preventivo", "chiuso", "attivo", "perso"] }, valore_mese: N("Euro al mese"), telefono: S(""), instagram: S(""), prossimo_passo: S(""), note: S("") } },
    async run(a, c) {
      const { error } = await c.from("clients").insert({ name: a.nome, business: a.attivita, stage: a.fase || "contattato", monthly_value: a.valore_mese ?? null, phone: a.telefono, instagram: a.instagram, next_step: a.prossimo_passo, notes: a.note });
      if (error) throw error;
      return `Cliente ${a.nome} aggiunto.`;
    },
  },
  {
    name: "aggiorna_cliente", description: "Cambia fase, prossimo passo, valore o note di un cliente.",
    inputSchema: { type: "object", required: ["nome"], properties: { nome: S("Nome (anche parziale)"), fase: { type: "string", enum: ["contattato", "preventivo", "chiuso", "attivo", "perso"] }, prossimo_passo: S(""), valore_mese: N(""), aggiungi_nota: S("Testo da aggiungere alle note") } },
    async run(a, c) {
      const cl = await findOne(c, "clients", "name", a.nome);
      const patch: any = {};
      if (a.fase) patch.stage = a.fase;
      if (a.prossimo_passo !== undefined) patch.next_step = a.prossimo_passo;
      if (a.valore_mese !== undefined) patch.monthly_value = a.valore_mese;
      if (a.aggiungi_nota) patch.notes = [cl.notes, `${romeDate()}: ${a.aggiungi_nota}`].filter(Boolean).join("\n");
      const { error } = await c.from("clients").update(patch).eq("id", cl.id);
      if (error) throw error;
      return `${cl.name} aggiornato.`;
    },
  },
  {
    name: "agenda", description: "Appuntamenti dei prossimi giorni.",
    inputSchema: { type: "object", properties: { giorni: N("Quanti giorni avanti, default 7") } },
    async run(a, c) {
      const to = new Date(Date.now() + (a.giorni || 7) * 864e5).toISOString();
      const { data } = await c.from("events").select("title,starts_at,place,kind,client_id,clients(name)").gte("starts_at", new Date(Date.now() - 3600e3).toISOString()).lte("starts_at", to).order("starts_at");
      return (data ?? []).map((e: any) => `${new Date(e.starts_at).toLocaleString("it-IT", { timeZone: "Europe/Rome", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · ${e.title}${e.place ? " · " + e.place : ""}${e.clients?.name ? " · " + e.clients.name : ""}`);
    },
  },
  {
    name: "aggiungi_appuntamento", description: "Mette un appuntamento in agenda (lo vede anche la mamma).",
    inputSchema: { type: "object", required: ["titolo", "quando"], properties: { titolo: S(""), quando: S("Data e ora in ora italiana, formato AAAA-MM-GGTHH:MM"), luogo: S(""), cliente: S("Nome del cliente"), tipo: { type: "string", enum: ["appuntamento", "riprese", "consegna", "chiamata", "altro"] } } },
    async run(a, c) {
      const cl = await findClient(c, a.cliente);
      const local = String(a.quando).slice(0, 16);
      // converte l'ora italiana in UTC
      const guess = new Date(local + ":00Z");
      const off = new Date(guess.toLocaleString("en-US", { timeZone: "Europe/Rome" })).getTime() - new Date(guess.toLocaleString("en-US", { timeZone: "UTC" })).getTime();
      const starts = new Date(guess.getTime() - off).toISOString();
      const { error } = await c.from("events").insert({ title: a.titolo, starts_at: starts, place: a.luogo, client_id: cl?.id ?? null, kind: a.tipo || "appuntamento" });
      if (error) throw error;
      return `Appuntamento "${a.titolo}" messo in agenda per ${local.replace("T", " alle ")}.`;
    },
  },
  {
    name: "lavori", description: "Stato dei lavori e del piano editoriale.",
    inputSchema: { type: "object", properties: { stato: { type: "string", enum: ["idea", "da_fare", "in_corso", "consegnato"] } } },
    async run(a, c) {
      let q = c.from("tasks").select("title,status,kind,due,channel,source,clients(name)").order("due", { ascending: true });
      q = a.stato ? q.eq("status", a.stato) : q.neq("status", "consegnato");
      const { data } = await q;
      return data;
    },
  },
  {
    name: "aggiungi_lavoro", description: "Aggiunge un lavoro o un contenuto al piano editoriale.",
    inputSchema: { type: "object", required: ["titolo"], properties: { titolo: S(""), tipo: { type: "string", enum: ["lavoro", "reel", "carosello", "post", "storia"] }, stato: { type: "string", enum: ["idea", "da_fare", "in_corso", "consegnato"] }, consegna: S("AAAA-MM-GG"), cliente: S(""), canale: S(""), note: S("") } },
    async run(a, c) {
      const cl = await findClient(c, a.cliente);
      const { error } = await c.from("tasks").insert({ title: a.titolo, kind: a.tipo || "lavoro", status: a.stato || "da_fare", due: a.consegna || null, client_id: cl?.id ?? null, channel: a.canale, notes: a.note, source: "claude" });
      if (error) throw error;
      return `Lavoro "${a.titolo}" aggiunto.`;
    },
  },
  {
    name: "aggiorna_lavoro", description: "Cambia lo stato o la data di consegna di un lavoro.",
    inputSchema: { type: "object", required: ["titolo"], properties: { titolo: S("Titolo (anche parziale)"), stato: { type: "string", enum: ["idea", "da_fare", "in_corso", "consegnato"] }, consegna: S("AAAA-MM-GG") } },
    async run(a, c) {
      const t = await findOne(c, "tasks", "title", a.titolo);
      const patch: any = {};
      if (a.stato) patch.status = a.stato;
      if (a.consegna) patch.due = a.consegna;
      await c.from("tasks").update(patch).eq("id", t.id);
      return `"${t.title}" aggiornato.`;
    },
  },
  {
    name: "radar_oggi", description: "Il report di RADAR più recente: trend, idee per i clienti, lezione e allarmi.",
    inputSchema: { type: "object", properties: {} },
    async run(_a, c) {
      const { data: rep } = await c.from("radar_reports").select("date,headline,summary,sources").order("date", { ascending: false }).limit(1).maybeSingle();
      if (!rep) return "Nessun report ancora.";
      const [{ data: trends }, { data: ideas }, { data: lessons }, { data: alerts }] = await Promise.all([
        c.from("trends").select("niche,title,why,how_to_use,heat,links").eq("date", rep.date).order("heat", { ascending: false }),
        c.from("ideas").select("for_whom,title,hook,format,script").eq("date", rep.date),
        c.from("lessons").select("title,body,method_update").eq("date", rep.date),
        c.from("alerts").select("title,body,created_at").gte("created_at", new Date(Date.now() - 864e5).toISOString()),
      ]);
      return { ...rep, trends, ideas, lezione: lessons?.[0], allarmi: alerts };
    },
  },
  {
    name: "lezioni_accettate", description: "Proposte di RADAR per i metodi di Gabriel che lui ha accettato (da aggiungere ai metodi).",
    inputSchema: { type: "object", properties: {} },
    async run(_a, c) {
      const { data } = await c.from("lessons").select("date,title,method_update").eq("method_status", "accettato").order("date", { ascending: false }).limit(20);
      return data;
    },
  },
  {
    name: "aggiorna_crediti", description: "Aggiorna i crediti rimasti di uno strumento AI (Higgsfield, ElevenLabs…).",
    inputSchema: { type: "object", required: ["strumento", "crediti"], properties: { strumento: S(""), crediti: N("") } },
    async run(a, c) {
      const t = await findOne(c, "credits", "tool", a.strumento);
      await c.from("credits").update({ balance: a.crediti, updated_at: new Date().toISOString() }).eq("id", t.id);
      return `${t.tool}: ${a.crediti} crediti.`;
    },
  },
  {
    name: "rotta", description: "La Rotta di Gabriel: canoni firmati, costi fissi, quanto gli resta pulito al mese oggi e se lasciasse la pizzeria, quanto manca al traguardo e il semaforo per dare il preavviso. Sono stime da forfettario.",
    inputSchema: { type: "object", properties: {} },
    async run(_a, c) {
      const [{ data: cl }, { data: rec }, { data: st }] = await Promise.all([
        c.from("clients").select("name,monthly_value").eq("stage", "attivo"),
        c.from("recurring").select("amount,kind,activity,active").eq("active", true).eq("kind", "spesa"),
        c.from("settings").select("value").eq("key", "rotta").maybeSingle(),
      ]);
      const p = { target: 2000, coeff: 0.78, imposta: 0.05, inpsRate: 0.2448, inpsMin: 18808, rid35: false, office: 800, ticket: 600, saving: 300, cushion: 0, cushionMonths: 3, ...(st?.value ?? {}) };
      const R = (cl ?? []).reduce((x, y) => x + Number(y.monthly_value || 0), 0);
      const costs = (rec ?? []).filter((r) => r.activity !== "Pizzeria").reduce((x, y) => x + Number(y.amount), 0);
      const tax = (r: number, left: boolean) => { const inc = r * 12 * p.coeff; if (!left) return (p.imposta * inc) / 12; const inps = Math.max(inc, p.inpsMin) * p.inpsRate * (p.rid35 ? 0.65 : 1); return (inps + p.imposta * Math.max(0, inc - inps)) / 12; };
      const net = (r: number, k: number, left: boolean) => r - k - tax(r, left);
      const disp = (r: number, k: number, left: boolean) => net(r, k, left) - p.saving;
      const need = (k: number, left: boolean) => { let lo = 0, hi = 50000; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (disp(m, k, left) < p.target) lo = m; else hi = m; } return Math.ceil(hi / 10) * 10; };
      const nl = disp(R, costs + p.office, true), cushionNeed = Math.round((costs + p.office + p.target) * p.cushionMonths);
      return {
        traguardo_netto_mese: eur(p.target), canoni_firmati: eur(R), clienti_attivi: (cl ?? []).map((x) => `${x.name} ${eur(Number(x.monthly_value || 0))}`), costi_fissi: eur(costs),
        disponibile_oggi_con_pizzeria: eur(disp(R, costs, false)), disponibile_senza_pizzeria_con_ufficio: eur(nl),
        canoni_che_servono_senza_pizzeria: eur(need(costs, true)), canoni_che_servono_con_ufficio: eur(need(costs + p.office, true)),
        mancano: eur(Math.max(0, need(costs + p.office, true) - R)), soldi_da_parte: `${eur(p.cushion)} su ${eur(cushionNeed)}`,
        traguardo: `${eur(p.target)} per vivere, dopo ufficio ${eur(p.office)}, tasse e risparmio ${eur(p.saving)}`,
        semaforo: nl >= p.target && p.cushion >= cushionNeed ? "verde: può dare il preavviso" : nl >= p.target * 0.75 ? "giallo: quasi, tenere lo stipendio" : "rosso: non lasciare ancora",
      };
    },
  },
  {
    name: "da_ricontattare", description: "Potenziali clienti (contattato o preventivo) fermi da 4 giorni o più, da risentire.",
    inputSchema: { type: "object", properties: {} },
    async run(_a, c) {
      const { data } = await c.from("clients").select("name,business,stage,monthly_value,next_step,updated_at").in("stage", ["contattato", "preventivo"]).lte("updated_at", new Date(Date.now() - 4 * 864e5).toISOString()).order("updated_at");
      return (data ?? []).map((x) => ({ ...x, giorni_fermo: Math.floor((Date.now() - new Date(x.updated_at).getTime()) / 864e5) }));
    },
  },
  {
    name: "imposta_rotta", description: "Cambia i numeri della Rotta: traguardo netto, soldi da parte, costo ufficio, cliente medio, riduzione 35%.",
    inputSchema: { type: "object", properties: { traguardo: N("Da vivere al mese"), risparmio: N("Da mettere da parte al mese"), soldi_da_parte: N("Euro"), ufficio: N("Euro al mese"), cliente_medio: N("Euro al mese"), riduzione_35: { type: "boolean" } } },
    async run(a, c) {
      const { data: st } = await c.from("settings").select("value").eq("key", "rotta").maybeSingle();
      const v: any = { ...(st?.value ?? {}) };
      if (a.traguardo != null) v.target = a.traguardo;
      if (a.risparmio != null) v.saving = a.risparmio;
      if (a.soldi_da_parte != null) v.cushion = a.soldi_da_parte;
      if (a.ufficio != null) v.office = a.ufficio;
      if (a.cliente_medio != null) v.ticket = a.cliente_medio;
      if (a.riduzione_35 != null) v.rid35 = a.riduzione_35;
      const { error } = await c.from("settings").upsert({ key: "rotta", value: v });
      if (error) throw error;
      return "Rotta aggiornata.";
    },
  },
  {
    name: "obiettivi", description: "Obiettivi del mese e a che punto è Gabriel.",
    inputSchema: { type: "object", properties: { mese: S("AAAA-MM") } },
    async run(a, c) {
      const { data } = await c.from("goals").select("title,current,target,unit").eq("month", a.mese || romeDate().slice(0, 7));
      return data;
    },
  },
];

const ok = (id: any, result: any) => ({ jsonrpc: "2.0", id, result });
const fail = (id: any, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });

function authorized(req: VercelRequest) {
  const want = process.env.MCP_KEY || "";
  const got = String(req.query.key ?? (req.headers.authorization ?? "").replace(/^Bearer /, ""));
  if (!want || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

async function handle(msg: any) {
  const { id, method, params } = msg;
  if (method === "initialize")
    return ok(id, { protocolVersion: params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "regia-radar", version: "1.0.0" }, instructions: "REGIA è il centro di controllo di Gabriel (soldi, clienti, agenda, lavori, obiettivi, crediti AI). Per sapere a che punto è con il piano usa lo strumento rotta; per chi deve risentire usa da_ricontattare. RADAR è il suo algoritmo dei trend. Le date sono in ora italiana." });
  if (method === "ping") return ok(id, {});
  if (method === "tools/list") return ok(id, { tools: TOOLS.map(({ run, ...t }) => t) });
  if (method === "tools/call") {
    const t = TOOLS.find((x) => x.name === params?.name);
    if (!t) return fail(id, -32602, "Strumento sconosciuto");
    try {
      const r = await t.run(params.arguments ?? {}, db());
      return ok(id, { content: [{ type: "text", text: typeof r === "string" ? r : JSON.stringify(r, null, 1) }] });
    } catch (e: any) {
      return ok(id, { isError: true, content: [{ type: "text", text: e.message ?? String(e) }] });
    }
  }
  if (id === undefined) return null; // notifiche
  return fail(id, -32601, "Metodo non supportato");
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!authorized(req)) return res.status(401).json({ error: "chiave mancante o sbagliata" });
  if (req.method !== "POST") return res.status(405).setHeader("Allow", "POST").end();
  const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(handle))).filter(Boolean);
    return out.length ? res.status(200).json(out) : res.status(202).end();
  }
  const out = await handle(body);
  return out ? res.status(200).json(out) : res.status(202).end();
}
