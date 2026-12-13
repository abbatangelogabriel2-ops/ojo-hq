// Pagina pubblica dell'agente di un'attività: una chat. Si apre da link, da QR o dentro il sito del cliente.
// Mostra solo testo: niente di quello che arriva dal server viene eseguito.
import { useEffect, useRef, useState } from "react";

type Info = { nome: string; saluto: string; suggerimenti: string[]; colore: string; privacy: string; contatto: { telefono: string; whatsapp: string; email: string; sito: string } };
type Msg = { role: "user" | "assistant"; content: string };

const tel = (s: string) => "tel:" + s.replace(/[^\d+]/g, "").slice(0, 20);
const wa = (s: string) => "https://wa.me/" + s.replace(/\D/g, "").slice(0, 20);
const mail = (s: string) => "mailto:" + encodeURIComponent(s.trim().slice(0, 200)).replace(/%40/g, "@");
const web = (s: string) => { try { const u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s); return u.protocol === "https:" || u.protocol === "http:" ? u.href : ""; } catch { return ""; } };
/** Testo scuro sui colori chiari, bianco su quelli scuri. */
const ink = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 > 0.55 ? "#101010" : "#ffffff"; };
/** Gli ultimi messaggi che stanno nei limiti del server, a partire da uno di chi scrive. */
function recent(all: Msg[]) {
  let tot = 0;
  const out: Msg[] = [];
  for (let i = all.length - 1; i >= 0 && out.length < 23; i--) { tot += all[i].content.length; if (tot > 12000) break; out.unshift(all[i]); }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

export default function App() {
  const q = new URLSearchParams(location.search);
  const slug = (q.get("a") ?? "").toLowerCase();
  const embed = q.get("embed") === "1";
  const [info, setInfo] = useState<Info | null>(null);
  const [stato, setStato] = useState<"carico" | "ok" | "spento">("carico");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [testo, setTesto] = useState("");
  const [scrive, setScrive] = useState(false);
  const [fine, setFine] = useState(false);
  const fondo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) { setStato("spento"); return; }
    fetch("/api/agente?a=" + encodeURIComponent(slug))
      .then(async (r) => { const j = r.ok ? await r.json() : null; if (!j || typeof j.nome !== "string" || !j.nome) throw new Error("spento"); setInfo(j); setStato("ok"); document.title = j.nome; })
      .catch(() => setStato("spento"));
  }, [slug]);
  useEffect(() => { if (msgs.length) fondo.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [msgs, scrive]);

  const invia = async (t0: string) => {
    const t = t0.trim().slice(0, 600);
    if (!t || scrive || fine) return;
    const next: Msg[] = [...msgs, { role: "user", content: t }];
    setMsgs(next); setTesto(""); setScrive(true);
    let risposta = "Non sono riuscito a rispondere. Riprova tra poco o contatta direttamente l'attività.";
    try {
      const r = await fetch("/api/agente", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ a: slug, messages: recent(next) }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && typeof j.risposta === "string" && j.risposta) risposta = j.risposta;
      else if (r.status === 429) { risposta = "Per oggi ho finito i messaggi. Puoi contattare direttamente l'attività."; setFine(true); }
    } catch { /* resta il messaggio di errore */ }
    setMsgs([...next, { role: "assistant", content: risposta }]);
    setScrive(false);
  };

  const wrap = { maxWidth: 520, margin: "0 auto", minHeight: "100dvh", display: "flex", flexDirection: "column" as const, padding: embed ? "12px 12px 10px" : "16px 14px calc(14px + env(safe-area-inset-bottom))" };
  if (stato === "carico") return <div style={wrap}><p className="small mute">Un momento…</p></div>;
  if (stato === "spento" || !info) return <div style={wrap}><div className="brand">Assistente</div><p className="mute">Questo assistente non è attivo.</p></div>;

  const accent = info.colore || "#39FF14";
  const c = info.contatto;
  const bolla = (m: Msg) => ({
    alignSelf: m.role === "user" ? "flex-end" as const : "flex-start" as const, maxWidth: "86%", padding: "9px 13px", borderRadius: 16, whiteSpace: "pre-wrap" as const, overflowWrap: "anywhere" as const,
    background: m.role === "user" ? accent : "var(--card)", color: m.role === "user" ? ink(accent) : "inherit", border: m.role === "user" ? "none" : "1px solid var(--line)",
  });
  return (
    <div style={wrap}>
      <div className="brand" style={{ fontSize: embed ? 22 : undefined }}>{info.nome}</div>
      <p className="small mute" style={{ margin: "2px 0 10px" }}>Assistente virtuale: è un'intelligenza artificiale e può sbagliare. Per le conferme vale la risposta dell'attività.</p>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, paddingBottom: 8 }} aria-live="polite">
        {info.saluto && <div style={bolla({ role: "assistant", content: "" })}>{info.saluto}</div>}
        {msgs.map((m, i) => <div key={i} style={bolla(m)}>{m.content}</div>)}
        {scrive && <div className="small mute" style={{ padding: "4px 12px" }}>sta scrivendo…</div>}
        <div ref={fondo} />
      </div>
      {msgs.length === 0 && info.suggerimenti.length > 0 && (
        <div style={{ display: "flex", gap: 8, overflowX: "auto", padding: "6px 0" }}>
          {info.suggerimenti.map((d) => <button key={d} className="chip" onClick={() => invia(d)}>{d}</button>)}
        </div>
      )}
      <form style={{ display: "flex", gap: 8, marginTop: 6 }} onSubmit={(e) => { e.preventDefault(); invia(testo); }}>
        <input className="input" style={{ flex: 1 }} placeholder={fine ? "Per oggi è tutto" : "Scrivi la tua domanda"} maxLength={600} disabled={fine} value={testo} onChange={(e) => setTesto(e.target.value)} aria-label="Messaggio" />
        <button className="btn" type="submit" disabled={scrive || fine} style={{ background: accent, color: ink(accent), borderColor: accent, fontWeight: 600 }}>Invia</button>
      </form>
      {(c.telefono || c.whatsapp || c.email || web(c.sito)) && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          {c.telefono && <a className="btn sm" href={tel(c.telefono)}>Chiama</a>}
          {c.whatsapp && <a className="btn sm" href={wa(c.whatsapp)} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
          {c.email && <a className="btn sm" href={mail(c.email)}>Email</a>}
          {web(c.sito) && <a className="btn sm" href={web(c.sito)} target="_blank" rel="noopener noreferrer">Sito</a>}
        </div>
      )}
      <p className="small mute" style={{ marginTop: 10 }}>
        Non scrivere dati delicati. I messaggi sono elaborati da un servizio di intelligenza artificiale; se chiedi di essere ricontattato, nome e contatto vengono passati all'attività.
        {info.privacy && <> <a href={info.privacy} target="_blank" rel="noopener noreferrer">Informativa privacy</a>.</>}
      </p>
    </div>
  );
}
