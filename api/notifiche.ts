// Notifiche.
// GET  → la chiave pubblica per iscrivere il telefono o il computer (è pubblica per natura).
// POST → con l'accesso di REGIA: manda una notifica di prova a chi la chiede, su tutti i suoi dispositivi.
import type { VercelRequest, VercelResponse } from "./_vercel.js";
import { service, supaUrl } from "./_ai.js";
import { sendPush, vapidKeys } from "./_push.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !supaUrl()) return res.status(503).json({ errore: "non_attiva" });
  const db = service();
  if (req.method === "GET") {
    const k = await vapidKeys(db);
    if (!k) return res.status(503).json({ errore: "chiavi" });
    return res.status(200).json({ chiave: k.pub });
  }
  if (req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return res.status(405).json({ errore: "metodo" }); }
  const auth = String(req.headers.authorization ?? "");
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || token.length > 4000) return res.status(401).json({ errore: "accesso" });
  const { data: u, error } = await db.auth.getUser(token);
  if (error || !u?.user) return res.status(401).json({ errore: "accesso" });
  const { data: p } = await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
  if (p?.role !== "admin" && p?.role !== "collab") return res.status(403).json({ errore: "accesso" });
  const inviate = await sendPush(db, { title: "REGIA: notifiche attive", body: "Se leggi questo messaggio, le notifiche arrivano su questo dispositivo.", url: "./#/", tag: "prova" }, { userIds: [u.user.id] });
  return res.status(200).json({ ok: true, inviate });
}
