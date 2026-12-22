// Stato del sistema: una pagina sola che dice che cosa è acceso, che cosa manca e dove si sistema (telefono o computer).
// Legge soltanto: chiede al sito e all'archivio se rispondono. Non mostra chiavi e non cambia niente.
import { useEffect, useState } from "react";
import { DEMO, supabase } from "../shared/db";
import { go, toast, useList } from "../shared/kit";

type Voce = { nome: string; ok: boolean | null; testo: string; dove?: "telefono" | "computer"; vai?: string };
const tabella = async (t: string) => { if (!supabase) return null; const { error } = await supabase.from(t).select("id").limit(1); return !error; };
const chiedi = async (u: string) => { try { const r = await fetch(u); return { status: r.status, j: await r.json().catch(() => null) }; } catch { return { status: 0, j: null }; } };

export function Stato() {
  const [voci, setVoci] = useState<Voce[] | null>(null);
  const { rows: settings } = useList("settings");
  const cal = settings.some((s: any) => s.key === "cal_key" && s.value);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const [archivio, richieste, agenti, pagina, squadra] = await Promise.all([tabella("clients"), tabella("requests"), tabella("agent_reports"), chiedi("/api/richiesta?adesso=" + Date.now()), chiedi("/api/squadra")]);
      if (!vivo) return;
      const server = pagina.status === 200 && typeof pagina.j?.attiva === "boolean";
      const push = typeof Notification !== "undefined" && Notification.permission === "granted";
      setVoci([
        DEMO ? { nome: "Archivio dei dati", ok: null, testo: "Stai guardando l'anteprima con dati di esempio." }
          : { nome: "Archivio dei dati", ok: archivio === true, testo: archivio ? "Risponde: i tuoi dati si salvano." : "Non risponde. Controlla la connessione o rientra con il tuo accesso.", dove: archivio ? undefined : "telefono" },
        DEMO ? { nome: "Tabelle nuove", ok: null, testo: "Nell'anteprima non servono." }
          : { nome: "Tabelle nuove (richieste, agenti)", ok: richieste === true && agenti === true, testo: richieste && agenti ? "Ci sono." : "Mancano: va incollato in Supabase il file «incolla-in-supabase».", dove: richieste && agenti ? undefined : "computer" },
        { nome: "Server del sito", ok: server, testo: server ? "Risponde: la pagina può ricevere richieste." : "Chiuso: manca la chiave del server su Vercel. Intanto la pagina funziona via Instagram.", dove: server ? undefined : "computer" },
        { nome: "Pagina per i clienti", ok: pagina.j?.attiva === true, testo: pagina.j?.attiva === true ? "Accesa: le richieste arrivano qui in REGIA." : server ? "Spenta: si accende da Richieste, pulsante «Pagina pubblica». Intanto funziona via Instagram." : "Si accende dopo il server. Intanto funziona via Instagram.", dove: pagina.j?.attiva === true ? undefined : "telefono", vai: "/richieste" },
        { nome: "Squadra di agenti", ok: squadra.j?.attiva === true, testo: squadra.j?.attiva === true ? "Accesa: puoi farle domande." : "Spenta: manca la chiave di Claude. Si incolla qui sotto.", dove: squadra.j?.attiva === true ? undefined : "telefono", vai: "/squadra" },
        { nome: "Notifiche su questo telefono", ok: push, testo: push ? "Attive." : "Non attive su questo dispositivo: si accendono da Impostazioni.", dove: push ? undefined : "telefono", vai: "/altro/impostazioni" },
        { nome: "Calendario", ok: cal, testo: cal ? "Collegamento creato." : "Da creare: Richieste, pulsante «Pagina pubblica», in fondo.", dove: cal ? undefined : "telefono", vai: "/richieste" },
      ]);
    })();
    return () => { vivo = false; };
  }, [cal]);

  const pronte = voci ? voci.filter((v) => v.ok === true).length : 0, contate = voci ? voci.filter((v) => v.ok !== null).length : 0;
  return (
    <>
      <div className="top"><div className="brand">Stato</div><button className="btn sm" onClick={() => go("/altro")}>‹ Altro</button></div>
      <div className="card hl">
        <div className="t-label">Pezzi accesi</div>
        <div className="t-hero" style={{ margin: "8px 0" }}>{voci ? `${pronte} su ${contate}` : "…"}</div>
        <div className="small mute">{!voci ? "Controllo che cosa risponde." : pronte === contate ? "È tutto acceso." : "Qui sotto, per ogni pezzo spento, che cosa fare e da dove."}</div>
      </div>
      <div className="rows mt">
        {(voci ?? []).map((v) => (
          <button key={v.nome} className="row" style={{ alignItems: "flex-start" }} onClick={() => v.vai && go(v.vai)}>
            <span className={"dot" + (v.ok ? " on" : "")} style={{ marginTop: 7, background: v.ok === false ? "var(--amber)" : undefined }} />
            <div className="grow"><div className="title" style={{ whiteSpace: "normal" }}>{v.nome}</div><div className="small mute" style={{ whiteSpace: "normal" }}>{v.testo}</div></div>
            {v.dove && <span className={"pill " + (v.dove === "computer" ? "a" : "")}>{v.dove}</span>}
          </button>
        ))}
      </div>
      <ChiaveClaude />
      <div style={{ height: 76 }} />
    </>
  );
}

/** La chiave di Claude: si incolla qui dal telefono, il server la prova e la tiene. Non si rilegge mai. */
export function ChiaveClaude() {
  const [st, setSt] = useState<{ vercel: boolean; salvata: boolean; quando: string | null } | null>(null);
  const [k, setK] = useState(""); const [busy, setBusy] = useState(false);
  const call = async (method: string, body?: any) => {
    const { data } = await supabase!.auth.getSession();
    const r = await fetch("/api/chiavi", { method, headers: { authorization: "Bearer " + (data.session?.access_token ?? ""), "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    return { ok: r.ok, j: await r.json().catch(() => ({})) as any };
  };
  const carica = () => call("GET").then((r) => r.ok && setSt(r.j));
  useEffect(() => { if (!DEMO && supabase) carica(); }, []);
  if (DEMO || !supabase) return null;
  const accesa = st?.vercel || st?.salvata;
  return (
    <div className="card mt">
      <div className="t-label">Chiave di Claude</div>
      <p className="small mute" style={{ whiteSpace: "normal" }}>
        {st === null ? "Controllo…" : accesa ? `Messa${st.quando ? " il " + new Date(st.quando).toLocaleDateString("it-IT") : ""}: squadra, chatbot e agenti sono accesi. Non si può rileggere: per cambiarla incollane una nuova.` : "Manca. Creala su console.anthropic.com (API Keys → Create Key), copiala e incollala qui sotto. La provo e la tengo io: non si vede più."}
      </p>
      <form onSubmit={async (e) => { e.preventDefault(); if (!k.trim()) return; setBusy(true); const r = await call("POST", { chiave: k.trim() }); setBusy(false); if (r.ok) { setK(""); toast("Chiave provata e salvata"); carica(); } else toast(r.j?.errore || "Non salvata: riprova."); }}>
        <input className="input mt" type="password" autoComplete="off" placeholder="sk-ant-…" value={k} onChange={(e) => setK(e.target.value)} />
        <button className="btn primary mt" disabled={busy || !k.trim()}>{busy ? "La provo…" : "Prova e salva"}</button>
      </form>
      {st?.salvata && <button className="btn sm mt" onClick={async () => { if (!confirm("Tolgo la chiave? Squadra, chatbot e agenti si spengono.")) return; await call("DELETE"); toast("Chiave tolta"); carica(); }}>Togli la chiave</button>}
    </div>
  );
}

/** WhatsApp via CallMeBot: ognuno collega il proprio numero e riceve il riassunto di ogni richiesta. */
export function WhatsAppBox() {
  const [st, setSt] = useState<{ collegato: boolean; numero: string | null } | null>(null);
  const [tel, setTel] = useState(""); const [key, setKey] = useState(""); const [busy, setBusy] = useState(false); const [aiuto, setAiuto] = useState(false);
  const call = async (method: string, body?: any) => {
    const { data } = await supabase!.auth.getSession();
    const r = await fetch("/api/chiavi?tipo=whatsapp", { method, headers: { authorization: "Bearer " + (data.session?.access_token ?? ""), "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    return { ok: r.ok, j: await r.json().catch(() => ({})) as any };
  };
  const carica = () => call("GET").then((r) => r.ok && setSt(r.j));
  useEffect(() => { if (!DEMO && supabase) carica(); }, []);
  if (DEMO || !supabase) return null;
  return (
    <div className="card mt">
      <div className="t-label">Riassunti su WhatsApp</div>
      <p className="small mute" style={{ whiteSpace: "normal" }}>
        {st === null ? "Controllo…" : st.collegato ? `Collegato (numero che finisce con ${st.numero}). Ogni richiesta dal sito ti arriva anche su WhatsApp.` : "Ogni richiesta dal sito ti arriva anche su WhatsApp, con un riassunto veloce."}
      </p>
      {!st?.collegato && (
        <>
          <button className="btn sm mt" type="button" onClick={() => setAiuto(!aiuto)}>{aiuto ? "Chiudi" : "Come si collega (2 minuti)"}</button>
          {aiuto && (
            <ol className="small" style={{ whiteSpace: "normal", paddingLeft: 18, marginTop: 8 }}>
              <li>Apri <a href="https://www.callmebot.com/blog/free-api-whatsapp-messages/" target="_blank" rel="noopener noreferrer">la pagina di CallMeBot</a> e salva in rubrica il numero che indica (inizia con +34).</li>
              <li>Su WhatsApp mandagli: <b>I allow callmebot to send me messages</b></li>
              <li>Ti risponde con un messaggio che contiene la tua <b>APIKEY</b> (un numero). Se dopo 2 minuti non arriva, riprova domani.</li>
              <li>Scrivi qui sotto il tuo numero WhatsApp e quella chiave, poi «Collega e prova».</li>
            </ol>
          )}
          <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await call("POST", { telefono: tel, apikey: key }); setBusy(false); if (r.ok) { setTel(""); setKey(""); toast("Collegato: guarda WhatsApp"); carica(); } else toast(r.j?.errore || "Non collegato: riprova."); }}>
            <input className="input mt" inputMode="tel" autoComplete="tel" placeholder="Il tuo numero WhatsApp (+39…)" value={tel} onChange={(e) => setTel(e.target.value)} />
            <input className="input mt" inputMode="numeric" autoComplete="off" placeholder="APIKEY di CallMeBot" value={key} onChange={(e) => setKey(e.target.value)} />
            <button className="btn primary mt" disabled={busy || !tel.trim() || !key.trim()}>{busy ? "Provo…" : "Collega e prova"}</button>
          </form>
        </>
      )}
      {st?.collegato && <button className="btn sm mt" onClick={async () => { await call("DELETE"); toast("WhatsApp scollegato"); carica(); }}>Scollega</button>}
    </div>
  );
}
