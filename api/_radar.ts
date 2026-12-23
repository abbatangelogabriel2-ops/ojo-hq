// RADAR dal sito: il report del giorno e gli allarmi girano qui, con le chiavi che stanno già su Vercel
// e la chiave di Claude incollata in REGIA. Chi lo fa partire (Vercel, GitHub, l'app) usa solo l'indirizzo, senza chiavi.
// Il report si fa in tre passi: ricerca, report, idee. Ognuno si salva appena finito: se uno cade, riparte solo quello.
// Il nome inizia con "_": Vercel non lo espone come indirizzo e non lo conta tra le funzioni.
import { randomUUID } from "node:crypto";
import { jsonrepair } from "jsonrepair";
import { anthropicKey, type Db, messaggio } from "./_ai.js";
import { sendPush } from "./_push.js";
import { cut, type Fonte, giornoFonte, googleTrends, linkPerApp, pagineGiuste, raccogli, reddit, rome, safeLinks } from "./_radar_fonti.js";
import { affariPrivati, type Contesto, FINISCI, GUARD, ISTRUZIONI, richiestaIdee, richiestaReport, richiestaRicerca, SALVA_IDEE, SALVA_REPORT } from "./_radar_testi.js";

const MODEL = () => process.env.RADAR_MODEL || "claude-sonnet-5-5";
const NICCHIE = ["ai_creator", "attivita_locali", "meme_magliette", "marketing"];
const SITO = "https://ojo-hq.vercel.app";

// Listino dell'API di Claude, in dollari per un milione di token letti e scritti (dicembre 2026); le ricerche costano 10 dollari ogni mille.
const LISTINO: [RegExp, number, number][] = [[/fable/, 8, 40], [/opus/, 4, 20], [/sonnet/, 2, 10]];
function costo(u: any) {
  const [, dentro, fuori] = LISTINO.find(([m]) => m.test(MODEL())) ?? [null, 2, 10];
  return (((u?.input_tokens ?? 0) * dentro + (u?.output_tokens ?? 0) * fuori) / 1e6 + (u?.server_tool_use?.web_search_requests ?? 0) / 100) * 0.92;
}

// ───── quando qualcosa va storto ─────
/** Un guasto spiegato con parole che Gabriel può leggere. «passeggero»: si riprova da soli. «serve_te»: senza di lui non riparte. «gratis»: non è costato niente. */
export class Guasto extends Error {
  tipo: "passeggero" | "contenuto" | "serve_te";
  gratis: boolean;
  constructor(message: string, tipo: Guasto["tipo"] = "contenuto", gratis = false) { super(message); this.tipo = tipo; this.gratis = gratis; }
}
async function perche(res: Response): Promise<Guasto> {
  const m = String(((await res.json().catch(() => null)) as any)?.error?.message ?? "");
  if (/credit balance|billing|purchase credits|spend limit|usage limit/i.test(m)) return new Guasto("il credito dell'API di Claude è finito o ha toccato il tetto di spesa. Si ricarica dalla console di Anthropic", "serve_te", true);
  if (res.status === 401 || res.status === 403) return new Guasto("la chiave di Claude non funziona più. Si rimette in REGIA, Altro, Stato", "serve_te", true);
  if (res.status === 429 || res.status >= 500) return new Guasto("Claude in quel momento era troppo occupato", "passeggero", true);
  return new Guasto(`Claude ha rifiutato la domanda (${res.status}${m ? ": " + cut(m, 120) : ""})`, "contenuto", true);
}

// ───── Claude, con la ricerca web ─────
interface Risposta { text: string; stop: string; input: any; citate: Fonte[]; trovate: Fonte[] }
async function claude(o: {
  system: string; prompt: string; maxTokens: number; searches: number; deadline: number; paga: (eur: number) => Promise<unknown>;
  finisci?: string; segnaPagine?: boolean; tool?: { name: string; description: string; input_schema: any };
}): Promise<Risposta> {
  const key = await anthropicKey();
  if (!key) throw new Guasto("manca la chiave di Claude. Si mette in REGIA, Altro, Stato", "serve_te", true);
  const messages: any[] = [{ role: "user", content: o.prompt }];
  const tools = o.searches ? [{
    type: "web_search_20250305", name: "web_search", max_uses: o.searches,
    user_location: { type: "approximate", country: "IT", region: "Lombardia", city: "Tirano", timezone: "Europe/Rome" },
  }] : o.tool ? [o.tool] : undefined;
  const r: Risposta = { text: "", stop: "", input: null, citate: [], trovate: [] };
  let riprese = 0;
  for (let turno = 0; turno < 7; turno++) {
    const resta = o.deadline - Date.now();
    if (resta < 15000) throw new Guasto("ci ha messo troppo tempo", "passeggero");
    let j: any;
    try {
      const res = await messaggio(key, { model: MODEL(), max_tokens: o.maxTokens, system: o.system, messages, tools }, AbortSignal.timeout(resta - 5000));
      if (!res.ok) throw await perche(res);
      j = await res.json();
    } catch (e: any) {
      if (e instanceof Guasto) throw e;
      throw /timeout|abort/i.test(`${e?.name} ${e?.message}`) ? new Guasto("ci ha messo troppo tempo", "passeggero") : new Guasto("il collegamento con Claude è caduto", "passeggero", true);
    }
    await o.paga(costo(j.usage));
    const pezzi: any[] = j.content ?? [];
    for (const b of pezzi) {
      if (b.type === "tool_use" && o.tool && b.name === o.tool.name) r.input = b.input;
      // Le pagine che la ricerca ha aperto davvero, con la loro data: prima venivano buttate via e i trend restavano senza link.
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) for (const p of b.content) if (p?.url) r.trovate.push({ title: p.title, url: p.url, data: giornoFonte(p.page_age) });
      if (b.type !== "text") continue;
      r.text += b.text;
      // Ogni citazione resta attaccata alla frase che dimostra: chi scrive il report vede da quale pagina viene ogni fatto, e non deve indovinarla dal titolo.
      const citate = (b.citations ?? []).filter((c: any) => c?.url);
      for (const c of citate) r.citate.push({ title: c.title, url: c.url, dice: c.cited_text });
      if (o.segnaPagine) r.text += [...new Set(citate.map((c: any) => `⟦${c.url}⟧`))].join("");
    }
    r.stop = String(j.stop_reason ?? "");
    if (r.stop === "pause_turn") { messages.push({ role: "assistant", content: pezzi }); continue; }
    // Ha finito lo spazio a metà della risposta: tiene quello che ha e gli si chiede solo di chiudere.
    if (r.stop === "max_tokens" && o.finisci && riprese < 2) {
      const interi = [...pezzi];
      while (interi.length && (interi.at(-1).type === "server_tool_use" || (interi.at(-1).type === "text" && !String(interi.at(-1).text).trim()))) interi.pop();
      if (interi.length) { messages.push({ role: "assistant", content: interi }, { role: "user", content: o.finisci }); riprese++; r.text += " "; continue; }
    }
    break;
  }
  return r;
}

function leggiJson(text: string): any {
  const m = text.match(/<json>([\s\S]*?)(?:<\/json>|$)/) ?? text.match(/```json([\s\S]*?)```/) ?? text.match(/(\{[\s\S]*\})/);
  if (!m) return null;
  const t = m[1].trim();
  try { return JSON.parse(t); } catch { try { return JSON.parse(jsonrepair(t)); } catch { return null; } } // virgole, virgolette o testo tagliato: si ripara
}

// ───── archivio ─────
async function scalaCrediti(db: Db, eur: number) {
  const { data: cr } = await db.from("credits").select("id,balance").eq("tool", "Claude API (RADAR)").maybeSingle();
  if (cr) await db.from("credits").update({ balance: Math.max(0, Number(cr.balance) - eur).toFixed(2), updated_at: new Date().toISOString() }).eq("id", cr.id);
}
const leggi = async (db: Db, key: string): Promise<any> => (await db.from("settings").select("value").eq("key", key).maybeSingle()).data?.value ?? null;
const segna = (db: Db, key: string, value: any) => db.from("settings").upsert({ key, value });

/** Lucchetto: un giro alla volta. Se arrivano più chiamate nello stesso istante passa solo la prima: il conto lo tiene il database.
 *  Se il database non sa contare (funzione assente) vale il solo orario: un guasto del lucchetto non deve lasciare Gabriel senza report. */
async function prendi(db: Db, key: string, minuti: number, passo = "") {
  const v: any = (await leggi(db, key)) ?? {};
  if (v.at && Date.now() - Date.parse(v.at) < minuti * 60e3) return null;
  const { data: primo, error } = await db.rpc("rate_hit", { p_key: `giro:${key}${passo && ":" + passo}:${Math.floor(Date.now() / 60e3)}`, p_max: 1 });
  if (!error && primo !== true) return null;
  const nuovo = { ...v, at: new Date().toISOString(), bloccato: Boolean(v.at) };
  await segna(db, key, nuovo);
  return nuovo;
}

// ════════════════ il report del giorno ════════════════
type Passo = "ricerca" | "report" | "idee";
const PASSI: Passo[] = ["ricerca", "report", "idee"];
const NOME: Record<Passo, string> = { ricerca: "la ricerca sul web", report: "la scrittura del report", idee: "la scelta delle idee" };
const TENTATIVI: Record<Passo, number> = { ricerca: 3, report: 4, idee: 4 }; // quelli che costano, per ogni report
const VUOTI = 12;                                                             // quelli che non costano niente (Claude occupato, rete caduta)
const SERVE: Record<Passo, number> = { ricerca: 200e3, report: 120e3, idee: 150e3 }; // tempo che deve restare per cominciare un passo
const PRIMA_ORA = 11; // il giro automatico non parte prima
const ENTRO = 13;     // da quest'ora, se il report manca, RADAR lo dice
const MIN_TREND = 4, MIN_IDEE = 3;

/** Il lavoro di oggi, pezzo per pezzo. Sta nelle impostazioni («radar_lavoro») e cambia ogni giorno. */
interface Lavoro {
  data: string; id: string;
  /** Nato da «Rifallo adesso» quando il report intero c'era già: quello di prima resta buono finché il nuovo non è pronto. */
  rifatto: boolean;
  /** Fatto partire da Gabriel con un tocco: se non riesce glielo si dice subito, a qualunque ora. */
  aMano: boolean;
  prove: Partial<Record<Passo, number>>; vuoti: number; diFila: number;
  eur: number; stop: string[]; guasto: string | null; serveTe: boolean; avvisato: number;
  ricerca?: { testo: string; fonti: Fonte[]; usate: string[]; conteggi: Record<string, number>; intera: boolean };
  report?: { summary: string; trends: { id: string; niche: string; title: string; why: string; how_to_use: string }[]; scartati: number; persi: string[] };
  idee?: { salvate: number; persi: string[]; private?: number };
}
const prossimo = (l: Lavoro): Passo | null => (!l.ricerca ? "ricerca" : !l.report ? "report" : !l.idee ? "idee" : null);
const finiti = (l: Lavoro, p: Passo) => (l.prove[p] ?? 0) >= TENTATIVI[p] || l.vuoti >= VUOTI;
const nuovoLavoro = (data: string, id: string, rifatto: boolean, aMano: boolean): Lavoro => ({ data, id, rifatto, aMano, prove: {}, vuoti: 0, diFila: 0, eur: 0, stop: [], guasto: null, serveTe: false, avvisato: 0 });

async function leggiLavoro(db: Db, giorno: string): Promise<Lavoro | null> {
  const l: Lavoro | null = await leggi(db, "radar_lavoro");
  return l?.data === giorno ? l : null;
}
async function salvaLavoro(db: Db, l: Lavoro) {
  const { error } = await segna(db, "radar_lavoro", l);
  if (error) throw new Guasto("l'archivio non risponde", "passeggero", true);
}
const giaUscito = async (db: Db, giorno: string) => Boolean((await db.from("radar_reports").select("date").eq("date", giorno).maybeSingle()).data);

async function contesto(db: Db, giorno: string): Promise<Contesto> {
  const fa = (g: number) => new Date(Date.now() - g * 864e5).toISOString().slice(0, 10);
  const mese = fa(30);
  const [cfg, numeri, cl, tv, iv, lv, wa, rt, fo] = await Promise.all([
    leggi(db, "radar"), leggi(db, "profilo_numeri"),
    db.from("clients").select("id,name,business,stage,notes").in("stage", ["attivo", "chiuso"]),
    db.from("trends").select("title,niche,vote").gte("date", mese).not("vote", "is", null),
    db.from("ideas").select("title,for_whom,format,vote,sent_to_regia").gte("date", mese).or("vote.not.is.null,sent_to_regia.eq.true"),
    db.from("lessons").select("title,vote,method_status").gte("date", mese),
    db.from("watch_accounts").select("platform,handle,niche"),
    db.from("trends").select("title,heat,date").gte("date", fa(7)).lt("date", giorno),
    db.from("social_stats").select("*").gte("date", mese).order("date"),
  ]);
  return { cfg: cfg ?? {}, numeri, clienti: cl.data ?? [], votiTrend: tv.data ?? [], votiIdee: iv.data ?? [], votiLezioni: lv.data ?? [], seguiti: wa.data ?? [], recenti: (rt.data ?? []) as any, follower: fo.data ?? [] };
}

interface Giro { db: Db; l: Lavoro; deadline: number; paga: (eur: number) => Promise<unknown> }
const FARE: Record<Passo, (g: Giro) => Promise<void>> = { ricerca: passoRicerca, report: passoReport, idee: passoIdee };

/** All'ultimo tentativo ci si accontenta: un report corto è meglio di un giorno senza report. */
const minimo = (l: Lavoro, p: Passo, n: number) => ((l.prove[p] ?? 0) >= TENTATIVI[p] ? 1 : n);

async function passoRicerca({ db, l, deadline, paga }: Giro) {
  const c = await contesto(db, l.data);
  const r = await raccogli(c.cfg);
  if (r.mio?.followers != null) await db.from("social_stats").upsert({ account: r.mio.username ?? "gab.riel.it", date: l.data, followers: r.mio.followers });
  const quante = (l.prove.ricerca ?? 1) > 1 ? 6 : 9;
  const a = await claude({ system: ISTRUZIONI, prompt: richiestaRicerca(l.data, c, r.dati, rome().ora, quante), searches: quante, maxTokens: 16000, finisci: FINISCI, segnaPagine: true, deadline, paga });
  l.stop.push("ricerca " + a.stop);
  const testo = a.text.trim(), intera = a.stop !== "max_tokens";
  if (testo.replace(/⟦[^⟧]*⟧/g, "").length < 800) throw new Guasto("è tornata quasi vuota");
  // Tagliata anche dopo due riprese: si rifà. All'ultimo tentativo meglio appunti a metà che un giorno senza idee, ma lo si dice.
  if (!intera && (l.prove.ricerca ?? 0) < TENTATIVI.ricerca) throw new Guasto("si è fermata a metà");
  // In cima le pagine che Claude cita negli appunti (con la data trovata dalla ricerca), poi la valle, poi il resto.
  // L'elenco è lungo apposta: a 90 restavano fuori le pagine delle ultime ricerche.
  const data = new Map(a.trovate.map((f) => [f.url, f.data ?? null]));
  const dice = new Map<string, string[]>();
  for (const f of a.citate) { const g = dice.get(f.url) ?? []; if (f.dice && g.length < 2 && !g.includes(f.dice)) g.push(f.dice); dice.set(f.url, g); }
  const fonti = safeLinks([...a.citate.map((f) => ({ ...f, data: data.get(f.url) ?? null, dice: dice.get(f.url)!.join(" … ") })), ...r.fonti.slice(0, 30), ...a.trovate, ...r.fonti.slice(30)], 200);
  if (!fonti.length) throw new Guasto("non ha trovato nessuna pagina da cui partire");
  const numero = new Map(fonti.map((f, i) => [f.url, i + 1]));
  const appunti = testo.replace(/⟦([^⟧]*)⟧/g, (_, url) => (numero.has(url) ? ` [p. ${numero.get(url)}]` : ""));
  l.ricerca = { testo: appunti.slice(0, 20000), fonti, usate: [...r.usate, "Ricerca web Claude"], conteggi: r.conteggi, intera };
}

/** Le righe di oggi che si possono sostituire: né votate né già mandate in REGIA. */
async function sostituibili(db: Db, tab: "trends" | "ideas", giorno: string): Promise<string[]> {
  let q = db.from(tab).select("id").eq("date", giorno).is("vote", null);
  if (tab === "ideas") q = q.eq("sent_to_regia", false);
  return ((await q).data ?? []).map((x: any) => x.id);
}
/** Prima si salvano le righe nuove, poi si tolgono le vecchie: se il salvataggio va male, quelle di prima restano al loro posto. */
async function sostituisci(db: Db, tab: "trends" | "ideas", giorno: string, righe: any[], minimo: number, nome: string) {
  const vecchie = await sostituibili(db, tab, giorno);
  const nuove: (string | null)[] = [], persi: string[] = [];
  for (const r of righe) {
    const { data, error } = await db.from(tab).insert(r).select("id").single();
    if (error) persi.push(cut(error.message, 120));
    nuove.push((data as any)?.id ?? null);
  }
  const salvate = nuove.filter(Boolean) as string[];
  if (salvate.length < minimo) {
    if (salvate.length) await db.from(tab).delete().in("id", salvate);
    throw new Guasto(`l'archivio non ha salvato ${nome}${persi[0] ? ": " + persi[0] : ""}`, "passeggero");
  }
  if (vecchie.length) await db.from(tab).delete().in("id", vecchie);
  return { nuove, persi };
}

async function passoReport({ db, l, deadline, paga }: Giro) {
  const c = await contesto(db, l.data), { testo, fonti, usate, conteggi } = l.ricerca!;
  const a = await claude({ system: ISTRUZIONI, prompt: richiestaReport(l.data, c, testo, fonti, rome().ora), searches: 0, maxTokens: 12000, tool: SALVA_REPORT, deadline, paga });
  l.stop.push("report " + a.stop);
  if (a.stop === "max_tokens") throw new Guasto("si è fermata a metà");
  const out: any = a.input ?? leggiJson(a.text);
  if (!out || !Array.isArray(out.trends) || !out.headline) throw new Guasto("è tornata in una forma sbagliata");
  // I link li mette il programma, dai numeri delle pagine: così non possono essere inventati. Senza una pagina da aprire, o se la pagina parla d'altro, il trend non entra.
  const tutti = out.trends.filter((t: any) => t?.title).slice(0, 14).map((t: any) => {
    const scelte: Fonte[] = (Array.isArray(t.fonti) ? t.fonti : []).map((n: any) => fonti[Number(n) - 1]).filter(Boolean);
    return { ...t, links: linkPerApp(pagineGiuste(t, scelte, fonti, l.data), 3) };
  });
  const buoni = tutti.filter((t: any) => t.links.length);
  if (buoni.length < minimo(l, "report", MIN_TREND)) throw new Guasto(`solo ${buoni.length} trend su ${tutti.length} hanno una pagina che li dimostra`);
  // Se il modello ha usato una scala da 1 a 10, la riporto a 100.
  const x10 = buoni.every((t: any) => Number(t.heat) <= 10) ? 10 : 1;
  const righe = buoni.map((t: any) => ({
    date: l.data, niche: NICCHIE.includes(t.niche) ? t.niche : "marketing", title: cut(t.title, 200), why: cut(t.why, 1500), how_to_use: cut(t.how_to_use, 1500),
    heat: Math.max(0, Math.min(100, Math.round((Number(t.heat) || 50 / x10) * x10))), region: ["IT", "US", "GLOBAL"].includes(t.region) ? t.region : "IT", links: t.links,
  }));
  const { nuove, persi } = await sostituisci(db, "trends", l.data, righe, Math.min(MIN_TREND, righe.length), "i trend");
  const { error } = await db.from("radar_reports").upsert({
    date: l.data, headline: cut(out.headline, 300), summary: cut(out.summary, 3000), sources: usate, raw: { counts: conteggi, pagine: fonti.length }, cost_eur: Number(l.eur.toFixed(3)),
  });
  if (error) throw new Guasto("l'archivio non ha salvato il report: " + cut(error.message, 120), "passeggero");
  await unaLezione(db, l.data, out.lesson);
  for (const w of (Array.isArray(out.watch_accounts) ? out.watch_accounts : []).slice(0, 3)) {
    if (!w?.handle) continue;
    await db.from("watch_accounts").upsert({ platform: cut(w.platform, 20), handle: cut(w.handle, 80), niche: cut(w.niche, 60), why: cut(w.why, 500) }, { onConflict: "platform,handle", ignoreDuplicates: true });
  }
  if (out.alert?.title) {
    const { data: gia } = await db.from("alerts").select("id").eq("title", cut(out.alert.title, 200)).limit(1);
    if (!gia?.length) {
      await db.from("alerts").insert({ title: cut(out.alert.title, 200), body: cut(out.alert.body, 1000), links: linkPerApp((Array.isArray(out.alert.fonti) ? out.alert.fonti : []).map((n: any) => fonti[Number(n) - 1]).filter(Boolean), 3) });
      await sendPush(db, { title: "🔥 " + cut(out.alert.title, 60), body: cut(out.alert.body, 160), url: "./#/allarmi", tag: "radar-alert" }, { app: "radar", roles: ["admin"] });
    }
  }
  l.report = {
    summary: cut(out.summary, 3000), scartati: tutti.length - buoni.length, persi,
    trends: righe.map((t: any, i: number) => ({ id: nuove[i]!, niche: t.niche, title: t.title, why: t.why, how_to_use: t.how_to_use })).filter((t: any) => t.id),
  };
}

/** Una lezione al giorno: rifacendo il report si aggiorna quella di oggi. Se Gabriel l'ha già votata, accettata o scartata non si tocca. */
async function unaLezione(db: Db, giorno: string, lezione: any) {
  if (!lezione?.title) return;
  const riga = { title: cut(lezione.title, 200), body: cut(lezione.body, 3000), method_update: lezione.method_update ? cut(lezione.method_update, 1500) : null };
  const { data } = await db.from("lessons").select("id,vote,method_status").eq("date", giorno);
  if ((data ?? []).some((x: any) => x.vote != null || (x.method_status ?? "proposto") !== "proposto")) return;
  if (data?.length) await db.from("lessons").update(riga).eq("id", (data[0] as any).id);
  else await db.from("lessons").insert({ date: giorno, ...riga });
}

async function passoIdee({ db, l, deadline, paga }: Giro) {
  const c = await contesto(db, l.data), { trends, summary } = l.report!;
  const a = await claude({ system: ISTRUZIONI, prompt: richiestaIdee(l.data, c, trends, summary, rome().ora), searches: 0, maxTokens: 14000, tool: SALVA_IDEE, deadline, paga });
  l.stop.push("idee " + a.stop);
  const out: any = a.input ?? leggiJson(a.text);
  const complete = (Array.isArray(out?.ideas) ? out.ideas : []).filter((i: any) => i?.title && i?.script).slice(0, 20);
  // Un'idea per un cliente la può vedere il cliente: se parla dei conti tra lui e Gabriel non esce, anche se le istruzioni non sono bastate.
  const idee = complete.filter((i: any) => !affariPrivati(i));
  if (idee.length < minimo(l, "idee", MIN_IDEE)) throw new Guasto(a.stop === "max_tokens" ? "si è fermata a metà" : "non ha dato idee complete");
  const { nuove, persi } = await sostituisci(db, "ideas", l.data, idee.map((i: any) => {
    // L'AI a volte scrive la persona, a volte l'attività: nell'app il cliente deve avere un nome solo, quello di REGIA.
    const chi = [i.client_name, i.for_whom].map((n) => String(n ?? "").trim().toLowerCase()).filter((n) => n.length > 2);
    const cl = c.clienti.find((x: any) => chi.some((n) => `${x.name} ${x.business ?? ""}`.toLowerCase().includes(n)));
    return {
      date: l.data, client_id: cl?.id ?? null, for_whom: cut(cl?.name ?? i.for_whom ?? "@gab.riel.it", 120), title: cut(i.title, 200), hook: cut(i.hook, 500), format: cut(i.format, 80),
      script: cut((i.trend_name ? "Trend: " + i.trend_name + "\n" : "") + String(i.script ?? ""), 3500), trend_id: Number.isInteger(i.trend_index) ? trends[i.trend_index]?.id ?? null : null,
    };
  }), Math.min(MIN_IDEE, idee.length), "le idee");
  const candidati = (Array.isArray(out.candidati) ? out.candidati : []).slice(0, 20).map((x: any) => ({ idea: cut(x?.idea, 300), traccia: cut(x?.traccia, 20), verdetto: cut(x?.verdetto, 20), motivo: cut(x?.motivo, 200) }));
  await db.from("radar_reports").update({ cost_eur: Number(l.eur.toFixed(3)), raw: { counts: l.ricerca!.conteggi, pagine: l.ricerca!.fonti.length, candidati } }).eq("date", l.data);
  l.idee = { salvate: nuove.filter(Boolean).length, persi, private: complete.length - idee.length };
}

const maiuscola = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Un giorno senza idea non resta mai muto. Al massimo due avvisi: «non è ancora uscita, riprovo» e «serve che tocchi tu». */
async function avvisa(db: Db, l: Lavoro, livello: 1 | 2) {
  if (l.avvisato >= livello) return;
  l.avvisato = livello;
  const coda = l.serveTe ? "" : livello === 2 ? " Apri RADAR e tocca «Riprova»." : " Riprovo da solo più tardi.";
  await sendPush(db, {
    title: l.rifatto ? "RADAR: il rifacimento non è riuscito" : l.report ? "RADAR: il report c'è, mancano le idee" : "RADAR: oggi il report non è ancora uscito",
    body: cut(`${maiuscola(l.guasto ?? "si è fermato a metà")}.${coda}${l.rifatto ? " Quello di prima è ancora lì." : ""}`, 220), url: "./#/", tag: "radar-errore",
  }, { app: "radar", roles: ["admin"] }).catch(() => 0);
}

/** Il giro successivo parte in una funzione nuova, con tutto il suo tempo davanti. Se la chiamata non riesce ci pensa il prossimo orologio. */
const passaAvanti = () => fetch(`${SITO}/api/promemoria?tipo=radar&continua=1`, { signal: AbortSignal.timeout(20000) }).catch(() => null);

/** «force»: lo chiede Gabriel con un tocco. «continua»: è la funzione di prima che passa il lavoro. «pausa»: quanto aspetta prima di riprovare. */
export async function report(db: Db, o: { force?: boolean; continua?: boolean; deadline: number; pausa?: number }) {
  const now = rome();
  if (!(await anthropicKey())) return { fatto: false, motivo: "manca la chiave di Claude" };
  let l = await leggiLavoro(db, now.date);
  const uscito = l ? l.rifatto || !prossimo(l) : await giaUscito(db, now.date);
  if (!o.force) {
    if (l ? !prossimo(l) : uscito) return { fatto: false, motivo: "già fatto oggi" };
    if (!l && now.hour < PRIMA_ORA) return { fatto: false, motivo: "troppo presto" };
    if (l && finiti(l, prossimo(l)!)) {
      if (l.avvisato < 2) { await avvisa(db, l, 2); await salvaLavoro(db, l); }
      return { fatto: false, motivo: "tentativi finiti" };
    }
  }
  // Un solo giro alla volta. Ogni passo ha la sua chiave: chi prosegue il lavoro nello stesso minuto non trova chiuso.
  const lock = await prendi(db, "radar_giro", 6, l && !(o.force && !prossimo(l)) ? prossimo(l) ?? "" : "ricerca");
  if (!lock) return { fatto: false, motivo: "già in corso" };
  // Tra la lettura e il lucchetto un altro giro può aver finito: si rilegge, per non rifare (e ripagare) un passo già fatto.
  if (l) l = (await leggiLavoro(db, now.date)) ?? l;
  if (!o.force && l && !prossimo(l)) { await segna(db, "radar_giro", { ...lock, at: null }); return { fatto: false, motivo: "già fatto oggi" }; }
  if (!l || (o.force && !prossimo(l))) l = nuovoLavoro(now.date, o.force ? `${now.date}-${randomUUID().slice(0, 8)}` : now.date, uscito, Boolean(o.force));
  else if (o.force) Object.assign(l, { aMano: true, prove: {}, vuoti: 0, diFila: 0, serveTe: false, avvisato: 0 }); // «Riprova»: completa quello che manca, con tentativi nuovi
  else if (lock.bloccato && !l.guasto) l.guasto = `${NOME[prossimo(l)!]} si è bloccata a metà`;

  if (!o.continua) l.diFila = 0; // un orologio nuovo ha diritto di nuovo al suo secondo tentativo
  const lav = l;
  const paga = async (eur: number) => { lav.eur += eur; await scalaCrediti(db, eur); };
  const rilascia = (altro: object) => segna(db, "radar_giro", { at: null, ultimo: new Date().toISOString(), costo: Number(lav.eur.toFixed(3)), stop: lav.stop.join(" / "), ...altro });
  for (;;) {
    const p = prossimo(lav);
    if (!p) break;
    if (o.deadline - Date.now() < SERVE[p]) {
      await rilascia({ esito: "in corso" });
      await passaAvanti();
      return { fatto: false, continua: true, passo: PASSI.indexOf(p) + 1 };
    }
    try {
      // Il tentativo si segna prima di cominciare: anche se la funzione viene spenta a metà, il conto resta giusto.
      lav.prove[p] = (lav.prove[p] ?? 0) + 1;
      await salvaLavoro(db, lav);
      await segna(db, "radar_giro", { ...lock, at: new Date().toISOString(), passo: p });
      await FARE[p]({ db, l: lav, deadline: o.deadline - 12e3, paga });
      Object.assign(lav, { guasto: null, diFila: 0 });
      await salvaLavoro(db, lav);
    } catch (e: any) {
      const g = e instanceof Guasto ? e : new Guasto(cut(e?.message, 140) || "errore sconosciuto");
      if (g.gratis) { lav.prove[p]!--; lav.vuoti++; }
      lav.guasto = `${NOME[p]} non è riuscita: ${g.message}`;
      lav.serveTe = g.tipo === "serve_te";
      lav.diFila++;
      const basta = lav.serveTe || finiti(lav, p); // una chiave sbagliata o il credito finito non si aggiustano riprovando subito
      // Il primo inciampo si riprova subito. Dal secondo di fila si aspetta il prossimo orologio: di solito intanto si è sbloccato.
      if (!basta && lav.diFila < 2) {
        await salvaLavoro(db, lav).catch(() => 0);
        await new Promise((r) => setTimeout(r, o.pausa ?? 15e3));
        continue;
      }
      if (basta || rome().hour >= ENTRO || lav.aMano) await avvisa(db, lav, basta ? 2 : 1);
      await salvaLavoro(db, lav).catch(() => 0);
      await rilascia({ esito: lav.report || lav.rifatto ? "a metà" : "errore", errore: lav.guasto });
      throw new Error(lav.guasto);
    }
  }

  const persi = [...lav.report!.persi, ...lav.idee!.persi];
  const note = [
    !lav.ricerca!.intera && "la ricerca si è fermata a metà",
    lav.report!.scartati > 0 && `${lav.report!.scartati} trend scartati perché nessuna pagina li dimostrava`,
    (lav.idee!.private ?? 0) > 0 && `${lav.idee!.private} idee per i clienti scartate perché parlavano dei tuoi conti con loro`,
    persi.length > 0 && `${persi.length} righe non salvate (${persi[0]})`,
  ].filter(Boolean).join("; ");
  const esito = { trend: lav.report!.trends.length, idee: lav.idee!.salvate, costo: Number(lav.eur.toFixed(3)) };
  await rilascia({ esito: "ok", ...esito, nota: note || null });
  // A lavoro finito gli appunti non servono più: resta solo il conto.
  lav.ricerca = { ...lav.ricerca!, testo: "", fonti: [] };
  await salvaLavoro(db, lav).catch(() => 0);
  const { data: r } = await db.from("radar_reports").select("headline").eq("date", lav.data).maybeSingle();
  await sendPush(db, { title: "RADAR · report pronto", body: cut(r?.headline, 160), url: "./#/", tag: "radar-report" }, { app: "radar", roles: ["admin"] }).catch(() => 0);
  return { fatto: true, ...esito };
}

// ════════════════ allarmi (ogni 3 ore di giorno) ════════════════
export async function allarmi(db: Db, o: { deadline: number }) {
  const now = rome();
  if (now.hour < 8 || now.hour > 22) return { fatto: false, motivo: "fuori orario" };
  if (!(await anthropicKey())) return { fatto: false, motivo: "manca la chiave di Claude" };
  // Al massimo un controllo ogni 2 ore e mezza, chiunque chiami l'indirizzo.
  if (!(await prendi(db, "radar_allarmi", 150))) return { fatto: false, motivo: "controllato da poco" };

  const raw: Record<string, unknown> = {};
  await Promise.all([
    googleTrends("IT").then((v) => { raw.trendsIT = v; }).catch(() => {}),
    reddit(["aivideo", "SocialMediaMarketing", "Instagram", "Tiktokhelp", "italy"]).then((v) => { raw.reddit = v; }).catch(() => {}),
  ]);
  const { data: recent } = await db.from("alerts").select("title").gte("created_at", new Date(Date.now() - 48 * 3600e3).toISOString());
  const { data: today } = await db.from("trends").select("title").eq("date", now.date);

  let eur = 0;
  const { text, citate, trovate } = await claude({
    system: GUARD + "Sei RADAR, l'analista di trend di Gabriel (creator AI e social media manager in Valtellina; nicchie: video AI e creator, attività locali, meme e magliette, marketing). Rispondi in italiano, frasi corte. Sei severo: un allarme solo se qualcosa sta esplodendo ORA e Gabriel ci guadagna a muoversi oggi (nuovo strumento AI video uscito, formato virale nascente, notizia locale in Valtellina, cambio di algoritmo).",
    prompt: `Ora: ${now.date} ${now.hour}:00. Dati: ${JSON.stringify(raw).slice(0, 20000)}
Allarmi già mandati (non ripeterli): ${JSON.stringify((recent ?? []).map((a: any) => a.title))}
Già nel report di oggi: ${JSON.stringify((today ?? []).map((t: any) => t.title))}
Puoi fare qualche ricerca web per verificare. Rispondi solo con <json>{"alerts":[{"niche":"ai_creator|attivita_locali|meme_magliette|marketing","title":"...","body":"cosa sta succedendo e cosa fare oggi, 2-3 righe"}]}</json>. Lista vuota se non c'è niente di forte (è la risposta normale).`,
    searches: 2, maxTokens: 1500, deadline: o.deadline, paga: async (x) => { eur += x; await scalaCrediti(db, x); },
  });
  const out = leggiJson(text);
  if (!out) throw new Error("nessun JSON nella risposta");
  const lista = (Array.isArray(out.alerts) ? out.alerts : []).slice(0, 2);
  for (const a of lista) {
    if (!a?.title) continue;
    await db.from("alerts").insert({ niche: NICCHIE.includes(a.niche) ? a.niche : null, title: cut(a.title, 200), body: cut(a.body, 1000), links: linkPerApp([...citate, ...trovate], 3) });
    await sendPush(db, { title: "🔥 " + cut(a.title, 60), body: cut(a.body, 160), url: "./#/allarmi", tag: "radar-alert" }, { app: "radar", roles: ["admin"] });
  }
  return { fatto: true, allarmi: lista.length, costo: Number(eur.toFixed(3)) };
}

/** Com'è messo il report di oggi. «oggi»: intero, a metà o manca. «riprova»: se va avanti da solo o ha bisogno di Gabriel. */
export async function statoGiro(db: Db) {
  const giorno = rome().date;
  const [v, l, uscito] = await Promise.all([leggi(db, "radar_giro").then((x) => x ?? {}), leggiLavoro(db, giorno), giaUscito(db, giorno)]);
  const p = l ? prossimo(l) : null;
  return {
    oggi: (l ? !p || l.rifatto : uscito) ? "intero" : l?.report ? "a metà" : "manca",
    // Tra un passo e l'altro il lavoro cambia funzione: per un paio di minuti si considera ancora in corso.
    inCorso: Boolean((v.at && Date.now() - Date.parse(v.at) < 6 * 60e3) || (v.esito === "in corso" && Date.now() - Date.parse(v.ultimo) < 2 * 60e3)), passo: p ? PASSI.indexOf(p) + 1 : null, riprova: !(l && p && finiti(l, p)),
    ultimo: v.ultimo ?? null, esito: v.esito ?? null, errore: (l ? p && l.guasto : v.esito === "errore" && v.errore) || null, nota: v.nota ?? null,
    trend: v.trend ?? null, idee: v.idee ?? null, stop: v.stop ?? null, chiave: Boolean(await anthropicKey()),
  };
}

/** I numeri veri dei post (da Metricool), caricati da Gabriel o da Claude: RADAR li legge a ogni report. */
export async function salvaNumeri(db: Db, raw: unknown) {
  const v: any = typeof raw === "string" ? JSON.parse(raw) : raw;
  const post = Array.isArray(v?.post) ? v.post : null;
  if (!post || post.length === 0 || post.length > 80) throw new Error("Servono da 1 a 80 post.");
  const num = (x: unknown) => (typeof x === "number" && isFinite(x) ? Math.round(x * 100) / 100 : null);
  const puliti = post.map((p: any) => ({
    tipo: p?.tipo === "reel" ? "reel" : "carosello", data: cut(p?.data, 10), titolo: cut(p?.titolo, 120),
    visual: num(p?.visual), persone: num(p?.persone), like: num(p?.like), commenti: num(p?.commenti), invii: num(p?.invii), salvati: num(p?.salvati),
    follower: num(p?.follower), sec_medi: num(p?.sec_medi), tenuta_pct: num(p?.tenuta_pct), salti_3s_pct: num(p?.salti_3s_pct), repost: num(p?.repost), invii_per_100: num(p?.invii_per_100),
  }));
  const { error } = await db.from("settings").upsert({ key: "profilo_numeri", value: { aggiornato: new Date().toISOString().slice(0, 10), fonte: "Metricool", post: puliti } });
  if (error) throw new Error("Non salvati: " + error.message);
  return { ok: true, post: puliti.length };
}
