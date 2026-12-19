// La chiave di Claude incollata da Gabriel in REGIA. Solo l'admin. La chiave non torna mai indietro:
// GET dice solo se c'è e quando è stata messa; POST la prova su Anthropic e poi la salva; DELETE la toglie.
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { forgetAnthropicKey, readBody, service, supaUrl } from "./_ai.js";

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
  const { data: p } = await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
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
