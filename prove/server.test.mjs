// Prove del server: npm run prove. Non toccano niente di vero: archivio finto, nessuna chiamata in rete.
import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { chiama, fintoDb } from "./finto.mjs";

process.chdir(new URL("..", import.meta.url).pathname);
process.env.SUPABASE_URL = "http://finto.local";
process.env.SUPABASE_SERVICE_ROLE_KEY = "finta-per-le-prove";
for (const k of ["ANTHROPIC_API_KEY", "MCP_KEY"]) delete process.env[k];
const { default: richiesta, cleanRequest, publicConfig, PER_VISITOR, AVVISI } = await import("../api/richiesta.ts");
const { leggiContatto } = await import("../api/_contatto.ts");
const { default: agente } = await import("../api/agente.ts");
const { default: assistente, PER_PERSONA } = await import("../api/assistente.ts");
const { default: invita } = await import("../api/invita.ts");
const { default: avvisa, codiceValido, nuovoCodice } = await import("../api/avvisa.ts");
const { default: mcp } = await import("../api/mcp.ts");
const { ics } = await import("../api/calendario.ts");
const { report, allarmi } = await import("../api/_radar.ts");
const { giro } = await import("../api/promemoria.ts");
const { ask, pocoPensiero } = await import("../api/_ai.ts");

const G = "11111111-1111-4111-8111-111111111111", S = "22222222-2222-4222-8222-222222222222";
const base = () => ({ settings: [{ key: "landing", value: { attiva: true, titolare: "Gabriel", email: "g@example.com" } }], profiles: [{ id: G, role: "admin" }, { id: S, role: "collab", name: "Simona" }], "auth.users": [{ id: G, email: "g@example.com" }, { id: S, email: "s@example.com" }], server_secrets: [], push_subscriptions: [], requests: [], invites: [{ email: "s@example.com" }] });
const buona = { nome: "Mario Rossi", attivita: "Bar", contatto: "333 1234567", prodotti: ["spot"], messaggio: "Vorrei più gente", consenso: true, chiamata: true, fasce: [], ms: 9000 };
const manda = (db, body = {}, ip = "9.9.9.9") => chiama(richiesta, { method: "POST", body: { ...buona, ...body }, ip }, { db });
const accesso = (id) => ({ authorization: "Bearer accesso-" + id });
const respiro = () => new Promise((r) => setTimeout(r, 30));
let rete;
beforeEach(() => { rete = []; mock.method(globalThis, "fetch", async (u) => { rete.push(String(u)); return new Response("{}", { status: 500 }); }); });
afterEach(() => { mock.restoreAll(); mock.timers.reset(); delete process.env.ANTHROPIC_API_KEY; });

test("una persona sola non può chiudere il modulo agli altri", async () => {
  const db = fintoDb(base()); const esiti = {};
  for (let i = 0; i < 350; i++) { const r = await manda(db, { messaggio: "numero " + i }); esiti[r.status] = (esiti[r.status] ?? 0) + 1; }
  assert.deepEqual(esiti, { 200: PER_VISITOR, 429: 350 - PER_VISITOR });
  assert.equal((await manda(db, { nome: "Cliente vero" }, "5.5.5.5")).status, 200);
});
test("chi scrive non aspetta WhatsApp e l'intelligenza artificiale", async () => {
  process.env.ANTHROPIC_API_KEY = "finta"; mock.method(globalThis, "fetch", () => new Promise((r) => setTimeout(() => r(new Response("{}")), 3000).unref()));
  const T = base(); T.server_secrets.push({ key: "callmebot:" + G, value: { telefono: "+39333", apikey: "1234" } });
  const t = Date.now(); assert.equal((await manda(fintoDb(T))).status, 200); assert.ok(Date.now() - t < 500);
});
test("la stessa richiesta ripremuta si salva una volta sola, una diversa no", async () => {
  const db = fintoDb(base()); await manda(db); await manda(db); assert.equal(db.T.requests.length, 1);
  await manda(db, { messaggio: "Ho cambiato idea, mi serve altro" }); assert.equal(db.T.requests.length, 2);
});
test("con troppe richieste i telefoni smettono di suonare, ma niente va perso", async () => {
  const T = base(); T.server_secrets.push({ key: "callmebot:" + G, value: { telefono: "+39333", apikey: "1234" } }); const db = fintoDb(T);
  for (let i = 0; i < AVVISI + 15; i++) await manda(db, { messaggio: "numero " + i }, "10.0.0." + i);
  await respiro(); assert.equal(db.T.requests.length, AVVISI + 15); assert.equal(rete.filter((u) => u.includes("callmebot")).length, AVVISI);
});
test("trappole per i programmi automatici: risposta «ok», niente salvato", async () => {
  const db = fintoDb(base()); for (const x of [{ vuoto: "http://spam" }, { ms: 300 }]) assert.deepEqual((await manda(db, x)).j, { ok: true });
  assert.equal(db.T.requests.length, 0);
});
test("dati sbagliati o in più: rifiutati o scartati", async () => {
  const db = fintoDb(base());
  for (const x of [{ nome: "" }, { contatto: "boh!" }, { prodotti: ["inventato"] }, { prodotti: "spot" , messaggio: "" }, { consenso: "true" }, { fasce: [{ giorno: "2020-01-01", fascia: "mattina" }] }, { fasce: [{ giorno: "domani", fascia: "sera" }] }, { fasce: [1, 2, 3] }]) assert.equal((await manda(db, x)).status, 400, JSON.stringify(x));
  await manda(db, { status: "confermata", client_id: "x", notified: true }, "3.3.3.3"); const r = db.T.requests[0];
  assert.equal(r.status, undefined); assert.equal(r.client_id, undefined);
  for (const body of ["{rotto", null, [], 12]) assert.equal((await chiama(richiesta, { method: "POST", body }, { db })).status, 400);
  assert.equal((await chiama(richiesta, { method: "DELETE" }, { db })).status, 405);
});
test("un orario di oggi già passato non si può proporre (ora italiana)", () => {
  const cfg = publicConfig(base().settings[0].value), alle = (iso, fascia, giorno = "2026-12-28") => cleanRequest({ ...buona, fasce: [{ giorno, fascia }] }, cfg, new Date(iso));
  assert.match(alle("2026-12-28T14:30:00Z", "mattina").errore, /già passato/); assert.ok(alle("2026-12-28T14:30:00Z", "pomeriggio").row); assert.ok(alle("2026-12-28T14:30:00Z", "mattina", "2026-12-29").row);
  assert.match(alle("2026-12-27T23:30:00Z", "sera", "2026-12-27").errore, /non valido/, "a Roma è già il 28");
});
test("contatti scritti come capita", () => {
  const casi = { "333 1234567": "3331234567", "+39 333 123 4567": "+393331234567", "0342/701234": "0342701234", "(0342) 70.12.34": "0342701234", "tel. 333 1234567": "3331234567", "Cell: 333-1234567": "3331234567", "@Mario.Rossi": "@mario.rossi", "mario_rossi": "@mario_rossi", "https://www.instagram.com/mario_rossi/?hl=it": "@mario_rossi", "instagram.com/mario_rossi": "@mario_rossi", "mario@posta.it": "mario@posta.it" };
  for (const [a, b] of Object.entries(casi)) assert.equal(leggiContatto(a)?.valore, b, a);
  for (const x of ["", "701", "Mario Rossi", "@ab", "333 1234567 Mario", "javascript:alert(1)", "https://sito.cattivo/instagram.com/x", "+".repeat(200), null, {}]) assert.equal(leggiContatto(x), null, String(x));
});
test("agente pubblico: un visitatore non può finire i messaggi di tutti", async () => {
  process.env.ANTHROPIC_API_KEY = "finta"; mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ content: [{ type: "text", text: "Ciao" }] })));
  const db = fintoDb({ agents: [{ id: "a1", slug: "bar-prova", name: "Bar", active: true, config: {}, daily_limit: 60 }] }); const esiti = {};
  const scrivi = (ip) => chiama(agente, { method: "POST", body: { a: "bar-prova", messages: [{ role: "user", content: "Siete aperti?" }] }, ip }, { db });
  for (let i = 0; i < 120; i++) { const r = await scrivi("9.9.9.9"); esiti[r.status] = (esiti[r.status] ?? 0) + 1; }
  assert.deepEqual(esiti, { 200: 40, 429: 80 }); assert.equal((await scrivi("5.5.5.5")).status, 200);
});
test("assistente dei collaboratori: stesso principio, e serve l'accesso", async () => {
  process.env.ANTHROPIC_API_KEY = "finta"; const db = fintoDb({ ...base(), assistant_log: [] }), ask = async () => ({ content: [{ type: "text", text: "Ecco" }] });
  const chiedi = (h) => chiama(assistente, { method: "POST", headers: h, body: { chat: G, messaggi: [{ role: "user", content: "Come mi presento?" }] } }, { db, ask });
  assert.equal((await chiedi({})).status, 401); for (let i = 0; i < PER_PERSONA; i++) assert.equal((await chiedi(accesso(S))).status, 200);
  assert.equal((await chiedi(accesso(S))).status, 429); assert.equal((await chiedi(accesso(G))).status, 200);
});
test("RADAR: molte chiamate insieme = un giro solo; senza accesso al massimo tre tentativi al giorno", async () => {
  mock.timers.enable({ apis: ["Date"], now: new Date("2027-01-12T11:30:00Z") });
  process.env.ANTHROPIC_API_KEY = "finta"; const db = fintoDb({ ...base(), clients: [], radar_reports: [] }), scade = () => ({ force: false, deadline: Date.now() + 285e3 });
  const claude = () => rete.filter((u) => u.includes("anthropic")).length;
  await Promise.allSettled(Array.from({ length: 30 }, () => report(db, scade()))); assert.equal(claude(), 1);
  for (let i = 0; i < 12; i++) { mock.timers.tick(10 * 60e3); await report(db, scade()).catch(() => {}); }
  assert.equal(claude(), 3); assert.match(JSON.stringify(db.T.settings.find((x) => x.key === "radar_giro").value), /"at":null/);
  mock.timers.tick(10 * 60e3); await report(db, { ...scade(), force: true }).catch(() => {}); assert.equal(claude(), 4, "con l'accesso di Gabriel si può sempre rifare");
  await Promise.allSettled(Array.from({ length: 20 }, () => allarmi(db, { deadline: Date.now() + 285e3 }))); assert.equal(claude(), 5);
});
test("giro orario: una volta sola, e dopo dodici mesi le richieste si cancellano", async () => {
  mock.timers.enable({ apis: ["Date"], now: new Date("2027-12-28T09:00:00Z") });
  const db = fintoDb({ ...base(), requests: [{ id: "v", name: "Vecchia", status: "chiusa", notified: true, created_at: "2026-12-20T10:00:00.000Z" }, { id: "n", name: "Nuova", status: "nuova", notified: false, created_at: "2027-12-20T10:00:00.000Z" }], rate_limits: [{ key: "a", day: "2027-11-01" }, { key: "b", day: "2027-12-28" }] });
  const r = await Promise.all(Array.from({ length: 10 }, () => giro(db))); assert.equal(r.filter((x) => !x.saltato).length, 1);
  assert.deepEqual(db.T.requests.map((x) => x.id), ["n"]); assert.deepEqual(db.T.rate_limits.map((x) => x.key), ["b"]);
});
test("togliere un collaboratore toglie davvero l'accesso; l'admin non si tocca", async () => {
  const T = base(); T.push_subscriptions.push({ user_id: S }); T.server_secrets.push({ key: "callmebot:" + S }); const db = fintoDb(T);
  const f = (id, body) => chiama(invita, { method: "POST", headers: accesso(id), body }, { db }).then((r) => r.status);
  assert.equal(await f(S, { email: "s@example.com", togli: true }), 403); assert.equal(await f(G, { email: "g@example.com", togli: true }), 400); assert.equal(await f(G, { email: "s@example.com", togli: true }), 200);
  assert.equal(T.profiles.find((x) => x.id === S).role, "in_attesa"); assert.deepEqual([db.T.invites, db.T.push_subscriptions, db.T.server_secrets], [[], [], []]);
  assert.equal(await f(G, { email: "s@example.com" }), 200); assert.equal(T.profiles.find((x) => x.id === S).role, "collab"); assert.equal(T.profiles.length, 2);
});
test("video dei corsi: solo con il codice, che scade e non si può inventare", async () => {
  const db = fintoDb(base()), v = (query, h = {}) => chiama(avvisa, { query, headers: h }, { db });
  assert.equal((await v({ permesso: "1" })).status, 401); assert.equal((await v({ corso: "1" })).status, 401); const { t } = (await v({ permesso: "1" }, accesso(S))).j;
  const tutto = await v({ corso: "1", t }); assert.equal(tutto.status, 200); const pezzo = await v({ corso: "1", t }, { range: "bytes=0-1" }); assert.equal(pezzo.status, 206); assert.equal(pezzo.corpo.length, 2); assert.equal(pezzo.h["content-range"], `bytes 0-1/${tutto.corpo.length}`);
  assert.equal((await v({ corso: "1", t }, { range: "bytes=-500" })).corpo.length, 500); assert.equal((await v({ corso: "1", t }, { range: "bytes=99999999-" })).status, 416);
  for (const c of ["../package", "1/../../x", "99", "abc"]) assert.equal((await v({ corso: c, t })).status, 404, c);
  assert.ok(!codiceValido(t, Date.now() + 7 * 3600e3)); assert.ok(!codiceValido(t.slice(0, -1) + (t.endsWith("A") ? "B" : "A"))); assert.ok(!codiceValido("")); assert.ok(codiceValido(nuovoCodice()));
});
test("collegamento a Claude: chiuso senza una chiave lunga, e con quella sbagliata", async () => {
  const f = (key) => chiama(mcp, { method: "POST", query: key ? { key } : {}, body: { jsonrpc: "2.0", id: 1, method: "tools/list" } }).then((r) => r.status);
  assert.equal(await f("x"), 503); process.env.MCP_KEY = "corta"; assert.equal(await f("corta"), 503); process.env.MCP_KEY = "k".repeat(40); assert.equal(await f(""), 401); assert.equal(await f("j".repeat(40)), 401); assert.equal(await f("k".repeat(40)), 200); delete process.env.MCP_KEY;
});
test("i modelli che pensano prima di rispondere non consumano il tetto della risposta", () => {
  assert.deepEqual(pocoPensiero("claude-haiku-5-5"), { thinking: { type: "disabled" } }); assert.deepEqual(pocoPensiero("claude-sonnet-5-5"), { thinking: { type: "between_tools" } }); assert.deepEqual(pocoPensiero("claude-sonnet-5-6"), { output_config: { effort: "low" } });
});
test("se un modello rifiuta l'impostazione del pensiero si riprova senza, una volta sola", async () => {
  process.env.ANTHROPIC_API_KEY = "finta"; const visti = []; let rifiuta = 1;
  mock.method(globalThis, "fetch", async (_u, o) => { visti.push(JSON.parse(o.body)); return rifiuta-- > 0 ? new Response("{}", { status: 400 }) : new Response(JSON.stringify({ content: [{ type: "text", text: "ok" }] })); });
  const chiedi = () => ask({ model: "claude-sonnet-5-5", system: "s", messages: [{ role: "user", content: "c" }], max_tokens: 10 });
  assert.equal((await chiedi()).content[0].text, "ok"); assert.deepEqual(visti.map((x) => Boolean(x.thinking)), [true, false]);
  visti.length = 0; rifiuta = 9; await assert.rejects(chiedi(), /modello 400/); assert.equal(visti.length, 2);
});
test("calendario: il punto e virgola nei titoli è protetto", () => { assert.match(ics([{ id: G, title: "Bar; riprese, ore 9", starts_at: "2027-01-02T09:00:00Z" }]), /SUMMARY:Bar\\; riprese\\, ore 9/); });
