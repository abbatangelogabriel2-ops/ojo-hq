// Notifica sul telefono dell'admin (REGIA). Senza le chiavi VAPID su Vercel non fa niente: ci pensa il promemoria orario.
import webpush from "web-push";
import type { Db } from "./_ai.js";

export async function notifyAdmins(db: Db, msg: { title: string; body: string; url: string; tag: string }, roles: string[] = ["admin"]) {
  const pub = process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return 0;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", pub, priv);
  const [{ data: subs }, { data: admins }] = await Promise.all([
    db.from("push_subscriptions").select("endpoint, subscription, user_id").eq("app", "regia").limit(20),
    db.from("profiles").select("id").in("role", roles),
  ]);
  const ok = new Set((admins ?? []).map((a: any) => a.id));
  let sent = 0;
  await Promise.all((subs ?? []).filter((s: any) => ok.has(s.user_id)).map(async (s: any) => {
    try { await webpush.sendNotification(s.subscription, JSON.stringify(msg), { TTL: 3600, timeout: 8000 }); sent++; }
    catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint); }
  }));
  return sent;
}
