// Prove di RADAR: npm run prove. Motore vero, archivio e Claude finti: nessuna chiamata in rete, nessuna spesa.
import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { chiama, fintoDb } from "./finto.mjs";

process.env.SUPABASE_URL = "http://finto.local";
process.env.SUPABASE_SERVICE_ROLE_KEY = "finta-per-le-prove";
const { report, allarmi, statoGiro } = await import("../api/_radar.ts");
const { giornoFonte, notizieValle, perEsteso, pulito, raccogli, safeLinks } = await import("../api/_radar_fonti.ts");
const { default: promemoria } = await import("../api/promemoria.ts");

const G = "11111111-1111-4111-8111-111111111111", OGGI = "2027-01-12", MEZZOGIORNO = "2027-01-12T11:30:00Z"; // a Roma le 12:30
const FEED = `<rss><channel><item><title>Bormio, la pista &#8220;Stelvio&#8221; &amp; la neve</title><link>https://giornale.it/bormio-stelvio</link><pubDate>Tue, 12 Jan 2027 07:00:00 +0000</pubDate><description><![CDATA[<p>Oggi si scia</p>]]></description></item><item><title>Vecchia</title><link>https://giornale.it/vecchia</link><pubDate>Tue, 01 Dec 2026 07:00:00 +0000</pubDate></item></channel></rss>`;
const APPUNTI = "TREND: nome, numeri, fase. ".repeat(60);
const uso = { input_tokens: 100000, output_tokens: 4000, server_tool_use: { web_search_requests: 5 } };
const pagine = (n = 12) => ({ type: "web_search_tool_result", content: Array.from({ length: n }, (_, i) => ({ type: "web_search_result", url: `https://pagina${i + 1}.it/articolo`, title: "Pagina " + (i + 1), page_age: i ? `${i} days ago` : "January 11, 2027" })) });
const ricerca = (x = {}) => ({ stop_reason: "end_turn", usage: uso, content: [pagine(), { type: "text", text: APPUNTI }], ...x });
const unTrend = (i, fonti = [i + 1]) => ({ niche: "meme_magliette", title: "Trend " + i, why: "in salita", how_to_use: "da noi", heat: 90 - i, region: "IT", fonti });
const ilReport = (trends = Array.from({ length: 9 }, (_, i) => unTrend(i)), x = {}) => ({ stop_reason: "tool_use", usage: uso, content: [{ type: "tool_use", name: "salva_report", input: { headline: "Titolo", summary: "Oggi in valle: neve", trends, lesson: { title: "Lezione", body: "Corpo" }, ...x } }] });
const leIdee = (n = 6, nome = "Idea") => ({ stop_reason: "tool_use", usage: uso, content: [{ type: "tool_use", name: "salva_idee", input: { candidati: [{ idea: "x", verdetto: "può andare", motivo: "y", traccia: "Valle" }], ideas: Array.from({ length: n }, (_, i) => ({ for_whom: "@gab.riel.it", title: `${nome} ${i}`, hook: "g", format: "Reel 20s", script: "s", trend_index: i })) } }] });
const guasto = (stato = 529, message = "Overloaded") => ({ stato, error: { message } });

let domande, avanti, saldo;
/** Claude finto: risponde in ordine con quello che gli si dà. Le fonti rispondono dal feed finto. */
function claude(...risposte) {
  domande = []; avanti = 0; let k = 0;
  mock.method(globalThis, "fetch", async (u, o) => {
    u = String(u);
    if (u.includes("anthropic")) {
      const r = risposte[Math.min(k++, risposte.length - 1)]; domande.push(JSON.parse(o.body));
      const x = await (typeof r === "function" ? r() : r);
      return new Response(JSON.stringify(x), { status: x.stato ?? 200 });
    }
    if (u.includes("ojo-hq.vercel.app/api/promemoria?tipo=radar")) { avanti++; return new Response("{}", { status: 202 }); }
    if (u.includes("/feed/")) return new Response(FEED);
    return new Response("no", { status: 403 });
  });
}
const archivio = (x = {}, o) => { const db = fintoDb({ profiles: [{ id: G, role: "admin" }], "auth.users": [{ id: G }], settings: [], clients: [], credits: [{ id: "c", tool: "Claude API (RADAR)", balance: 15 }], push_subscriptions: [], server_secrets: [], alerts: [], ...x }, o); saldo = () => Number(db.T.credits[0].balance); return db; };
const giro = (db, x = {}) => report(db, { deadline: Date.now() + 285e3, pausa: 0, ...x });
const dopo = (minuti) => mock.timers.tick(minuti * 60e3);
const lavoro = (db) => db.T.settings.find((x) => x.key === "radar_lavoro")?.value;
const titoli = (db, tab) => (db.T[tab] ?? []).map((x) => x.title);

beforeEach(() => { process.env.ANTHROPIC_API_KEY = "finta"; mock.timers.enable({ apis: ["Date"], now: new Date(MEZZOGIORNO) }); });
afterEach(() => { mock.restoreAll(); mock.timers.reset(); delete process.env.ANTHROPIC_API_KEY; });

test("un giorno normale: tre passi, tutto salvato, stato «intero»", async () => {
  const db = archivio(); claude(ricerca(), ilReport(), leIdee());
  assert.deepEqual(await giro(db), { fatto: true, trend: 9, idee: 6, costo: lavoro(db).eur ? Number(lavoro(db).eur.toFixed(3)) : 0 });
  assert.equal(domande.length, 3); assert.equal(domande[0].max_tokens, 16000);
  assert.equal(db.T.trends.length, 9); assert.deepEqual(titoli(db, "ideas"), ["Idea 0", "Idea 1", "Idea 2", "Idea 3", "Idea 4", "Idea 5"]);
  assert.equal(db.T.ideas[2].trend_id, db.T.trends[2].id); assert.equal(db.T.radar_reports.length, 1);
  const s = await statoGiro(db); assert.equal(s.oggi, "intero"); assert.equal(s.esito, "ok"); assert.equal(s.errore, null); assert.equal(s.inCorso, false);
  assert.deepEqual(await giro(db), { fatto: false, motivo: "già fatto oggi" }); assert.equal(domande.length, 3);
});
test("ogni trend ha pagine vere con la data; senza una pagina non entra, e un numero inventato non diventa un link", async () => {
  const db = archivio(); claude(ricerca(), ilReport([unTrend(0), unTrend(1, [2, 3]), unTrend(2, [999]), unTrend(3, []), unTrend(4), unTrend(5, ["6"])]), leIdee());
  await giro(db);
  assert.deepEqual(titoli(db, "trends"), ["Trend 0", "Trend 1", "Trend 4", "Trend 5"]);
  for (const t of db.T.trends) for (const l of t.links) { assert.match(l.url, /^https:\/\//); assert.match(l.data, /^\d{4}-\d{2}-\d{2}$/); }
  assert.match((await statoGiro(db)).nota, /2 trend scartati/);
  assert.match(domande[1].messages[0].content, /1\. Bormio, la pista “Stelvio” & la neve \(.+\) \| giornale\.it \| 2027-01-12/); assert.match(domande[1].messages[0].content, /Pagina 1 \| pagina1\.it \| 2027-01-11/);
});
test("la ricerca finisce lo spazio: tiene quello che ha e chiede solo di chiudere, senza rifare le ricerche", async () => {
  const db = archivio(); claude({ ...ricerca(), stop_reason: "max_tokens" }, { stop_reason: "end_turn", usage: uso, content: [{ type: "text", text: "FINE DEGLI APPUNTI" }] }, ilReport(), leIdee());
  assert.equal((await giro(db)).fatto, true); assert.equal(domande.length, 4);
  assert.deepEqual(domande[1].messages.map((m) => m.role), ["user", "assistant", "user"]); assert.match(domande[1].messages[2].content, /Non fare altre ricerche/);
  assert.match(domande[2].messages[0].content, /FINE DEGLI APPUNTI/); assert.equal((await statoGiro(db)).nota, null);
});
test("se la ricerca resta a metà non dice «ok»: riprova, e all'ultimo tentativo va avanti ma lo scrive", async () => {
  const db = archivio(); const mezza = { ...ricerca(), stop_reason: "max_tokens" }; claude(mezza);
  await assert.rejects(giro(db), /la ricerca sul web non è riuscita: si è fermata a metà/);
  let s = await statoGiro(db); assert.equal(s.oggi, "manca"); assert.equal(s.esito, "errore"); assert.equal(s.riprova, true); assert.equal(lavoro(db).prove.ricerca, 2); assert.equal(db.T.radar_reports?.length ?? 0, 0);
  dopo(30); claude(mezza, mezza, mezza, ilReport(), leIdee()); assert.equal((await giro(db)).fatto, true);
  s = await statoGiro(db); assert.equal(s.oggi, "intero"); assert.match(s.nota, /la ricerca si è fermata a metà/);
});
test("saltano solo le idee: il report c'è, lo stato è «a metà» e riparte solo quel pezzo", async () => {
  const db = archivio(); claude(ricerca(), ilReport(), { stop_reason: "end_turn", usage: uso, content: [{ type: "text", text: "boh" }] });
  await assert.rejects(giro(db), /la scelta delle idee non è riuscita/); assert.equal(domande.length, 4);
  const s = await statoGiro(db); assert.equal(s.oggi, "a metà"); assert.equal(s.esito, "a metà"); assert.equal(s.passo, 3); assert.match(s.errore, /idee/); assert.equal(db.T.trends.length, 9);
  dopo(40); claude(leIdee()); assert.equal((await giro(db)).fatto, true); assert.equal(domande.length, 1, "non rifà la ricerca e il report"); assert.equal((await statoGiro(db)).oggi, "intero");
});
test("«Rifallo adesso» che va male non cancella niente; se va bene sostituisce, ma tiene le idee votate e quelle in REGIA", async () => {
  const db = archivio(); claude(ricerca(), ilReport(), leIdee(6, "Prima")); await giro(db);
  db.T.ideas[0].vote = 1; db.T.ideas[1].sent_to_regia = true; dopo(10);
  claude(ricerca(), guasto(400, "strano")); await assert.rejects(giro(db, { force: true })); assert.equal(db.T.ideas.length, 6); assert.equal(db.T.trends.length, 9);
  let s = await statoGiro(db); assert.equal(s.oggi, "intero", "quello di prima vale ancora"); assert.match(s.errore, /scrittura del report/);
  dopo(10); claude(ilReport(), { stop_reason: "end_turn", usage: uso, content: [] }); await assert.rejects(giro(db, { force: true })); assert.equal(db.T.ideas.length, 6, "le idee restano anche se il report nuovo è arrivato");
  dopo(10); claude(leIdee(5, "Nuova")); assert.equal((await giro(db, { force: true })).fatto, true);
  assert.deepEqual(titoli(db, "ideas"), ["Prima 0", "Prima 1", "Nuova 0", "Nuova 1", "Nuova 2", "Nuova 3", "Nuova 4"]); assert.equal(db.T.trends.length, 9);
});
test("se l'archivio non salva le idee nuove, quelle vecchie restano", async () => {
  let rotto = false; const db = archivio({}, { errore: (q) => rotto && q.op === "insert" && q.t === "ideas" }); claude(ricerca(), ilReport(), leIdee(6, "Prima")); await giro(db);
  dopo(10); rotto = true; claude(ricerca(), ilReport(), leIdee(6, "Nuova")); await assert.rejects(giro(db, { force: true }), /l'archivio non ha salvato le idee/); assert.deepEqual(titoli(db, "ideas")[0], "Prima 0"); assert.equal(db.T.ideas.length, 6);
});
test("una lezione al giorno, e quella accettata non si tocca", async () => {
  const db = archivio(); claude(ricerca(), ilReport(), leIdee()); await giro(db);
  dopo(10); claude(ricerca(), ilReport(undefined, { lesson: { title: "Lezione corretta", body: "b" } }), leIdee()); await giro(db, { force: true }); assert.deepEqual(titoli(db, "lessons"), ["Lezione corretta"]);
  db.T.lessons[0].method_status = "accettato"; dopo(10); claude(ricerca(), ilReport(undefined, { lesson: { title: "Altra", body: "b" } }), leIdee()); await giro(db, { force: true }); assert.deepEqual(titoli(db, "lessons"), ["Lezione corretta"]);
});
test("poco tempo davanti: salva, passa il lavoro alla funzione dopo e quella continua da lì", async () => {
  const db = archivio(); claude(() => { dopo(3); return ricerca(); }, ilReport(), leIdee());
  assert.deepEqual(await giro(db), { fatto: false, continua: true, passo: 2 }); assert.equal(avanti, 1); assert.equal(domande.length, 1); assert.equal((await statoGiro(db)).esito, "in corso");
  claude(ilReport(), leIdee()); assert.equal((await giro(db, { continua: true })).fatto, true); assert.equal(domande.length, 2);
});
test("Claude occupato: riprova subito una volta, non consuma i tentativi che costano, e più tardi riesce", async () => {
  const db = archivio(); claude(guasto()); await assert.rejects(giro(db), /troppo occupato/); assert.equal(domande.length, 2); assert.equal(lavoro(db).prove.ricerca, 0); assert.equal(saldo(), 15);
  dopo(30); claude(guasto(), ricerca(), ilReport(), leIdee()); assert.equal((await giro(db)).fatto, true);
});
test("credito finito o chiave sbagliata: lo dice subito, con che cosa fare, e non insiste", async () => {
  for (const [r, che] of [[guasto(400, "Your credit balance is too low to access the Anthropic API"), /credito dell'API di Claude è finito/], [guasto(401, "invalid x-api-key"), /chiave di Claude non funziona/]]) {
    const db = archivio(); claude(r); await assert.rejects(giro(db), che); assert.ok(domande.length <= 2); assert.equal(lavoro(db).avvisato, 2); assert.match((await statoGiro(db)).errore, che);
    dopo(60); claude(ricerca(), ilReport(), leIdee()); assert.equal((await giro(db)).fatto, true, "appena si sistema riparte da solo");
  }
});
test("tentativi finiti: si ferma, lo segna, e «Riprova» di Gabriel lo fa ripartire", async () => {
  const db = archivio(); const vuota = { stop_reason: "end_turn", usage: uso, content: [{ type: "text", text: "niente" }] }; claude(vuota);
  let chiamate = 0; for (let i = 0; i < 8; i++) { await giro(db).catch(() => {}); dopo(35); } chiamate = domande.length;
  assert.equal(chiamate, 3); assert.deepEqual(await giro(db), { fatto: false, motivo: "tentativi finiti" }); const s = await statoGiro(db); assert.equal(s.riprova, false); assert.equal(lavoro(db).avvisato, 2);
  claude(ricerca(), ilReport(), leIdee()); assert.equal((await giro(db, { force: true })).fatto, true); assert.equal((await statoGiro(db)).oggi, "intero");
});
test("dopo le 13 un giorno senza report non resta muto: un avviso solo, con il motivo", async () => {
  mock.timers.setTime(Date.parse("2027-01-12T09:55:00Z")); const db = archivio(); claude(guasto(400, "strano"));
  assert.equal((await giro(db)).motivo, "troppo presto"); dopo(20); await giro(db).catch(() => {}); assert.equal(lavoro(db).avvisato, 0, "alle 11:15 è presto per allarmarsi");
  dopo(120); await giro(db).catch(() => {}); assert.equal(lavoro(db).avvisato, 1); dopo(60); await giro(db).catch(() => {}); assert.equal(lavoro(db).avvisato, 1);
});
test("la funzione viene spenta a metà: il giro dopo se ne accorge e continua", async () => {
  const db = archivio(); claude(() => new Promise(() => {})); report(db, { deadline: Date.now() + 285e3, pausa: 0 }).catch(() => {}); await new Promise((r) => setTimeout(r, 60));
  assert.equal(lavoro(db).prove.ricerca, 1); assert.equal((await statoGiro(db)).inCorso, true); assert.equal((await giro(db)).motivo, "già in corso");
  dopo(7); assert.equal((await statoGiro(db)).inCorso, false); claude(ricerca(), ilReport(), leIdee()); assert.equal((await giro(db)).fatto, true); assert.equal(lavoro(db).prove.ricerca, 2);
});
test("molte chiamate insieme = un giro solo, anche se il database non sa contare", async () => {
  const db = archivio(); claude(ricerca(), ilReport(), leIdee()); const r = await Promise.all(Array.from({ length: 25 }, () => giro(db))); assert.equal(r.filter((x) => x.fatto).length, 1); assert.equal(domande.length, 3);
  const db2 = archivio(); db2.rpc = async () => ({ data: null, error: { message: "function rate_hit does not exist" } }); claude(ricerca(), ilReport(), leIdee()); assert.equal((await giro(db2)).fatto, true, "senza contatore il report esce lo stesso");
});
test("un giro che ha finito un attimo prima non viene rifatto né ripagato", async () => {
  const db = archivio(); claude(ricerca(), ilReport(), { stop_reason: "end_turn", usage: uso, content: [] }); await giro(db).catch(() => {}); dopo(30);
  const conta = db.rpc; db.rpc = async (...a) => { const l = lavoro(db); l.idee = { salvate: 6, persi: [] }; return conta(...a); }; // l'altro giro finisce proprio mentre questo prende il lucchetto
  claude(leIdee()); assert.deepEqual(await giro(db), { fatto: false, motivo: "già fatto oggi" }); assert.equal(domande.length, 0); assert.equal((await statoGiro(db)).inCorso, false);
});
test("pochi trend con una pagina: ci riprova, e solo all'ultimo si accontenta", async () => {
  const db = archivio(); const povero = ilReport([unTrend(0), unTrend(1), unTrend(2, []), unTrend(3, [])]); claude(ricerca(), povero, povero); await assert.rejects(giro(db), /solo 2 trend su 4 hanno una pagina/); assert.equal((await statoGiro(db)).oggi, "manca");
  dopo(30); claude(povero, povero, leIdee()); assert.equal((await giro(db)).fatto, true); assert.equal(db.T.trends.length, 2); assert.match((await statoGiro(db)).nota, /2 trend scartati/);
});
test("il costo si segna sempre, anche quando va male, con il listino giusto", async () => {
  const una = ((100000 * 2 + 4000 * 10) / 1e6 + 5 / 100) * 0.92; const db = archivio(); claude(ricerca(), { stop_reason: "end_turn", usage: uso, content: [] });
  await assert.rejects(giro(db)); assert.ok(Math.abs(15 - saldo() - una * 3) < 0.03, String(saldo()));
});
test("indirizzo pubblico: risponde subito, non dice i motivi, e il giro dei promemoria fa avanzare RADAR", async () => {
  const db = archivio(); const dopoLaRisposta = []; const chiedi = (query = {}, x = {}) => chiama(promemoria, { query, ...x }, { db, dopo: (p) => dopoLaRisposta.push(p) });
  claude(guasto(401, "invalid x-api-key")); assert.equal((await chiedi({ tipo: "radar" })).status, 202); await Promise.all(dopoLaRisposta);
  const fuori = (await chiedi({ tipo: "radar", stato: "1" })).j; assert.deepEqual(Object.keys(fuori).sort(), ["esito", "inCorso", "oggi", "riprova", "ultimo"]); assert.equal(fuori.oggi, "manca");
  const io = { headers: { authorization: "Bearer accesso-" + G } }; assert.match((await chiedi({ tipo: "radar", stato: "1" }, io)).j.errore, /chiave di Claude/);
  dopo(60); claude(ricerca(), ilReport(), leIdee()); assert.equal((await chiedi()).status, 200); await Promise.all(dopoLaRisposta); assert.equal((await statoGiro(db)).oggi, "intero");
  assert.deepEqual((await chiedi({ tipo: "radar" })).j, { partito: false, oggi: "intero" }); assert.equal((await chiama(promemoria, { method: "POST", query: { tipo: "radar" } }, { db })).status, 401);
});
test("«Rifallo» dall'app: al massimo sei volte al giorno", async () => {
  const db = archivio(); const io = { method: "POST", query: { tipo: "radar" }, headers: { authorization: "Bearer accesso-" + G } }; const esiti = [];
  for (let i = 0; i < 7; i++) { claude(ricerca(), ilReport(), leIdee()); esiti.push((await chiama(promemoria, io, { db })).status); dopo(3); } assert.deepEqual(esiti, [200, 200, 200, 200, 200, 200, 429]);
});
test("allarmi: uno ogni due ore e mezza, con le pagine trovate", async () => {
  const db = archivio(); claude({ stop_reason: "end_turn", usage: uso, content: [pagine(2), { type: "text", text: '<json>{"alerts":[{"niche":"attivita_locali","title":"Neve","body":"b"}]}</json>' }] });
  const r = await Promise.all(Array.from({ length: 10 }, () => allarmi(db, { deadline: Date.now() + 285e3 }))); assert.equal(r.filter((x) => x.fatto).length, 1); assert.equal(domande.length, 1); assert.equal(db.T.alerts[0].links.length, 2);
});
test("fonti: feed puliti, vecchie fuori, indirizzi lunghi interi, valle sempre in testa", async () => {
  claude(); const n = await notizieValle(); assert.equal(n.length, 2, "una per giornale: quella di dicembre è fuori"); assert.equal(n[0].titolo, "Bormio, la pista “Stelvio” & la neve"); assert.equal(n[0].riassunto, "Oggi si scia"); assert.equal(n[0].data, OGGI);
  const r = await raccogli({}); assert.match(r.dati, /^NOTIZIE DELLA VALLE/); assert.ok(!r.dati.includes("https://")); assert.deepEqual(r.usate, ["Notizie della valle"]); assert.equal(r.fonti.length, 1, "stesso indirizzo una volta sola");
  const lungo = "https://news.google.com/rss/articles/" + "A".repeat(700); assert.equal(safeLinks([{ url: lungo, title: "t" }])[0].url, lungo); assert.deepEqual(safeLinks([{ url: "http://x.it" }, { url: "javascript:alert(1)" }, { url: "boh" }]), []);
  assert.equal(pulito("<![CDATA[<b>a</b> &amp; b&#8217;s]]>"), "a & b’s");
});
test("date delle pagine e giorno scritto per esteso", () => {
  const ora = Date.parse("2026-12-23T12:00:00Z"); for (const [a, b] of [["December 22, 2026", "2026-12-22"], ["3 days ago", "2026-12-20"], ["an hour ago", "2026-12-23"], ["yesterday", "2026-12-22"], ["Wed, 23 Dec 2026 10:32:16 +0000", "2026-12-23"], ["", null], ["boh", null], ["December 1, 2099", null], [null, null]]) assert.equal(giornoFonte(a, ora), b, String(a));
  assert.equal(perEsteso("2026-12-23"), "mercoledì 23 dicembre 2026"); assert.equal(perEsteso("2026-12-31", 1), "venerdì 1 gennaio 2027");
});
