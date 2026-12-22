// Pezzi in comune degli agenti: database con la chiave di servizio, chiamata al modello, controllo dei messaggi.
// Il nome inizia con "_": Vercel non lo espone come indirizzo.
import { createClient } from "@supabase/supabase-js";

export const supaUrl = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
export const service = () => createClient(supaUrl(), process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
export type Db = ReturnType<typeof service>;

// La chiave di Claude: da Vercel (ANTHROPIC_API_KEY) oppure quella che Gabriel incolla in REGIA,
// tenuta in server_secrets (nessun utente la può rileggere). Ricontrollata ogni 5 minuti.
let aiKey: { v: string | null; at: number } = { v: null, at: 0 };
export async function anthropicKey(): Promise<string | null> {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
  if (Date.now() - aiKey.at < (aiKey.v ? 5 * 60e3 : 30e3)) return aiKey.v;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !supaUrl()) return null;
  const { data } = await service().from("server_secrets").select("value").eq("key", "anthropic").maybeSingle();
  const v = typeof (data?.value as any)?.key === "string" ? (data!.value as any).key : null;
  aiKey = { v, at: Date.now() };
  return v;
}
export const forgetAnthropicKey = () => { aiKey = { v: null, at: 0 }; };
/** Gli agenti restano chiusi finché non ci sono tutte le chiavi. */
export const ready = async () => Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY && supaUrl() && (await anthropicKey()));

export const romeDate = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(d);
export const romeNow = (d = new Date()) =>
  new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);

export interface Msg { role: "user" | "assistant"; content: any }
export interface Answer { content: any[]; stop_reason?: string }

/** I modelli nuovi «pensano» prima di rispondere, e quel pensiero consuma lo stesso tetto di parole della risposta: con i tetti corti
 *  che usiamo qui la risposta arrivava tagliata o vuota. Lo teniamo al minimo che ogni modello accetta. */
export function pocoPensiero(model: string): Record<string, unknown> {
  if (/haiku-5-5/.test(model)) return { thinking: { type: "disabled" } };
  if (/sonnet-5-5/.test(model)) return { thinking: { type: "between_tools" } };
  if (/(sonnet|opus|fable)-5-/.test(model)) return { output_config: { effort: "low" } };
  return {};
}

/** Manda la domanda al modello. Se un modello non accetta l'impostazione del pensiero (errore 400) riprova una volta senza. */
export async function messaggio(key: string, body: { model: string; [k: string]: unknown }, signal: AbortSignal): Promise<Response> {
  const extra = pocoPensiero(body.model);
  const manda = (x: object) => fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ ...x, ...body }),
    signal,
  });
  const res = await manda(extra);
  return res.status === 400 && Object.keys(extra).length ? manda({}) : res;
}

/** Una chiamata al modello. Se l'API risponde male lancia un errore con il solo codice: niente dettagli verso il browser. */
export async function ask(body: { model: string; system: string | any[]; messages: Msg[]; max_tokens: number; tools?: any[] }): Promise<Answer> {
  const key = await anthropicKey();
  if (!key) throw new Error("modello senza chiave");
  const res = await messaggio(key, body, AbortSignal.timeout(50000));
  if (!res.ok) throw new Error("modello " + res.status);
  return (await res.json()) as Answer;
}
export const textOf = (j: Answer) => (j.content ?? []).filter((b) => b?.type === "text").map((b) => String(b.text ?? "")).join("").trim();

/** Controlla la conversazione che arriva dal browser: turni alternati, lunghezze, niente altro che testo. */
export function cleanChat(raw: unknown, o: { maxTurns: number; maxChars: number; maxTotal: number }): Msg[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > o.maxTurns) throw new Error("conversazione non valida");
  let total = 0;
  const out: Msg[] = raw.map((m: any) => {
    const role = m?.role === "assistant" ? "assistant" : m?.role === "user" ? "user" : null;
    if (!role || typeof m.content !== "string") throw new Error("messaggio non valido");
    const content = m.content.replace(/\u0000/g, "").trim();
    if (!content) throw new Error("messaggio vuoto");
    if (content.length > (role === "user" ? o.maxChars : o.maxChars * 5)) throw new Error("messaggio troppo lungo");
    total += content.length;
    return { role, content };
  });
  if (total > o.maxTotal) throw new Error("conversazione troppo lunga");
  if (out[0].role !== "user" || out[out.length - 1].role !== "user") throw new Error("la conversazione deve iniziare e finire con un messaggio di chi scrive");
  for (let i = 1; i < out.length; i++) if (out[i].role === out[i - 1].role) throw new Error("turni non alternati");
  return out;
}

export function readBody(req: { body?: unknown }): any {
  const b = req.body;
  if (typeof b === "string") return JSON.parse(b);
  return b && typeof b === "object" && !Array.isArray(b) ? b : {};
}
