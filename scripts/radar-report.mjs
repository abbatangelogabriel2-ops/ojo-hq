// RADAR: report del giorno. Parte da solo verso le 12:20 (ora di Roma), pronto entro le 13.
import { apify, claude, extractJson, googleTrends, instagramOwn, push, reddit, rome, sb, youtubeShorts, GUARD, safeLinks } from "./lib.mjs";

const force = process.argv.includes("--force") || process.env.FORCE === "true";
const db = sb();
const now = rome();

const { data: done } = await db.from("radar_reports").select("date").eq("date", now.date).maybeSingle();
if (done && !force) { console.log("Report di oggi già fatto."); process.exit(0); }
if (!force && now.hour < 12) { console.log("Troppo presto, riprovo al prossimo giro."); process.exit(0); }
if (done && force) {
  // rifacendo il report di oggi, tolgo trend e idee vecchie di oggi (tengo quelle già mandate in REGIA)
  await db.from("ideas").delete().eq("date", now.date).eq("sent_to_regia", false);
  await db.from("trends").delete().eq("date", now.date).is("vote", null);
}

// ───── contesto ─────
const { data: settingsRow } = await db.from("settings").select("value").eq("key", "radar").maybeSingle();
const cfg = settingsRow?.value ?? {};
const { data: clients } = await db.from("clients").select("id,name,business,instagram,notes,next_step").in("stage", ["attivo", "chiuso"]);
const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
const [{ data: tVotes }, { data: iVotes }, { data: lVotes }, { data: watch }, { data: recentTrends }] = await Promise.all([
  db.from("trends").select("title,niche,vote").gte("date", since).not("vote", "is", null),
  db.from("ideas").select("title,for_whom,format,vote,sent_to_regia").gte("date", since).or("vote.not.is.null,sent_to_regia.eq.true"),
  db.from("lessons").select("title,vote,method_status").gte("date", since),
  db.from("watch_accounts").select("platform,handle,niche"),
  db.from("trends").select("title").gte("date", new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)),
]);

// ───── raccolta dati ─────
const sources = [];
const raw = {};
const tryGet = async (name, fn) => { try { const v = await fn(); if (v && (!Array.isArray(v) || v.length)) { raw[name] = v; sources.push(name); } } catch (e) { console.log(name, e.message); } };

await Promise.all([
  tryGet("Google Trends Italia", () => googleTrends("IT")),
  tryGet("Google Trends USA", () => googleTrends("US")),
  tryGet("Reddit", () => reddit(cfg.subreddits ?? ["aivideo", "SocialMediaMarketing", "marketing", "smallbusiness", "memes", "PrintOnDemand", "italy"])),
  tryGet("YouTube Shorts", () => youtubeShorts([["AI video", "US"], ["video AI", "IT"], ["marketing locale", "IT"], ["meme italiani", "IT"], ["small business marketing", "US"]])),
  tryGet("TikTok", async () => {
    const items = await apify("clockworks~free-tiktok-scraper", { hashtags: ["aivideo", "aifilm", "smallbusiness", "valtellina", "memeitaliani"], resultsPerPage: 8, shouldDownloadVideos: false });
    return items?.map((v) => ({ text: v.text?.slice(0, 200), plays: v.playCount, likes: v.diggCount, author: v.authorMeta?.name, url: v.webVideoUrl, hashtags: v.hashtags?.map((h) => h.name).slice(0, 6) }));
  }),
  tryGet("Instagram", async () => {
    const items = await apify("apify~instagram-hashtag-scraper", { hashtags: ["aivideo", "aiart", "valtellina", "marketingdigitale", "smallbusinessitalia"], resultsLimit: 8 });
    return items?.map((p) => ({ caption: p.caption?.slice(0, 200), likes: p.likesCount, comments: p.commentsCount, views: p.videoViewCount, owner: p.ownerUsername, url: p.url, type: p.type }));
  }),
  tryGet("Il tuo Instagram", async () => {
    const ig = await instagramOwn();
    if (ig?.me?.followers_count != null) await db.from("social_stats").upsert({ account: ig.me.username ?? "gab.riel.it", date: now.date, followers: ig.me.followers_count });
    return ig;
  }),
]);

const { data: stats } = await db.from("social_stats").select("*").gte("date", since).order("date");

// ───── il cervello ─────
const system = `Sei RADAR, l'analista di trend personale di Gabriel: 22 anni, Tirano (Valtellina), crea video e immagini con l'AI (Higgsfield, cinema realistico), fa strategia social per attività locali e vende agenti AI. Il suo profilo è @gab.riel.it (pubblico in Valtellina, serie con il personaggio "Capo", la valigia e la creatura Loco; film dei paesi della Valtellina). Lato: magliette con frasi-meme su TikTok Shop.
Le sue 4 nicchie: ai_creator (video AI e creator), attivita_locali (attività locali), meme_magliette (meme e magliette), marketing (marketing e strategie).
Regole: scrivi in italiano semplice e diretto, frasi corte. Niente fuffa: ogni trend deve essere verificabile (dai link). Distingui ciò che sale davvero da ciò che è solo rumore. Le idee devono essere fattibili da una persona sola con l'AI e un telefono, pensate per la Valtellina quando ha senso. Ogni idea ha un gancio forte per il primo secondo. Non ripetere i trend già dati negli ultimi 7 giorni salvo grandi novità. Priorità di Gabriel fino a fine febbraio 2027: trovare clienti a canone mensile e vendere agenti AI ad attività della Valtellina (hotel, B&B, ristoranti, artigiani, produttori); magliette e altri progetti sono in pausa, quindi per quella nicchia bastano 1-2 righe. Almeno una delle idee per @gab.riel.it deve servire a far scrivere un titolare di attività. I video fatti con l'AI che sembrano veri vanno pubblicati con la scritta che sono creati con l'AI. Impara dai voti: dai più spazio a ciò che ha votato 👍 e meno a ciò che ha votato 👎.`;

const prompt = `Oggi è ${now.date}. Fai il report del giorno.

DATI RACCOLTI (grezzi, possono essere sporchi):
${JSON.stringify(raw).slice(0, 60000)}

CLIENTI ATTIVI (per ognuno almeno 1 idea pronta):
${JSON.stringify(clients ?? [])}

VOTI E SCELTE DEGLI ULTIMI 30 GIORNI:
trend: ${JSON.stringify(tVotes ?? [])}
idee: ${JSON.stringify(iVotes ?? [])}
lezioni: ${JSON.stringify(lVotes ?? [])}

NUMERI DEL SUO PROFILO: ${JSON.stringify(stats ?? [])}
TREND GIÀ DATI QUESTA SETTIMANA: ${JSON.stringify((recentTrends ?? []).map((t) => t.title))}
ACCOUNT GIÀ SEGUITI: ${JSON.stringify(watch ?? [])}

Usa la ricerca web per verificare e completare (Italia e estero, Instagram, TikTok, YouTube Shorts, Reddit, novità degli strumenti AI video). Poi rispondi SOLO con questo JSON dentro <json></json>:
{
 "headline": "una frase: la cosa più importante di oggi",
 "summary": "5-8 righe: cosa sta succedendo e cosa deve fare Gabriel oggi",
 "trends": [ {"niche":"ai_creator|attivita_locali|meme_magliette|marketing","title":"...","why":"perché sale, con numeri se ci sono","how_to_use":"come lo usa Gabriel o un suo cliente","heat":0-100,"region":"IT|US|GLOBAL","links":[{"title":"...","url":"https://..."}]} ],  // 8-12 in totale, almeno 2 per nicchia
 "ideas": [ {"client_name":"nome esatto del cliente oppure null se è per @gab.riel.it o per le magliette","for_whom":"nome dell'attività o del profilo","title":"...","hook":"la frase/immagine del primo secondo","format":"Reel 20s | Carosello 6 slide | Storia | Maglietta","script":"scaletta in 4-6 righe","trend_index":0} ],  // 1-2 per ogni cliente attivo, 2 per @gab.riel.it, 1-3 frasi per magliette
 "lesson": {"title":"...","body":"una lezione concreta di strategia, psicologia o tecnica video, 6-10 righe","method_update":"una regola nuova da aggiungere a uno dei suoi metodi (scrivi a quale) oppure null"},
 "watch_accounts": [ {"platform":"instagram|tiktok|youtube","handle":"@...","niche":"...","why":"..."} ],  // 0-3 account nuovi da studiare, non già seguiti
 "alert": null oppure {"title":"...","body":"..."}  // solo se qualcosa sta esplodendo e va sfruttato oggi
}`;

const { text, eur, citations } = await claude({ system: GUARD + system, prompt, searches: 8, maxTokens: 12000 });
const out = extractJson(text);

// ───── salvataggio ─────
const trendIds = [];
for (const t of out.trends ?? []) {
  const { data, error } = await db.from("trends").insert({
    date: now.date, niche: ["ai_creator", "attivita_locali", "meme_magliette", "marketing"].includes(t.niche) ? t.niche : "marketing",
    title: t.title, why: t.why, how_to_use: t.how_to_use, heat: Math.max(0, Math.min(100, Math.round(Number(t.heat) || 50))), region: t.region ?? "IT", links: safeLinks(t.links),
  }).select("id").single();
  if (error) console.log("trend", error.message);
  trendIds.push(data?.id ?? null);
}
for (const i of out.ideas ?? []) {
  const c = (clients ?? []).find((x) => i.client_name && x.name.toLowerCase() === String(i.client_name).toLowerCase());
  const { error } = await db.from("ideas").insert({
    date: now.date, client_id: c?.id ?? null, for_whom: i.for_whom ?? c?.name ?? "@gab.riel.it", title: i.title, hook: i.hook, format: i.format, script: i.script,
    trend_id: Number.isInteger(i.trend_index) ? trendIds[i.trend_index] ?? null : null,
  });
  if (error) console.log("idea", error.message);
}
if (out.lesson?.title) await db.from("lessons").insert({ date: now.date, title: out.lesson.title, body: out.lesson.body, method_update: out.lesson.method_update || null });
for (const a of out.watch_accounts ?? []) {
  await db.from("watch_accounts").upsert({ platform: a.platform, handle: a.handle, niche: a.niche, why: a.why }, { onConflict: "platform,handle", ignoreDuplicates: true });
}
if (out.alert?.title) await db.from("alerts").insert({ title: out.alert.title, body: out.alert.body, links: safeLinks(citations, 3) });

await db.from("radar_reports").upsert({ date: now.date, headline: out.headline, summary: out.summary, sources: [...sources, "Ricerca web Claude"], raw: { counts: Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v.length : 1])) }, cost_eur: eur });

// scala il costo dai crediti di Claude
const { data: cr } = await db.from("credits").select("id,balance").eq("tool", "Claude API (RADAR)").maybeSingle();
if (cr) await db.from("credits").update({ balance: Math.max(0, Number(cr.balance) - eur).toFixed(2), updated_at: new Date().toISOString() }).eq("id", cr.id);

await push(db, { title: "RADAR · report pronto", body: out.headline, url: "./#/", tag: "radar-report" }, { app: "radar" });
if (out.alert?.title) await push(db, { title: "🔥 " + out.alert.title, body: out.alert.body, url: "./#/allarmi", tag: "radar-alert" }, { app: "radar" });

console.log(`Fatto: ${out.trends?.length ?? 0} trend, ${out.ideas?.length ?? 0} idee. Fonti: ${sources.join(", ")}. Costo circa ${eur.toFixed(3)} €`);
