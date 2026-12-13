// Notifica ai collaboratori (per esempio: «ci sono corsi nuovi»). La manda solo l'admin.
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { readBody, service, supaUrl } from "./_ai.js";
import { notifyAdmins } from "./_push.js";

type Db = ReturnType<typeof service>;
const pulisci = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export default async function handler(req: VercelRequest, res: VercelResponse, inject?: { db?: Db }) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ errore: "metodo" }); }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !supaUrl()) return res.status(503).json({ errore: "non_attiva" });
  const chiavi = Boolean((process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY) && process.env.VAPID_PRIVATE_KEY);
  const auth = String(req.headers.authorization ?? "");
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || token.length > 4000) return res.status(401).json({ errore: "accesso" });
  const db = inject?.db ?? service();
  const { data: u, error } = await db.auth.getUser(token);
  if (error || !u?.user) return res.status(401).json({ errore: "accesso" });
  const { data: p } = await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
  if (p?.role !== "admin") return res.status(403).json({ errore: "solo_admin" });
  let body: any;
  try { body = readBody(req); } catch { return res.status(400).json({ errore: "richiesta" }); }
  const title = pulisci(body?.titolo, 60), testo = pulisci(body?.testo, 160);
  if (title.length < 3) return res.status(400).json({ errore: "titolo" });
  if (!chiavi) return res.status(200).json({ ok: false, chiavi: false, inviate: 0 });
  const inviate = await notifyAdmins(db, { title, body: testo, url: "./#/corsi", tag: "corsi" }, ["collab"]);
  return res.status(200).json({ ok: true, chiavi: true, inviate });
}
