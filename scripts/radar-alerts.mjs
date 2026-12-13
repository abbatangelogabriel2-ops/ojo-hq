// RADAR: controllo allarmi ogni 3 ore (dalle 8 alle 22). Avvisa solo se qualcosa esplode davvero.
import { claude, extractJson, googleTrends, push, reddit, rome, sb, GUARD, safeLinks } from "./lib.mjs";

const db = sb();
const now = rome();
if (now.hour < 8 || now.hour > 22) { console.log("Fuori orario."); process.exit(0); }

const raw = {};
try { raw.trendsIT = await googleTrends("IT"); } catch (e) { console.log(e.message); }
try { raw.reddit = await reddit(["aivideo", "SocialMediaMarketing", "Instagram", "Tiktokhelp", "italy"]); } catch (e) { console.log(e.message); }

const { data: recent } = await db.from("alerts").select("title").gte("created_at", new Date(Date.now() - 48 * 3600e3).toISOString());
const { data: today } = await db.from("trends").select("title").eq("date", now.date);

const { text, eur, citations } = await claude({
  system: GUARD + "Sei RADAR, l'analista di trend di Gabriel (creator AI e social media manager in Valtellina; nicchie: video AI e creator, attività locali, meme e magliette, marketing). Rispondi in italiano, frasi corte. Sei severo: un allarme solo se qualcosa sta esplodendo ORA e Gabriel ci guadagna a muoversi oggi (nuovo strumento AI video uscito, formato virale nascente, notizia locale in Valtellina, cambio di algoritmo).",
  prompt: `Ora: ${now.date} ${now.hour}:00. Dati: ${JSON.stringify(raw).slice(0, 20000)}
Allarmi già mandati (non ripeterli): ${JSON.stringify((recent ?? []).map((a) => a.title))}
Già nel report di oggi: ${JSON.stringify((today ?? []).map((t) => t.title))}
Puoi fare qualche ricerca web per verificare. Rispondi solo con <json>{"alerts":[{"niche":"ai_creator|attivita_locali|meme_magliette|marketing","title":"...","body":"cosa sta succedendo e cosa fare oggi, 2-3 righe"}]}</json>. Lista vuota se non c'è niente di forte (è la risposta normale).`,
  searches: 3, maxTokens: 2000,
});
const out = extractJson(text);
for (const a of (out.alerts ?? []).slice(0, 2)) {
  await db.from("alerts").insert({ niche: a.niche, title: a.title, body: a.body, links: safeLinks(citations, 3) });
  await push(db, { title: "🔥 " + a.title, body: a.body, url: "./#/allarmi", tag: "radar-alert" }, { app: "radar" });
}
const { data: cr } = await db.from("credits").select("id,balance").eq("tool", "Claude API (RADAR)").maybeSingle();
if (cr) await db.from("credits").update({ balance: Math.max(0, Number(cr.balance) - eur).toFixed(2) }).eq("id", cr.id);
console.log(`Allarmi: ${(out.alerts ?? []).length}. Costo circa ${eur.toFixed(3)} €`);
