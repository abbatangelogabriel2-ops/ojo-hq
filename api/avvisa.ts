// Due cose per chi collabora.
// POST: notifica ai collaboratori (per esempio: «ci sono corsi nuovi»). La manda solo l'admin.
// GET:  i nostri video dei corsi. Non sono file pubblici: stanno nella cartella corsi/ e li dà il server solo a chi è entrato in REGIA.
//       ?permesso=1 (con l'accesso) → un codice che vale qualche ora; ?corso=3&t=<codice> → il video (indirizzo /corsi/3.mp4, vedi vercel.json).
import type { VercelRequest, VercelResponse } from "./_vercel.js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readBody, service, supaUrl } from "./_ai.js";
import { notifyAdmins, vapidKeys } from "./_push.js";

type Db = ReturnType<typeof service>;
const pulisci = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const uno = (v: unknown) => String((Array.isArray(v) ? v[0] : v) ?? "");

// ── il codice per guardare i video: scade da solo e si controlla senza leggere l'archivio ──
const ORE = 6;
const CARTELLA = () => join(process.cwd(), "corsi");
const firma = (scade: number) => createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").update("corsi:" + scade).digest("base64url");
export const nuovoCodice = (adesso = Date.now()) => { const scade = Math.floor(adesso / 1000) + ORE * 3600; return `${scade}.${firma(scade)}`; };
export function codiceValido(t: string, adesso = Date.now()) {
  const m = /^(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(t);
  if (!m || Number(m[1]) * 1000 < adesso) return false;
  return timingSafeEqual(Buffer.from(m[2]), Buffer.from(firma(Number(m[1]))));
}

/** Il video, intero o a pezzi: l'iPhone chiede sempre un pezzo alla volta. */
function video(req: VercelRequest, res: VercelResponse, n: string) {
  let file: Buffer;
  try { file = readFileSync(join(CARTELLA(), n + ".mp4")); } catch { return res.status(404).json({ errore: "non_trovato" }); }
  const tot = file.length, r = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ""));
  let da = 0, a = tot - 1, codice = 200;
  if (r && (r[1] || r[2])) {
    if (r[1]) { da = Number(r[1]); if (r[2]) a = Math.min(a, Number(r[2])); } else da = Math.max(0, tot - Number(r[2]));
    if (da > a) { res.setHeader("Content-Range", `bytes */${tot}`); return res.status(416).end(); }
    codice = 206;
    res.setHeader("Content-Range", `bytes ${da}-${a}/${tot}`);
  }
  res.setHeader("Content-Type", "video/mp4");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Content-Length", String(a - da + 1));
  res.setHeader("Cache-Control", "private, max-age=3600");
  return res.status(codice).send(file.subarray(da, a + 1));
}

export default async function handler(req: VercelRequest, res: VercelResponse, inject?: { db?: Db }) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST" && req.method !== "GET") { res.setHeader("Allow", "GET, POST"); return res.status(405).json({ errore: "metodo" }); }
  const corso = uno(req.query?.corso);
  // «stato» dice solo quanti video ha trovato il server: serve a controllare, anche in anteprima, che siano arrivati con la pubblicazione.
  if (req.method === "GET" && corso === "stato") { let n = 0; try { n = readdirSync(CARTELLA()).filter((f) => f.endsWith(".mp4")).length; } catch { /* zero */ } return res.status(200).json({ video: n }); }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !supaUrl()) return res.status(503).json({ errore: "non_attiva" });
  if (req.method === "GET" && corso) {
    if (!codiceValido(uno(req.query?.t))) return res.status(401).json({ errore: "accesso" });
    return /^\d{1,2}$/.test(corso) ? video(req, res, corso) : res.status(404).json({ errore: "non_trovato" });
  }

  const auth = String(req.headers.authorization ?? "");
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || token.length > 4000) return res.status(401).json({ errore: "accesso" });
  const db = inject?.db ?? service();
  const { data: u, error } = await db.auth.getUser(token);
  if (error || !u?.user) return res.status(401).json({ errore: "accesso" });
  const { data: p } = await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
  if (req.method === "GET") {
    if (p?.role !== "admin" && p?.role !== "collab") return res.status(403).json({ errore: "accesso" });
    return res.status(200).json({ t: nuovoCodice(), ore: ORE });
  }
  if (p?.role !== "admin") return res.status(403).json({ errore: "solo_admin" });
  let body: any;
  try { body = readBody(req); } catch { return res.status(400).json({ errore: "richiesta" }); }
  const title = pulisci(body?.titolo, 60), testo = pulisci(body?.testo, 160);
  if (title.length < 3) return res.status(400).json({ errore: "titolo" });
  const chiavi = Boolean(await vapidKeys(db));
  if (!chiavi) return res.status(200).json({ ok: false, chiavi: false, inviate: 0 });
  const inviate = await notifyAdmins(db, { title, body: testo, url: "./#/corsi", tag: "corsi" }, ["collab"]);
  return res.status(200).json({ ok: true, chiavi: true, inviate });
}
