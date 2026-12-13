import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { seed } from "./seed";

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const DEMO = !URL || !KEY;
export const supabase: SupabaseClient | null = DEMO ? null : createClient(URL!, KEY!, {
  // Senza il blocco tra schede del browser: su alcuni telefoni resta appeso e l'app non parte mai.
  auth: { persistSession: true, autoRefreshToken: true, lock: async (_n: string, _t: number, fn: () => Promise<any>) => fn() },
});

export type Row = Record<string, any> & { id?: string };
type Filter = [string, "eq" | "gte" | "lte" | "neq", any];
export interface ListOpts { order?: string; asc?: boolean; filters?: Filter[]; limit?: number }

// ───── Modalità anteprima: tutto in localStorage ─────
const LS = "ojo-demo-v1";
function load(): Record<string, Row[]> {
  try {
    const s = localStorage.getItem(LS);
    if (s) return JSON.parse(s);
  } catch { /* storage non disponibile */ }
  const d = seed();
  save(d);
  return d;
}
function save(d: Record<string, Row[]>) {
  try { localStorage.setItem(LS, JSON.stringify(d)); } catch { /* ignore */ }
}
let mem: Record<string, Row[]> | null = null;
const store = () => (mem ??= load());
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));

function match(r: Row, f: Filter[]) {
  return f.every(([k, op, v]) =>
    op === "eq" ? r[k] === v : op === "neq" ? r[k] !== v : op === "gte" ? r[k] >= v : r[k] <= v);
}

const listeners = new Set<() => void>();
export const onChange = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((f) => f());
/** Fa rileggere i dati alle pagine aperte (dopo una modifica fatta dal server). */
export const refresh = () => emit();

export const db = {
  async list<T = Row>(table: string, o: ListOpts = {}): Promise<T[]> {
    if (supabase) {
      let q: any = supabase.from(table).select("*");
      for (const [k, op, v] of o.filters ?? []) q = q[op](k, v);
      if (o.order) q = q.order(o.order, { ascending: o.asc ?? false });
      if (o.limit) q = q.limit(o.limit);
      const { data, error } = await q;
      if (error) throw error;
      return data as T[];
    }
    let rows = (store()[table] ?? []).filter((r) => match(r, o.filters ?? []));
    if (o.order) {
      const k = o.order, s = o.asc ? 1 : -1;
      rows = [...rows].sort((a, b) => (a[k] > b[k] ? s : a[k] < b[k] ? -s : 0));
    }
    return (o.limit ? rows.slice(0, o.limit) : rows) as T[];
  },
  async get<T = Row>(table: string, id: string): Promise<T | null> {
    if (supabase) {
      const { data } = await supabase.from(table).select("*").eq("id", id).maybeSingle();
      return data as T;
    }
    return ((store()[table] ?? []).find((r) => r.id === id) ?? null) as T;
  },
  async insert(table: string, row: Row): Promise<Row> {
    if (supabase) {
      const { data, error } = await supabase.from(table).insert(row).select().single();
      if (error) throw error;
      emit();
      return data;
    }
    const r = { id: uid(), created_at: new Date().toISOString(), ...row };
    (store()[table] ??= []).push(r);
    save(store()); emit();
    return r;
  },
  async update(table: string, id: string, patch: Row) {
    if (supabase) {
      const { error } = await supabase.from(table).update(patch).eq("id", id);
      if (error) throw error;
    } else {
      const r = (store()[table] ?? []).find((x) => x.id === id);
      if (r) Object.assign(r, patch, table === "clients" ? { updated_at: new Date().toISOString() } : {});
      save(store());
    }
    emit();
  },
  async remove(table: string, id: string) {
    if (supabase) {
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) throw error;
    } else {
      store()[table] = (store()[table] ?? []).filter((x) => x.id !== id);
      save(store());
    }
    emit();
  },
  /** Valori salvati per chiave (tabella settings): parametri della Rotta, spunte del piano. */
  async getSetting<T = any>(key: string, fallback: T): Promise<T> {
    if (supabase) {
      const { data } = await supabase.from("settings").select("value").eq("key", key).maybeSingle();
      return (data?.value as T) ?? fallback;
    }
    const r = (store().settings ?? []).find((x) => x.key === key);
    return (r?.value as T) ?? fallback;
  },
  async setSetting(key: string, value: any) {
    if (supabase) {
      const { error } = await supabase.from("settings").upsert({ key, value });
      if (error) throw error;
    } else {
      const rows = (store().settings ??= []);
      const r = rows.find((x) => x.key === key);
      if (r) r.value = value; else rows.push({ key, value });
      save(store());
    }
    emit();
  },
  resetDemo() { try { localStorage.removeItem(LS); } catch { /* */ } mem = null; emit(); },
};

// L'id si legge dalla sessione salvata sul telefono (nessuna attesa di rete). Il ruolo e il nome si
// ricordano sul telefono: l'app si apre subito e si aggiornano in sottofondo. Decide comunque l'archivio:
// un ruolo ricordato male mostra al massimo un pulsante in più, mai dati che l'archivio non concede.
type Role = "admin" | "collab" | "in_attesa";
const MEMO = "regia-profilo:";
const withTimeout = <T,>(p: PromiseLike<T>, ms: number) => Promise.race([Promise.resolve(p), new Promise<never>((_, r) => setTimeout(() => r(new Error("tempo scaduto")), ms))]);
async function myId(): Promise<string> {
  if (!supabase) return "";
  const { data } = await withTimeout(supabase.auth.getSession(), 6000);
  return data.session?.user?.id ?? "";
}
export function rememberedProfile(): { role?: Role; name?: string } {
  try { const k = Object.keys(localStorage).find((x) => x.startsWith(MEMO)); return k ? JSON.parse(localStorage.getItem(k) || "{}") : {}; } catch { return {}; }
}
async function profile(): Promise<{ role: Role; name: string } | null> {
  const id = await myId();
  if (!id) return null;
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const { data, error } = await withTimeout(supabase!.from("profiles").select("role, name").eq("id", id).maybeSingle(), 7000);
      if (error) throw error;
      const role: Role = data?.role === "admin" || data?.role === "collab" ? data.role : "in_attesa";
      const out = { role, name: String(data?.name ?? "").trim().split(/\s+/)[0].slice(0, 30) };
      try { for (const k of Object.keys(localStorage)) if (k.startsWith(MEMO)) localStorage.removeItem(k); localStorage.setItem(MEMO + id, JSON.stringify(out)); } catch { /* */ }
      return out;
    } catch (e) { last = e; await new Promise((r) => setTimeout(r, 600 * (i + 1))); }
  }
  throw last;
}
export function forgetProfile() { try { for (const k of Object.keys(localStorage)) if (k.startsWith(MEMO)) localStorage.removeItem(k); } catch { /* */ } }
/** Il nome scritto nel proprio profilo (per il saluto). Vuoto se non c'è. */
export async function myName(): Promise<string> {
  if (!supabase) return "";
  const r = rememberedProfile().name;
  try { return (await profile())?.name ?? ""; } catch { return r ?? ""; }
}

// ───── Accesso ─────
export async function currentRole(): Promise<Role | null> {
  if (!supabase) return "admin";
  const p = await profile();
  return p ? p.role : null;
}
