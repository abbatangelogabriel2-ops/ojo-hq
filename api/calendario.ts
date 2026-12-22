// Calendario di REGIA da abbonare sul telefono (formato .ics). Si apre solo con la chiave lunga creata in REGIA.
import type { VercelRequest, VercelResponse } from "./_vercel.js";
import { createHash, timingSafeEqual } from "node:crypto";
import { type Db, service, supaUrl } from "./_ai.js";

const sha = (x: string) => createHash("sha256").update(x).digest();
const esc = (v: unknown) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, 600).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
/** Le righe di un calendario non superano 75 byte: quelle lunghe continuano a capo con uno spazio davanti. */
const fold = (line: string) => {
  const out: string[] = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 74) { let n = Math.min(rest.length, 74); while (Buffer.byteLength(rest.slice(0, n)) > 74) n--; out.push(rest.slice(0, n)); rest = " " + rest.slice(n); }
  out.push(rest);
  return out.join("\r\n");
};

export function ics(events: any[], now = new Date()) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//REGIA//Agenda//IT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:REGIA", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
  for (const e of events) {
    const start = new Date(e.starts_at);
    if (Number.isNaN(start.getTime()) || !/^[0-9a-f-]{8,40}$/i.test(String(e.id))) continue;
    const end = e.ends_at && !Number.isNaN(Date.parse(e.ends_at)) && Date.parse(e.ends_at) > start.getTime() ? new Date(e.ends_at) : new Date(start.getTime() + 30 * 60000);
    lines.push("BEGIN:VEVENT", `UID:${e.id}@regia`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${esc(e.title)}`);
    if (e.place) lines.push(`LOCATION:${esc(e.place)}`);
    if (e.notes) lines.push(`DESCRIPTION:${esc(e.notes)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

export default async function handler(req: VercelRequest, res: VercelResponse, inject?: { db?: Db }) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ errore: "metodo" }); }
  if (!(process.env.SUPABASE_SERVICE_ROLE_KEY && supaUrl())) return res.status(503).json({ errore: "non_attivo" });
  const q = req.query?.k;
  const k = String((Array.isArray(q) ? q[0] : q) ?? "");
  if (k.length < 32 || k.length > 200) return res.status(401).json({ errore: "chiave" });
  const db = inject?.db ?? service();
  const { data } = await db.from("settings").select("value").eq("key", "cal_key").maybeSingle();
  const want = typeof data?.value === "string" ? data.value : "";
  if (want.length < 32 || !timingSafeEqual(sha(k), sha(want))) return res.status(401).json({ errore: "chiave" });
  const { data: ev, error } = await db.from("events").select("id,title,starts_at,ends_at,place,notes")
    .gte("starts_at", new Date(Date.now() - 30 * 864e5).toISOString()).lte("starts_at", new Date(Date.now() + 365 * 864e5).toISOString()).order("starts_at").limit(500);
  if (error) return res.status(503).json({ errore: "non_attivo" });
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  return res.status(200).send(ics(ev ?? []));
}
