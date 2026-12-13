// Chat con l'assistente dei collaboratori. La conversazione resta solo in questa schermata.
import { useEffect, useRef, useState } from "react";
import { supabase } from "../shared/db";
import { go } from "../shared/kit";

type M = { role: "user" | "assistant"; content: string };
const SPUNTI = ["Che cosa faccio quando arriva una richiesta?", "Come mi presento a un'attività che non ci conosce?", "Un cliente mi chiede il prezzo: cosa rispondo?", "Chi è Gabriel e che cosa fa?"];

export function Assistente({ admin }: { admin: boolean }) {
  const [msgs, setMsgs] = useState<M[]>([]);
  const [testo, setTesto] = useState("");
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState("");
  const [attiva, setAttiva] = useState<boolean | null>(null);
  const fine = useRef<HTMLDivElement>(null);
  useEffect(() => { fetch("/api/assistente").then((r) => r.json()).then((j) => setAttiva(j?.attiva === true)).catch(() => setAttiva(false)); }, []);
  useEffect(() => { fine.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, busy]);

  const manda = async (q?: string) => {
    const d = (q ?? testo).trim();
    if (!d || busy) return;
    if (d.length > 1500) return setErrore("Messaggio troppo lungo: accorcialo un po'.");
    const nuovi: M[] = [...msgs, { role: "user", content: d }].slice(-21) as M[];
    while (nuovi.length && nuovi[0].role !== "user") nuovi.shift();
    setMsgs(nuovi); setTesto(""); setErrore(""); setBusy(true);
    try {
      const { data } = await supabase!.auth.getSession();
      const r = await fetch("/api/assistente", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + (data.session?.access_token ?? "") }, body: JSON.stringify({ messaggi: nuovi }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.testo) { setErrore(typeof j.errore === "string" && j.errore.length > 12 ? j.errore : "L'assistente non risponde adesso: riprova tra poco."); setMsgs(nuovi.slice(0, -1)); setTesto(d); }
      else setMsgs([...nuovi, { role: "assistant", content: String(j.testo) }]);
    } catch { setErrore("Controlla la connessione e riprova."); setMsgs(nuovi.slice(0, -1)); setTesto(d); }
    setBusy(false);
  };

  return (
    <>
      <div className="top"><button className="btn sm" onClick={() => go(admin ? "/altro" : "/corsi")}>‹ {admin ? "Altro" : "Corsi"}</button>{msgs.length > 0 && <button className="btn sm" onClick={() => { setMsgs([]); setErrore(""); }}>Nuova</button>}</div>
      <div className="brand">Chiedi</div>
      <p className="small mute">Fai qualsiasi domanda su come lavoriamo, su REGIA o sui corsi. Per prezzi, date e clienti precisi decide sempre Gabriel.</p>
      {attiva === false && <div className="card mt"><div className="small">L'assistente non è ancora acceso. {admin ? "Manca la chiave Anthropic su Vercel." : "Lo sta attivando Gabriel."}</div></div>}
      {attiva && msgs.length === 0 && (
        <div className="chips mt" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
          {SPUNTI.map((s) => <button key={s} className="chip" style={{ textAlign: "left", whiteSpace: "normal", padding: "12px 14px" }} onClick={() => manda(s)}>{s}</button>)}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }}>
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "" : "card"} style={m.role === "user"
            ? { alignSelf: "flex-end", maxWidth: "85%", background: "var(--s3)", borderRadius: "16px 16px 4px 16px", padding: "10px 14px", whiteSpace: "pre-wrap" }
            : { maxWidth: "92%", margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{m.content}</div>
        ))}
        {busy && <div className="card small mute" style={{ margin: 0, maxWidth: "60%" }}>Sto scrivendo…</div>}
        {errore && <p className="small" style={{ color: "var(--amber)" }}>{errore}</p>}
        <div ref={fine} />
      </div>
      {attiva && (
        <form onSubmit={(e) => { e.preventDefault(); manda(); }} className="flex" style={{ gap: 8, position: "sticky", bottom: 92, marginTop: 14, background: "var(--bg)", paddingTop: 8 }}>
          <textarea className="input grow" rows={2} maxLength={1500} placeholder="Scrivi la tua domanda…" value={testo} onChange={(e) => setTesto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); manda(); } }} style={{ resize: "none" }} />
          <button className="btn primary" disabled={busy || !testo.trim()}>Invia</button>
        </form>
      )}
      <div style={{ height: 110 }} />
    </>
  );
}
