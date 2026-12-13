// Chat con l'assistente dei collaboratori. La conversazione resta solo in questa schermata.
import { useEffect, useRef, useState } from "react";
import { supabase } from "../shared/db";
import { go, Sheet } from "../shared/kit";

type M = { role: "user" | "assistant"; content: string };
const SPUNTI = ["Che cosa faccio quando arriva una richiesta?", "Come mi presento a un'attività che non ci conosce?", "Un cliente mi chiede il prezzo: cosa rispondo?", "Chi è Gabriel e che cosa fa?"];

export function Assistente({ admin, inSheet = false }: { admin: boolean; inSheet?: boolean }) {
  const [msgs, setMsgs] = useState<M[]>([]);
  const [chat, setChat] = useState(() => crypto.randomUUID());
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
      const r = await fetch("/api/assistente", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + (data.session?.access_token ?? "") }, body: JSON.stringify({ chat, messaggi: nuovi }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.testo) { setErrore(typeof j.errore === "string" && j.errore.length > 12 ? j.errore : "L'assistente non risponde adesso: riprova tra poco."); setMsgs(nuovi.slice(0, -1)); setTesto(d); }
      else setMsgs([...nuovi, { role: "assistant", content: String(j.testo) }]);
    } catch { setErrore("Controlla la connessione e riprova."); setMsgs(nuovi.slice(0, -1)); setTesto(d); }
    setBusy(false);
  };

  return (
    <>
      {!inSheet && <div className="top"><button className="btn sm" onClick={() => go(admin ? "/altro" : "/corsi")}>‹ {admin ? "Altro" : "Corsi"}</button>{msgs.length > 0 && <button className="btn sm" onClick={() => { setMsgs([]); setErrore(""); setChat(crypto.randomUUID()); }}>Nuova</button>}</div>}
      {!inSheet && <div className="brand">Chiedi</div>}
      {inSheet && msgs.length > 0 && <div style={{ display: "flex", justifyContent: "flex-end", marginTop: -40, marginBottom: 12 }}><button className="btn sm" onClick={() => { setMsgs([]); setErrore(""); setChat(crypto.randomUUID()); }}>Nuova</button></div>}
      <p className="small mute">Fai qualsiasi domanda su come lavoriamo, su REGIA o sui corsi. Per prezzi, date e clienti precisi decide sempre Gabriel. Domande e risposte le rilegge anche Gabriel, per controllare che siano giuste.</p>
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
        <form onSubmit={(e) => { e.preventDefault(); manda(); }} className="flex" style={{ gap: 8, position: "sticky", bottom: inSheet ? -20 : 92, marginTop: 14, background: inSheet ? "var(--s2)" : "var(--bg)", padding: inSheet ? "8px 0 14px" : "8px 0 0" }}>
          <textarea className="input grow" rows={2} maxLength={1500} placeholder="Scrivi la tua domanda…" value={testo} onChange={(e) => setTesto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); manda(); } }} style={{ resize: "none" }} />
          <button className="btn primary" disabled={busy || !testo.trim()}>Invia</button>
        </form>
      )}
      {!inSheet && <div style={{ height: 110 }} />}
    </>
  );
}

const IconaChat = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /><path d="M8.5 10h.01M12 10h.01M15.5 10h.01" strokeWidth="2.6" /></svg>
);

/** La bolla nell'angolo: un tocco e si apre la chat, da qualsiasi schermata. */
export function Bolla({ admin }: { admin: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="bolla" aria-label="Chiedi all'assistente" onClick={() => setOpen(true)}><IconaChat /></button>
      {open && (
        <Sheet title="Chiedi" onClose={() => setOpen(false)}>
          <div style={{ minHeight: "62dvh", display: "flex", flexDirection: "column" }}><Assistente admin={admin} inSheet /></div>
        </Sheet>
      )}
    </>
  );
}

/** Per l'admin: tutte le domande fatte all'assistente e le risposte date, raggruppate per chat. */
export function Registro() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { supabase?.from("assistant_log").select("id, convo, name, question, answer, created_at").order("created_at", { ascending: false }).limit(300).then(({ data, error }) => { if (error) setErr(true); else setRows(data ?? []); }); }, []);
  const chats: { convo: string; name: string; at: string; items: any[] }[] = [];
  for (const r of rows ?? []) { let c = chats.find((x) => x.convo === r.convo); if (!c) chats.push((c = { convo: r.convo, name: r.name || "Collaboratore", at: r.created_at, items: [] })); c.items.unshift(r); }
  const quando = (d: string) => new Date(d).toLocaleString("it-IT", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <div className="top"><button className="btn sm" onClick={() => go("/altro")}>‹ Altro</button></div>
      <div className="brand">Registro</div>
      <p className="small mute">Ogni domanda fatta all'assistente e la risposta data. Se una risposta è sbagliata, dimmelo e correggo quello che l'assistente sa.</p>
      {err && <p className="small" style={{ color: "var(--amber)" }}>Il registro non c'è ancora: va incollato il file SQL in Supabase.</p>}
      <div className="rows mt">
        {chats.map((c) => (
          <button key={c.convo} className="row" onClick={() => setOpen(open === c.convo ? null : c.convo)} style={{ display: "block", textAlign: "left" }}>
            <div className="title">{c.name}: {c.items[0].question.slice(0, 70)}</div>
            <div className="sub">{quando(c.at)}, {c.items.length} {c.items.length === 1 ? "domanda" : "domande"}</div>
            {open === c.convo && c.items.map((r) => (
              <div key={r.id} style={{ marginTop: 12 }}>
                <div className="small" style={{ fontWeight: 600, whiteSpace: "pre-wrap" }}>D: {r.question}</div>
                <div className="small mute" style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>R: {r.answer}</div>
              </div>
            ))}
          </button>
        ))}
        {rows && rows.length === 0 && <p className="empty">Ancora nessuna domanda.</p>}
      </div>
      <div style={{ height: 76 }} />
    </>
  );
}
