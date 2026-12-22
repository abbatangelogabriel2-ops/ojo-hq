// Pagina pubblica dell'agente di un'attività: una chat. Si apre da link, da QR o dentro il sito del cliente.
// Mostra solo testo: niente di quello che arriva dal server viene eseguito.
import { useEffect, useState } from "react";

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

  useEffect(() => {
    if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) { setStato("spento"); return; }
    fetch("/api/agente?a=" + encodeURIComponent(slug))
      .then(async (r) => { const j = r.ok ? await r.json() : null; if (!j || typeof j.nome !== "string" || !j.nome) throw new Error("spento"); setInfo(j); setStato("ok"); document.title = j.nome; })
      .catch(() => setStato("spento"));
  }, [slug]);
  useEffect(() => { if (msgs.length) window.scrollTo({ top: document.documentElement.scrollHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [msgs, scrive]);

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

  const guscio = "ch" + (embed ? " dentro" : "");
  if (stato === "carico") return <div className={guscio}><p className="small mute">Un momento…</p></div>;
  if (stato === "spento" || !info) return <div className={guscio}><div className="ch-chi"><span className="sigla" aria-hidden="true">?</span><div><b>Questo assistente non è attivo</b><span>Contatta direttamente l'attività.</span></div></div></div>;

  const c = info.contatto;
  // Il colore è quello dell'attività; senza, resta la carta chiara.
  const tinta = info.colore ? ({ "--tinta": info.colore, "--su-tinta": ink(info.colore) } as React.CSSProperties) : undefined, col = info.colore ? " colore" : "";
  const p = info.nome.replace(/[^\p{L}\p{N} ]/gu, "").trim().split(/\s+/).filter(Boolean);
  const sigla = ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : p[0]?.[1] ?? "")).toUpperCase();
  return (
    <div className={guscio} style={tinta}>
      <div className="ch-chi"><span className={"sigla" + col} aria-hidden="true">{sigla}</span><div><b>{info.nome}</b><span>Assistente virtuale: è un'intelligenza artificiale e può sbagliare. Per le conferme vale la risposta dell'attività.</span></div></div>
      <div className="ch-msgs" aria-live="polite">
        {info.saluto && <div className="ch-b lui">{info.saluto}</div>}
        {msgs.map((m, i) => <div key={i} className={m.role === "user" ? "ch-b tu" + col : "ch-b lui"}>{m.content}</div>)}
        {scrive && <div className="ch-scrive" aria-label="Sta scrivendo"><i /><i /><i /></div>}
      </div>
      <div className="ch-giu">
        {msgs.length === 0 && info.suggerimenti.length > 0 && <div className="chips">{info.suggerimenti.map((d) => <button key={d} type="button" className="chip" onClick={() => invia(d)}>{d}</button>)}</div>}
        <form className="ch-form" onSubmit={(e) => { e.preventDefault(); invia(testo); }}>
          <input className="input" placeholder={fine ? "Per oggi è tutto" : "Scrivi la tua domanda"} maxLength={600} disabled={fine} value={testo} onChange={(e) => setTesto(e.target.value)} aria-label="Messaggio" enterKeyHint="send" />
          <button type="submit" className={col.trim() || undefined} aria-label="Invia" disabled={scrive || fine || !testo.trim()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V6M6 11.5L12 5.5l6 6" /></svg></button>
        </form>
      </div>
      {(c.telefono || c.whatsapp || c.email || web(c.sito)) && (
        <div className="ch-vie">
          {c.telefono && <a className="btn sm" href={tel(c.telefono)}>Chiama</a>}
          {c.whatsapp && <a className="btn sm" href={wa(c.whatsapp)} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
          {c.email && <a className="btn sm" href={mail(c.email)}>Email</a>}
          {web(c.sito) && <a className="btn sm" href={web(c.sito)} target="_blank" rel="noopener noreferrer">Sito</a>}
        </div>
      )}
      <p className="ch-avviso">
        Non scrivere dati delicati. I messaggi sono elaborati da un servizio di intelligenza artificiale; se chiedi di essere ricontattato, nome e contatto vengono passati all'attività.
        {info.privacy && web(info.privacy) && <> <a href={web(info.privacy)} target="_blank" rel="noopener noreferrer">Informativa privacy</a>.</>}
      </p>
    </div>
  );
}
