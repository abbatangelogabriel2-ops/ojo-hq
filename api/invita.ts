// Invita un collaboratore: salva l'invito e crea subito il suo account con una password provvisoria.
// Con «togli» gli toglie l'accesso davvero: il database smette di rispondergli subito, anche se ha ancora l'app aperta.
// Lo può fare solo l'admin. Non parte nessuna email: la password la consegna l'admin di persona.
import type { VercelRequest, VercelResponse } from "./_vercel.js";
import { randomBytes } from "node:crypto";
import { readBody, service, supaUrl } from "./_ai.js";

type Db = ReturnType<typeof service>;
const EMAIL = /^[^\s@<>()"',;]+@[^\s@<>()"',;]+\.[a-z]{2,}$/i;
const ready = () => Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY && supaUrl());

export default async function handler(req: VercelRequest, res: VercelResponse, inject?: { db?: Db }) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ errore: "metodo" }); }
  if (!ready()) return res.status(503).json({ errore: "non_attiva" });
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
  const email = String(body?.email ?? "").trim().toLowerCase().slice(0, 254);
  if (!EMAIL.test(email)) return res.status(400).json({ errore: "email" });
  const nome = String(body?.nome ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40);
  const trova = async () => ((await db.auth.admin.listUsers({ page: 1, perPage: 200 })).data?.users ?? []).find((x) => String(x.email ?? "").toLowerCase() === email);

  // Solo il nome: non tocca account né password.
  if (body?.soloNome === true) {
    if (nome.length < 2) return res.status(400).json({ errore: "nome" });
    const user = await trova();
    if (!user) return res.status(404).json({ errore: "senza_account" });
    const up = await db.from("profiles").update({ name: nome }).eq("id", user.id);
    if (up.error) return res.status(503).json({ errore: "archivio" });
    return res.status(200).json({ ok: true });
  }

  // Togliere l'accesso: via l'invito, il ruolo torna «in attesa» (non vede più niente), via notifiche e WhatsApp.
  if (body?.togli === true) {
    const user = await trova();
    if (user) {
      const { data: prof } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (prof?.role === "admin") return res.status(400).json({ errore: "admin" });
      const giu = await db.from("profiles").update({ role: "in_attesa" }).eq("id", user.id);
      if (giu.error) return res.status(503).json({ errore: "archivio" });
      await db.from("push_subscriptions").delete().eq("user_id", user.id);
      await db.from("server_secrets").delete().eq("key", "callmebot:" + user.id);
    }
    const via = await db.from("invites").delete().eq("email", email);
    if (via.error) return res.status(503).json({ errore: "archivio" });
    return res.status(200).json({ ok: true, tolto: Boolean(user) });
  }

  const inv = await db.from("invites").upsert({ email });
  if (inv.error) return res.status(503).json({ errore: "archivio" });
  const password = randomBytes(9).toString("base64url");
  const made = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: nome ? { name: nome } : undefined });
  if (made.error) {
    // L'account c'è già: gli si dà una password nuova e, se era «in attesa», diventa collaboratore. Mai toccare un admin.
    const esiste = /already|registered|exists/i.test(String(made.error.message ?? ""));
    if (!esiste) return res.status(503).json({ errore: "account" });
    const user = await trova();
    if (!user) return res.status(200).json({ ok: true, esiste: true });
    const { data: prof } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (prof?.role === "admin") return res.status(400).json({ errore: "admin" });
    const upd = await db.auth.admin.updateUserById(user.id, { password, email_confirm: true });
    if (upd.error) return res.status(503).json({ errore: "account" });
    if (!prof) await db.from("profiles").insert({ id: user.id, name: nome || email.split("@")[0].slice(0, 80), role: "collab" });
    else {
      await db.from("profiles").update({ role: "collab" }).eq("id", user.id).eq("role", "in_attesa");
      if (nome) await db.from("profiles").update({ name: nome }).eq("id", user.id);
    }
    return res.status(200).json({ ok: true, password, nuova: true });
  }
  return res.status(200).json({ ok: true, password });
}
