// Assistente per chi lavora con Gabriel: risponde sulle regole di lavoro, su REGIA e sui contenuti del corso.
// Lo usano solo admin e collaboratori. Non legge l'archivio: conosce solo il metodo scritto in _sapere.ts.
import type { VercelRequest, VercelResponse } from "./_vercel.js";
import { ask, cleanChat, readBody, ready, service, textOf, type Msg } from "./_ai.js";
import { SAPERE } from "./_sapere.js";
import { notifyAdmins } from "./_push.js";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Db = ReturnType<typeof service>;
const MODEL = () => process.env.ASSISTENTE_MODEL || "claude-haiku-5-5";
export const PER_PERSONA = 40, AL_GIORNO = 300;

const SYSTEM = (nome: string) => `Sei l'assistente di REGIA per chi collabora con Gabriel, creatore di video e agenti AI in Valtellina.${nome ? ` Stai parlando con ${nome}.` : ""}
Rispondi sempre in italiano, in modo semplice e breve, come un collega paziente: frasi corte, al massimo pochi punti, niente parole tecniche senza spiegarle. Dai del tu.

Sai spiegare tutto quello che c'è qui sotto: come lavoriamo, chi siamo e come presentarci, come parlare con un cliente per conquistarne la fiducia, come si usa REGIA, i contenuti dei corsi. Quando aiuta, dai frasi pronte da dire e fai esempi concreti. Usa solo quello che c'è qui sotto. Preventivi e prezzi per ora non li tratti: se te li chiedono, spiega che li fa Gabriel dopo la chiamata. Se la risposta non c'è, o riguarda un cliente preciso, una data, un pagamento, una questione legale o fiscale: dillo chiaramente e consiglia di chiedere a Gabriel. Non inventare mai prezzi, date, promesse o risultati.
Non hai accesso ai dati di REGIA (richieste, clienti, agenda): se te li chiedono, spiega dove trovarli nell'app.
Se qualcuno incolla il messaggio di un cliente, aiutalo a capire che cosa chiede e a fare il riassunto per Gabriel; non scrivere al posto suo risposte al cliente con prezzi o impegni.

${SAPERE}`;

export default async function handler(req: VercelRequest, res: VercelResponse, inject?: { db?: Db; ask?: typeof ask }) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") return res.status(200).json({ attiva: await ready() });
  if (req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return res.status(405).json({ errore: "metodo" }); }
  if (!await ready()) return res.status(503).json({ errore: "non_attiva" });
  const auth = String(req.headers.authorization ?? "");
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || token.length > 4000) return res.status(401).json({ errore: "accesso" });
  const db = inject?.db ?? service();
  const { data: u, error } = await db.auth.getUser(token);
  if (error || !u?.user) return res.status(401).json({ errore: "accesso" });
  const { data: p } = await db.from("profiles").select("role, name").eq("id", u.user.id).maybeSingle();
  if (p?.role !== "admin" && p?.role !== "collab") return res.status(403).json({ errore: "accesso" });

  let messages: Msg[];
  const body = (() => { try { return readBody(req); } catch { return {}; } })();
  const convo = String(body?.chat ?? "");
  if (!UUID.test(convo)) return res.status(400).json({ errore: "Messaggio non valido o troppo lungo." });
  try { messages = cleanChat(body?.messaggi, { maxTurns: 21, maxChars: 1500, maxTotal: 16000 }); }
  catch { return res.status(400).json({ errore: "Messaggio non valido o troppo lungo." }); }

  for (const [chiave, max] of [["ass:" + u.user.id, PER_PERSONA], ["ass:tot", AL_GIORNO]] as [string, number][]) {
    const { data: dentro, error: e } = await db.rpc("rate_hit", { p_key: chiave, p_max: max });
    if (e) return res.status(503).json({ errore: "archivio" });
    if (dentro !== true) return res.status(429).json({ errore: "Per oggi hai fatto tante domande: riprova domani, o chiedi a Gabriel." });
  }

  const nome = String(p?.name ?? "").trim().split(/\s+/)[0].replace(/[^\p{L}' -]/gu, "").slice(0, 30);
  try {
    const r = await (inject?.ask ?? ask)({ model: MODEL(), system: SYSTEM(nome), messages, max_tokens: 700 });
    const testo = textOf(r);
    if (!testo) return res.status(502).json({ errore: "Nessuna risposta: riprova." });
    // Ogni risposta finisce nel registro che Gabriel rilegge. Senza registro, niente risposta.
    const domanda = String(messages[messages.length - 1].content).slice(0, 1500);
    const log = await db.from("assistant_log").insert({ convo, user_id: u.user.id, name: nome || null, question: domanda, answer: testo.slice(0, 8000) });
    if (log.error) return res.status(503).json({ errore: "Il registro delle risposte non è ancora pronto: avvisa Gabriel." });
    if (messages.length === 1 && p?.role !== "admin") {
      try { await notifyAdmins(db, { title: `Assistente: domanda di ${nome || "un collaboratore"}`.slice(0, 60), body: domanda.replace(/\s+/g, " ").slice(0, 150), url: "./#/registro", tag: "assistente" }); } catch { /* la notifica non blocca la risposta */ }
    }
    return res.status(200).json({ testo });
  } catch { return res.status(502).json({ errore: "L'assistente non risponde adesso: riprova tra poco." }); }
}
