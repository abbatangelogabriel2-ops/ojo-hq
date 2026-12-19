// Pagina pubblica «Che cosa ti serve?»: dà alla pagina i testi da mostrare e riceve le richieste.
// Chiusa finché mancano le chiavi o finché l'admin non l'ha attivata con il nome del titolare e la sua email.
// Ogni richiesta finisce in REGIA come «nuova»: un appuntamento esiste solo dopo la conferma dell'admin.
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { type Db, readBody, romeDate, service, supaUrl } from "./_ai.js";
import { visitor } from "./agente.js";
import { notifyAdmins } from "./_push.js";
import { completa, riassunto, sendWhatsApp } from "./_whatsapp.js";

export const PER_VISITOR = 5, PER_DAY = 300;
export const FASCE = ["mattina", "pranzo", "pomeriggio", "sera"];
export const DEFAULT_PRODUCTS = [
  { id: "video-mese", nome: "Video per i social, ogni mese", descr: "Li penso, li giro e li monto io. Tu pubblichi." },
  { id: "spot", nome: "Uno spot o un video speciale", descr: "Per un lancio, un evento, una stagione." },
  { id: "agente", nome: "Un agente AI", descr: "Risponde ai tuoi clienti o sbriga lavoro al posto tuo, anche quando sei chiuso." },
  { id: "sito", nome: "Un sito internet", descr: "Una pagina che spiega cosa fai e ti porta richieste." },
  { id: "non-so", nome: "Non lo so ancora", descr: "Raccontami l'attività e ti dico io da dove partire." },
];
const ready = () => Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY && supaUrl());
const s = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
const EMAIL = /^[^\s@<>()"',;]+@[^\s@<>()"',;]+\.[a-z]{2,}$/i;
const ID = /^[a-z0-9][a-z0-9-]{0,38}$/;

/** Quello che la pagina pubblica può sapere. È attiva solo con titolare ed email per l'informativa. */
export function publicConfig(v: any) {
  const c = v && typeof v === "object" && !Array.isArray(v) ? v : {};
  const prodotti = (Array.isArray(c.prodotti) ? c.prodotti : [])
    .map((p: any) => ({ id: s(p?.id, 40).toLowerCase(), nome: s(p?.nome, 60), descr: s(p?.descr, 140) }))
    .filter((p: any) => ID.test(p.id) && p.nome.length >= 2).slice(0, 8);
  const titolare = s(c.titolare, 120), email = EMAIL.test(s(c.email, 120)) ? s(c.email, 120) : "";
  return {
    attiva: c.attiva === true && titolare.length >= 3 && Boolean(email),
    sottotitolo: s(c.sottotitolo, 160), prodotti: prodotti.length ? prodotti : DEFAULT_PRODUCTS, chiamate: c.chiamate !== false,
    instagram: s(c.instagram, 40).replace(/[^A-Za-z0-9._]/g, "") || "gab.riel.it", titolare, email,
  };
}

/** Controlla la richiesta. Ritorna la riga da salvare, oppure il motivo del rifiuto. */
export function cleanRequest(b: any, cfg: ReturnType<typeof publicConfig>, today = romeDate()): { row?: Record<string, any>; errore?: string } {
  const name = s(b?.nome, 80), business = s(b?.attivita, 100), message = s(b?.messaggio, 1500);
  let contact = s(b?.contatto, 120);
  if (name.length < 2) return { errore: "Scrivi come ti chiami." };
  const isMail = EMAIL.test(contact), digits = contact.replace(/\D/g, "");
  const isTel = digits.length >= 7 && digits.length <= 15 && /^[+\d\s().-]+$/.test(contact);
  // Nome Instagram: lettere, numeri, punto e trattino basso. Si salva sempre come «@nome».
  const isIg = !isMail && !isTel && /^@?[A-Za-z0-9._]{4,30}$/.test(contact) && /[A-Za-z_]/.test(contact);
  if (!isMail && !isTel && !isIg) return { errore: "Scrivi il tuo numero di telefono o il tuo nome Instagram." };
  if (isIg) contact = "@" + contact.replace(/^@/, "").toLowerCase();
  else if (!isMail) contact = (contact.trim().startsWith("+") ? "+" : "") + digits;
  const ids = new Set<string>(cfg.prodotti.map((p: { id: string }) => p.id));
  const raw = Array.isArray(b?.prodotti) ? b.prodotti : [];
  if (raw.length > 8 || raw.some((x: unknown) => typeof x !== "string" || !ids.has(x))) return { errore: "Scelta non valida." };
  const products = [...new Set(raw as string[])];
  if (!products.length && message.length < 10) return { errore: "Scegli che cosa ti serve o raccontalo in due righe." };
  if (b?.consenso !== true) return { errore: "Serve il tuo consenso per poterti rispondere." };
  const wants = b?.chiamata === true && cfg.chiamate && !isIg;
  const slots: { giorno: string; fascia: string }[] = [];
  if (wants) {
    const max = new Date(Date.parse(today + "T12:00:00Z") + 60 * 864e5).toISOString().slice(0, 10);
    const list = Array.isArray(b?.fasce) ? b.fasce : [];
    if (list.length > 2) return { errore: "Al massimo due proposte di orario." };
    for (const f of list) {
      const giorno = String(f?.giorno ?? ""), fascia = String(f?.fascia ?? "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(giorno) || Number.isNaN(Date.parse(giorno + "T12:00:00Z")) || giorno < today || giorno > max || !FASCE.includes(fascia)) return { errore: "Giorno o orario non valido." };
      slots.push({ giorno, fascia });
    }
  }
  return { row: { name, business: business || null, contact, products, message: message || null, wants_call: wants, slots } };
}

export default async function handler(req: VercelRequest, res: VercelResponse, inject?: { db?: Db }) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return res.status(405).json({ errore: "metodo" }); }
  if (!ready()) return res.status(503).json({ errore: "non_attiva" });
  const db = inject?.db ?? service();
  const { data: st, error } = await db.from("settings").select("value").eq("key", "landing").maybeSingle();
  if (error) return res.status(503).json({ errore: "non_attiva" });
  const cfg = publicConfig(st?.value);
  if (req.method === "GET") { res.setHeader("Cache-Control", "public, max-age=60"); return res.status(200).json(cfg); }
  if (!cfg.attiva) return res.status(503).json({ errore: "non_attiva" });

  let b: any;
  try { b = readBody(req); } catch { return res.status(400).json({ errore: "Richiesta non leggibile." }); }
  // Trappole per i programmi automatici: un campo che le persone non vedono e un invio troppo veloce. Si risponde «ok» senza salvare niente.
  if (s(b?.sito, 200) !== "" || (typeof b?.ms === "number" && b.ms < 2500)) return res.status(200).json({ ok: true });
  const { row, errore } = cleanRequest(b, cfg);
  if (!row) return res.status(400).json({ errore });
  const who = visitor(req, "landing");
  const [a, t] = await Promise.all([db.rpc("rate_hit", { p_key: "req:" + who, p_max: PER_VISITOR }), db.rpc("rate_hit", { p_key: "req:tot", p_max: PER_DAY })]);
  if (a.error || t.error) return res.status(503).json({ errore: "non_attiva" });
  if (!a.data || !t.data) return res.status(429).json({ errore: "Hai già mandato diverse richieste oggi. Scrivimi su Instagram." });
  const { data: saved, error: e2 } = await db.from("requests").insert(row).select("id").single();
  if (e2 || !saved) return res.status(503).json({ errore: "Non sono riuscito a salvare la richiesta. Riprova tra poco." });
  try {
    // La notifica dice subito che cosa serve e quando propone la chiamata.
    const nomi = cfg.prodotti.filter((p: { id: string }) => row.products.includes(p.id)).map((p: { nome: string }) => p.nome).join(", ");
    const ore: Record<string, string> = { mattina: "mattina 9–12", pranzo: "pranzo 12–14", pomeriggio: "pomeriggio 14–18", sera: "sera 18–21" };
    const quando = row.slots[0] ? ` Chiamata: ${row.slots[0].giorno.split("-").reverse().slice(0, 2).join("/")} ${ore[row.slots[0].fascia] ?? ""}.` : "";
    const sent = await notifyAdmins(db, { title: `Richiesta: ${row.name}`.slice(0, 60), body: `${nomi || "Da capire insieme"}.${quando}`.slice(0, 160), url: "./#/richieste", tag: "richiesta" }, ["admin", "collab"]);
    if (sent) await db.from("requests").update({ notified: true }).eq("id", saved.id);
  } catch { /* la richiesta è salvata: l'avviso parte con il promemoria orario */ }
  try {
    // Riassunto su WhatsApp a chi ha collegato il numero in REGIA.
    const prodotti = cfg.prodotti.filter((p: { id: string }) => row.products.includes(p.id)).map((p: { nome: string }) => p.nome);
    const dati = { name: row.name, business: row.business, contact: row.contact, prodotti, message: row.message, slots: row.slots };
    // A Gabriel il riassunto veloce, a chi collabora la richiesta completa.
    await sendWhatsApp(db, { admin: await riassunto(dati), collab: completa(dati) });
  } catch { /* WhatsApp non blocca la richiesta */ }
  return res.status(200).json({ ok: true });
}
