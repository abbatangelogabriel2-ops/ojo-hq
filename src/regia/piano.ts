// Il piano (settimane, regole, listino, messaggi pronti, dati di partenza) è privato.
// Non sta nel codice: si importa da un file e vive nel database (settings → "piano_data"),
// dove lo legge solo l'admin. Le spunte si salvano in settings → "piano_done".

export interface Week { id: string; from: string; to: string; title: string; tasks: [string, string][] }
export interface StarterClient {
  name: string; business?: string; stage?: string; monthly_value?: number;
  instagram?: string; next_step?: string; phone?: string; email?: string; notes?: string;
}
export interface PlanData {
  weeks: Week[];
  rules: { yes: string[]; no: string[] };
  offers: { name: string; price: string; what: string }[];
  messages: { title: string; text: string }[];
  starter: { clients: StarterClient[]; recurring: { note: string; amount: number }[] };
}

export const EMPTY_PLAN: PlanData = { weeks: [], rules: { yes: [], no: [] }, offers: [], messages: [], starter: { clients: [], recurring: [] } };
export const MAX_PLAN_BYTES = 300_000;

const STAGES = ["contattato", "preventivo", "chiuso", "attivo", "perso"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9_-]{1,24}$/;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function str(v: unknown, what: string, max: number, required = true): string {
  if (v === undefined || v === null || v === "") { if (required) throw new Error(`Manca: ${what}.`); return ""; }
  if (typeof v !== "string") throw new Error(`${what}: deve essere un testo.`);
  if (v.length > max) throw new Error(`${what}: testo troppo lungo.`);
  return v;
}
function arr(v: unknown, what: string, max: number): unknown[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new Error(`${what}: deve essere un elenco.`);
  if (v.length > max) throw new Error(`${what}: troppe voci.`);
  return v;
}

/** Controlla il file del piano prima di salvarlo: passano solo i campi previsti, con tipo e lunghezza giusti. */
export function parsePlan(raw: unknown): PlanData {
  if (!isObj(raw)) throw new Error("Il file non contiene un piano.");
  const weekIds = new Set<string>(), taskIds = new Set<string>();
  const weeks = arr(raw.weeks, "Settimane", 80).map((w, i) => {
    if (!isObj(w)) throw new Error(`Settimana ${i + 1}: formato sbagliato.`);
    const id = str(w.id, "Sigla della settimana", 24);
    if (!ID.test(id) || weekIds.has(id)) throw new Error(`Settimana ${i + 1}: sigla non valida o doppia.`);
    weekIds.add(id);
    const from = str(w.from, "Data di inizio", 10), to = str(w.to, "Data di fine", 10);
    if (!DATE.test(from) || !DATE.test(to) || from > to) throw new Error(`Settimana ${i + 1}: date sbagliate.`);
    const tasks = arr(w.tasks, "Cose da fare", 40).map((t) => {
      if (!Array.isArray(t) || t.length !== 2) throw new Error(`Settimana ${i + 1}: una voce ha il formato sbagliato.`);
      const tid = str(t[0], "Sigla della voce", 24), text = str(t[1], "Testo della voce", 600);
      if (!ID.test(tid) || taskIds.has(tid)) throw new Error(`Settimana ${i + 1}: sigla «${tid}» non valida o doppia.`);
      taskIds.add(tid);
      return [tid, text] as [string, string];
    });
    return { id, from, to, title: str(w.title, "Titolo della settimana", 80), tasks };
  });
  const rules = isObj(raw.rules) ? raw.rules : {};
  const list = (v: unknown, what: string) => arr(v, what, 30).map((x) => str(x, what, 400));
  const offers = arr(raw.offers, "Listino", 40).map((o) => {
    if (!isObj(o)) throw new Error("Listino: formato sbagliato.");
    return { name: str(o.name, "Nome dell'offerta", 80), price: str(o.price, "Prezzo", 80), what: str(o.what, "Descrizione", 600, false) };
  });
  const messages = arr(raw.messages, "Messaggi", 60).map((m) => {
    if (!isObj(m)) throw new Error("Messaggi: formato sbagliato.");
    return { title: str(m.title, "Titolo del messaggio", 120), text: str(m.text, "Testo del messaggio", 6000) };
  });
  const st = isObj(raw.starter) ? raw.starter : {};
  const clients = arr(st.clients, "Clienti di partenza", 60).map((c) => {
    if (!isObj(c)) throw new Error("Clienti di partenza: formato sbagliato.");
    const out: StarterClient = { name: str(c.name, "Nome del cliente", 120) };
    for (const k of ["business", "instagram", "next_step", "phone", "email", "notes"] as const) {
      const v = str(c[k], "Campo del cliente", 600, false);
      if (v) out[k] = v;
    }
    if (c.stage !== undefined && c.stage !== null) {
      if (typeof c.stage !== "string" || !STAGES.includes(c.stage)) throw new Error(`Cliente ${out.name}: fase non valida.`);
      out.stage = c.stage;
    }
    if (c.monthly_value !== undefined && c.monthly_value !== null) {
      const n = c.monthly_value;
      if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 1e6) throw new Error(`Cliente ${out.name}: valore al mese non valido.`);
      out.monthly_value = n;
    }
    return out;
  });
  const recurring = arr(st.recurring, "Spese fisse di partenza", 60).map((r) => {
    if (!isObj(r)) throw new Error("Spese fisse: formato sbagliato.");
    const amount = r.amount;
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 1e5) throw new Error("Spese fisse: importo non valido.");
    return { note: str(r.note, "Nome della spesa", 80), amount };
  });
  return { weeks, rules: { yes: list(rules.yes, "Regole sì"), no: list(rules.no, "Regole no") }, offers, messages, starter: { clients, recurring } };
}

/** Come parsePlan, ma non lancia errori: se il dato salvato non è valido torna un piano vuoto. */
export function safePlan(raw: unknown): PlanData {
  try { return parsePlan(raw); } catch { return EMPTY_PLAN; }
}
