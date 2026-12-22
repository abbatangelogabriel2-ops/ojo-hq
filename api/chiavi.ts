// La chiave di Claude incollata da Gabriel in REGIA. Solo l'admin. La chiave non torna mai indietro:
// GET dice solo se c'è e quando è stata messa; POST la prova su Anthropic e poi la salva; DELETE la toglie.
// Con ?tipo=whatsapp: ognuno (admin o collaboratore) collega il proprio WhatsApp via CallMeBot.
import type { VercelRequest, VercelResponse } from "./_vercel.js";
import { forgetAnthropicKey, readBody, service, supaUrl } from "./_ai.js";
import { callmebot } from "./_whatsapp.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "POST", "DELETE"].includes(String(req.method))) { res.setHeader("Allow", "GET, POST, DELETE"); return res.status(405).json({ errore: "metodo" }); }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !supaUrl()) return res.status(503).json({ errore: "non_attiva" });
  const auth = String(req.headers.authorization ?? "");
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || token.length > 4000) return res.status(401).json({ errore: "accesso" });
  const db = service();
  const { data: u, error } = await db.auth.getUser(token);
  if (error || !u?.user) return res.status(401).json({ errore: "accesso" });
  const { data: p } = await db.from("profiles").select("role, name").eq("id", u.user.id).maybeSingle();
  if (String(req.query?.tipo ?? "") === "whatsapp") {
    if (p?.role !== "admin" && p?.role !== "collab") return res.status(403).json({ errore: "accesso" });
    const k = "callmebot:" + u.user.id;
    if (req.method === "GET") {
      const { data } = await db.from("server_secrets").select("value, created_at").eq("key", k).maybeSingle();
      const tel = String((data?.value as any)?.telefono ?? "");
      return res.status(200).json({ collegato: Boolean(data), numero: tel ? "…" + tel.slice(-3) : null, quando: data?.created_at ?? null });
    }
    if (req.method === "DELETE") { await db.from("server_secrets").delete().eq("key", k); return res.status(200).json({ ok: true }); }
    let b: any;
    try { b = readBody(req); } catch { return res.status(400).json({ errore: "richiesta" }); }
    const digits = String(b?.telefono ?? "").replace(/[^\d+]/g, "");
    const telefono = digits.startsWith("+") ? digits : digits.startsWith("00") ? "+" + digits.slice(2) : "+39" + digits;
    const apikey = String(b?.apikey ?? "").trim();
    if (!/^\+\d{8,15}$/.test(telefono)) return res.status(400).json({ errore: "Scrivi il numero WhatsApp, per esempio +39 333 1234567." });
    if (!/^[A-Za-z0-9_-]{4,64}$/.test(apikey)) return res.status(400).json({ errore: "La chiave di CallMeBot è il numero che ti ha mandato il bot su WhatsApp." });
    const nome = String(p?.name ?? "").split(" ")[0] || "ciao";
    const ok = await callmebot({ telefono, apikey }, `✅ REGIA è collegata, ${nome}! Da adesso ti scrivo qui un riassunto veloce di ogni richiesta che arriva dal sito.`);
    if (!ok) return res.status(400).json({ errore: "CallMeBot non ha accettato numero o chiave. Controlla che siano quelli del messaggio del bot e riprova." });
    const { error: e3 } = await db.from("server_secrets").upsert({ key: k, value: { telefono, apikey }, created_at: new Date().toISOString() }, { onConflict: "key" });
    if (e3) return res.status(503).json({ errore: "Non sono riuscito a salvarlo: riprova." });
    return res.status(200).json({ ok: true });
  }
  if (p?.role !== "admin") return res.status(403).json({ errore: "solo_admin" });

  if (req.method === "GET") {
    const { data } = await db.from("server_secrets").select("created_at").eq("key", "anthropic").maybeSingle();
    return res.status(200).json({ vercel: Boolean(process.env.ANTHROPIC_API_KEY), salvata: Boolean(data), quando: data?.created_at ?? null });
  }
  if (req.method === "DELETE") {
    await db.from("server_secrets").delete().eq("key", "anthropic");
    forgetAnthropicKey();
    return res.status(200).json({ ok: true });
  }
  let body: any;
  try { body = readBody(req); } catch { return res.status(400).json({ errore: "richiesta" }); }
  const key = String(body?.chiave ?? "").trim();
  if (!/^sk-ant-[A-Za-z0-9_-]{20,200}$/.test(key)) return res.status(400).json({ errore: "Non sembra una chiave di Claude: deve iniziare con sk-ant-." });
  // Prova la chiave prima di salvarla.
  let prova: Response;
  try {
    prova = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: process.env.ASSISTENTE_MODEL || "claude-haiku-5-5", max_tokens: 5, messages: [{ role: "user", content: "ok" }] }),
      signal: AbortSignal.timeout(20000),
    });
  } catch { return res.status(502).json({ errore: "Anthropic non risponde: riprova tra poco." }); }
  if (prova.status === 401 || prova.status === 403) return res.status(400).json({ errore: "Anthropic dice che la chiave non è valida." });
  if (prova.status === 400) {
    const j: any = await prova.json().catch(() => null);
    if (/credit|billing|balance/i.test(String(j?.error?.message ?? ""))) return res.status(400).json({ errore: "La chiave va, ma sul conto non c'è credito: ricarica su console.anthropic.com → Billing." });
  }
  if (!prova.ok && prova.status !== 429 && prova.status !== 529) return res.status(400).json({ errore: `Anthropic ha risposto ${prova.status}: controlla la chiave e il credito.` });
  const { error: e2 } = await db.from("server_secrets").upsert({ key: "anthropic", value: { key }, created_at: new Date().toISOString() }, { onConflict: "key" });
  if (e2) return res.status(503).json({ errore: "Non sono riuscito a salvarla: riprova." });
  forgetAnthropicKey();
  return res.status(200).json({ ok: true });
}
