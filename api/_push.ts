// Notifiche sui telefoni e sui computer (REGIA).
// Le chiavi delle notifiche le crea il server da solo la prima volta e le tiene nel database,
// in una tabella che nessun utente può leggere (server_secrets). Se su Vercel ci sono
// VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY, valgono quelle.
import webpush from "web-push";
import type { Db } from "./_ai.js";

type Keys = { pub: string; priv: string };
let cached: Keys | null = null;

export async function vapidKeys(db: Db): Promise<Keys | null> {
  if (cached) return cached;
  const envPub = process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY, envPriv = process.env.VAPID_PRIVATE_KEY;
  if (envPub && envPriv) return (cached = { pub: envPub, priv: envPriv });
  const read = async () => {
    const { data, error } = await db.from("server_secrets").select("value").eq("key", "vapid").maybeSingle();
    if (error) return null;
    const v = (data?.value ?? null) as Keys | null;
    return v?.pub && v?.priv ? v : null;
  };
  let k = await read();
  if (!k) {
    const g = webpush.generateVAPIDKeys();
    // Se due richieste arrivano insieme, vince la prima: l'altra rilegge quella salvata.
    await db.from("server_secrets").upsert({ key: "vapid", value: { pub: g.publicKey, priv: g.privateKey } }, { onConflict: "key", ignoreDuplicates: true });
    k = await read();
  }
  return k ? (cached = k) : null;
}

export type Msg = { title: string; body: string; url: string; tag: string };

/**
 * Manda una notifica.
 * roles: chi la riceve (["admin"], ["collab"], ["admin","collab"]); userIds: solo queste persone.
 */
export async function sendPush(db: Db, msg: Msg, o: { roles?: string[]; userIds?: string[]; app?: "regia" | "radar" } = {}) {
  const k = await vapidKeys(db);
  if (!k) return 0;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:abbatangelogabriel2@gmail.com", k.pub, k.priv);
  let q = db.from("push_subscriptions").select("endpoint, subscription, user_id").limit(50);
  q = q.eq("app", o.app ?? "regia");
  if (o.userIds) q = q.in("user_id", o.userIds);
  const { data: subs } = await q;
  let allowed: Set<string> | null = null;
  if (o.roles) {
    const { data: ppl } = await db.from("profiles").select("id").in("role", o.roles);
    allowed = new Set((ppl ?? []).map((a: any) => a.id));
  }
  let sent = 0;
  await Promise.all((subs ?? []).filter((s: any) => !allowed || allowed.has(s.user_id)).map(async (s: any) => {
    try { await webpush.sendNotification(s.subscription, JSON.stringify(msg), { TTL: 3600, timeout: 8000 }); sent++; }
    catch (e: any) {
      // Iscrizione scaduta o fatta con chiavi vecchie: si toglie, il telefono si riscrive da solo all'apertura.
      if (e?.statusCode === 404 || e?.statusCode === 410 || e?.statusCode === 403) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
    }
  }));
  return sent;
}

export const notifyAdmins = (db: Db, msg: Msg, roles: string[] = ["admin"]) => sendPush(db, msg, { roles });
