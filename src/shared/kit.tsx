import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { db, DEMO, onChange, supabase, type ListOpts, type Row } from "./db";

// ───── formati ─────
export const eur = (n: number, dec = 0) =>
  new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: dec, minimumFractionDigits: dec, useGrouping: "always" } as unknown as Intl.NumberFormatOptions).format(n || 0);
// Data e mese del telefono (ora locale): con toISOString dopo mezzanotte risultava ancora "ieri".
const p2 = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const today = () => ymd(new Date());
export const thisMonth = () => today().slice(0, 7);
/** Ultimo giorno vero del mese ("2027-02" → "2027-02-28"): il database rifiuta date come il 31 novembre. */
export const monthEnd = (m: string) => { const [y, mo] = m.split("-").map(Number); return `${m}-${p2(new Date(y, mo, 0).getDate())}`; };
export const shiftMonth = (m: string, n: number) => { const [y, mo] = m.split("-").map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`; };
/** Legge un numero scritto all'italiana: «75.000» = 75000, «1.200,50» = 1200,5, «12,5» = 12,5. Anche «12.5» resta 12,5. */
export const num = (v: any) => {
  let s = String(v ?? "").replace(/[\s€]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");   // punto = migliaia, virgola = decimali
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // solo punti a gruppi di tre = migliaia
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
};
export const fmtDay = (s: string) =>
  new Date(s.length === 10 ? s + "T12:00:00" : s).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
export const fmtTime = (s: string) => new Date(s).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
export const toLocalInput = (iso?: string) => {
  const d = iso ? new Date(iso) : new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

// ───── navigazione con l'hash (#/clienti/123) ─────
export function useRoute() {
  const read = () => {
    const h = location.hash.replace(/^#/, "") || "/";
    const [path, qs] = h.split("?");
    return { path, parts: path.split("/").filter(Boolean), q: new URLSearchParams(qs) };
  };
  const [r, setR] = useState(read);
  useEffect(() => {
    const f = () => { setR(read()); window.scrollTo(0, 0); };
    addEventListener("hashchange", f);
    // Su un telefono lento l'indirizzo può cambiare prima che l'ascoltatore sia pronto: si rilegge, altrimenti la schermata resta vuota.
    setR(read());
    return () => removeEventListener("hashchange", f);
  }, []);
  return r;
}
export const go = (p: string) => { location.hash = p; };

// ───── Link sicuri ─────
// Indirizzi e nomi arrivano dal database (anche da RADAR, che legge il web): nei link passano solo
// http e https, mai "javascript:" o simili. Numeri, email e nomi profilo vengono ripuliti.
export const safeUrl = (u: unknown): string | undefined => {
  try { const x = new URL(String(u ?? "").trim()); return x.protocol === "https:" || x.protocol === "http:" ? x.href : undefined; }
  catch { return undefined; }
};
export const handle = (s: unknown) => String(s ?? "").replace(/[^A-Za-z0-9._]/g, "").slice(0, 60);
export const telHref = (s: unknown) => "tel:" + String(s ?? "").replace(/[^\d+]/g, "").slice(0, 20);
export const waHref = (s: unknown) => "https://wa.me/" + String(s ?? "").replace(/\D/g, "").slice(0, 20);
export const mailHref = (s: unknown) => "mailto:" + encodeURIComponent(String(s ?? "").trim().slice(0, 200)).replace(/%40/g, "@");
/** Un link esterno: se l'indirizzo non è sicuro mostra solo il testo. */
export function ExtLink({ url, children }: { url: unknown; children?: ReactNode }) {
  const href = safeUrl(url);
  const label = children ?? String(url ?? "");
  return href ? <a href={href} target="_blank" rel="noopener noreferrer">{label}</a> : <span>{label}</span>;
}

// ───── dati che si aggiornano da soli ─────
export function useList<T = Row>(table: string, opts: ListOpts = {}) {
  const key = JSON.stringify(opts);
  const [rows, setRows] = useState<T[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => {
    db.list<T>(table, JSON.parse(key)).then(setRows).catch((e) => setErr(String(e.message ?? e)));
  }, [table, key]);
  useEffect(() => { load(); return onChange(load) as any; }, [load]);
  return { rows: rows ?? [], loading: rows === null, err, reload: load };
}

/** Un gancio tra virgolette, una volta sola: se le ha già dentro non se ne aggiungono altre. */
export const traVirgolette = (s?: string | null) => { const t = String(s ?? "").trim(); return /[«»]/.test(t) ? t : `«${t}»`; };

// ───── pezzi di interfaccia ─────
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  // L'ascolto parte una volta sola: se si riattaccasse a ogni ridisegno, il cambio di pagina lo salterebbe.
  const chiudi = useRef(onClose);
  chiudi.current = onClose;
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") chiudi.current(); };
    // Con il tasto o il gesto "indietro" del telefono si cambia pagina: la scheda aperta si chiude, non resta sopra all'altra pagina.
    const h = () => chiudi.current();
    addEventListener("keydown", k);
    addEventListener("hashchange", h);
    document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", k); removeEventListener("hashchange", h); document.body.style.overflow = ""; };
  }, []);
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="grip" />
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}

export function DangerButton({ onConfirm, label = "Elimina" }: { onConfirm: () => void; label?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(t); }, [armed]);
  return (
    <button type="button" className="btn danger block mt" onClick={() => (armed ? onConfirm() : setArmed(true))}>
      {armed ? "Tocca di nuovo per confermare" : label}
    </button>
  );
}

let toastFn: (s: string) => void = () => {};
export const toast = (s: string) => toastFn(s);
export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null);
  // Ogni conferma riparte da capo: prima il conto della precedente poteva chiudere quella nuova dopo un istante, e non la si vedeva.
  const conto = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => { toastFn = (s) => { clearTimeout(conto.current); setMsg(s); conto.current = setTimeout(() => setMsg(null), 2600); }; return () => clearTimeout(conto.current); }, []);
  return msg ? <div className="toast" role="status">{msg}</div> : null;
}

/** La barra in basso (sul computer sta a sinistra). «prima» e «dopo» sono pulsanti che le stanno accanto, così niente copre più la pagina. */
export function Tabs({ items, active, prima, dopo }: { items: { to: string; label: string; icon: ReactNode }[]; active: string; prima?: ReactNode; dopo?: ReactNode }) {
  return (
    <div className="tabs">
      {prima}
      <nav aria-label="Sezioni">
        {items.map((t) => (
          <a key={t.to} href={"#" + t.to} className={active === t.to ? "on" : ""} aria-current={active === t.to ? "page" : undefined}>
            {t.icon}
            <span>{t.label}</span>
          </a>
        ))}
      </nav>
      {dopo}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}
/** Come Field, ma per un gruppo di pulsanti: con un'etichetta vera, toccare il titolo o lo spazio tra i pulsanti premeva il primo da solo. */
export function Gruppo({ label, children }: { label: string; children: ReactNode }) {
  return <div className="field" role="group" aria-label={label}><span>{label}</span>{children}</div>;
}

/** Una riga di menu: icona, nome, freccia. */
export function Voce({ icona, nome, sotto, onClick, href, segno }: { icona: ReactNode; nome: ReactNode; sotto?: ReactNode; onClick?: () => void; href?: string; segno?: ReactNode }) {
  const dentro = <><span className="ico">{icona}</span><span className="grow"><span className="title">{nome}</span>{sotto && <span className="sub">{sotto}</span>}</span>{segno}<span className="freccia">{icons.avanti}</span></>;
  return href ? <a className="row voce-menu" href={href}>{dentro}</a> : <button type="button" className="row voce-menu" onClick={onClick}>{dentro}</button>;
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map(([v, l]) => (
        <button type="button" key={v} className={v === value ? "on" : ""} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

export function Vote({ value, onVote }: { value?: number | null; onVote: (v: number | null) => void }) {
  return (
    <span className="flex voti">
      <button className={"btn sm" + (value === 1 ? " primary" : "")} onClick={() => onVote(value === 1 ? null : 1)} aria-label="Mi piace" aria-pressed={value === 1}>{icons.su}</button>
      <button className={"btn sm" + (value === -1 ? " danger" : "")} onClick={() => onVote(value === -1 ? null : -1)} aria-label="Non mi piace" aria-pressed={value === -1}>{icons.giu}</button>
    </span>
  );
}

// ───── icone (tratto semplice) ─────
const I = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
export const icons = {
  home: I("M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"),
  money: I("M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M6 7v10M18 7v10"),
  people: I("M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7M18 14a5 5 0 0 1 4 5v2"),
  cal: I("M4 5h16v16H4zM4 10h16M9 3v4M15 3v4"),
  tasks: I("M9 6h12M9 12h12M9 18h12M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"),
  more: I("M5 12h.01M12 12h.01M19 12h.01"),
  inbox: I("M4 13l2.5-8h11L20 13v6H4zM4 13h5l1 2h4l1-2h5"),
  play: I("M4 5h16v14H4zM10 9l5 3-5 3z"),
  registro: I("M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"),
  squadra: I("M11 4l1.8 4.7L17.5 10.5l-4.7 1.8L11 17l-1.8-4.7L4.5 10.5l4.7-1.8zM18 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"),
  chat: I("M4 5h16v11H9l-5 4zM8.5 10.5h7"),
  rotta: I("M3 20l6-10 4 6 2.5-3.5L21 20zM9 10V3l5 2-5 2"),
  piano: I("M4 5h16v16H4zM4 10h16M9 3v4M15 3v4M9 15.5l2 2 4-4"),
  prezzi: I("M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01"),
  numeri: I("M5 20v-9M12 20V4M19 20v-6"),
  mira: I("M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 12h.01"),
  crediti: I("M13 3L5 14h6l-1 7 8-11h-6z"),
  fattura: I("M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"),
  stato: I("M3 12h4l3-8 4 16 3-8h4"),
  voce: I("M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M6 11a6 6 0 0 0 12 0M12 17v4"),
  piu: I("M12 5v14M5 12h14"),
  avanti: I("M9 6l6 6-6 6"),
  entrata: I("M12 19V6M6 11.5L12 5.5l6 6"),
  spesa: I("M12 5v13M6 12.5l6 6 6-6"),
  su: I("M7 11v9H4v-9zM7 11l4-8a2.4 2.4 0 0 1 2.4 2.4V9H19a2 2 0 0 1 2 2.3l-1 7a2 2 0 0 1-2 1.7H7"),
  giu: I("M17 13V4h3v9zM17 13l-4 8a2.4 2.4 0 0 1-2.4-2.4V15H5a2 2 0 0 1-2-2.3l1-7A2 2 0 0 1 6 4h11"),
  radar: I("M12 12l7-7M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12h.01"),
  bulb: I("M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2"),
  book: I("M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-5a3 3 0 0 0-3 3"),
  bell: I("M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21a2 2 0 0 0 4 0"),
  gear: I("M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3.6 14H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 4.6V4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1"),
};

// ───── accesso ─────
export function useSession() {
  const [state, setState] = useState<"loading" | "in" | "out">(DEMO ? "in" : "loading");
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setState(data.session ? "in" : "out")).catch(() => setState("out"));
    // Se dopo qualche secondo non si sa ancora, si mostra l'accesso invece di una pagina vuota.
    const t = setTimeout(() => setState((s) => (s === "loading" ? "out" : s)), 6000);
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setState(s ? "in" : "out"));
    return () => { clearTimeout(t); data.subscription.unsubscribe(); };
  }, []);
  return state;
}

export function Login({ app }: { app: string }) {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const sendLink = async () => {
    if (!email) { setErr("Scrivi la tua email."); return; }
    setBusy(true); setErr("");
    const { error } = await supabase!.auth.signInWithOtp({
      email, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname },
    });
    setBusy(false);
    if (error) setErr("Non riesco a mandare il link: controlla l'email o riprova tra qualche minuto.");
    else setSent(true);
  };
  return (
    <div className="login valle">
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!pw) { sendLink(); return; }
        setBusy(true); setErr("");
        const { error } = await supabase!.auth.signInWithPassword({ email, password: pw });
        setBusy(false);
        if (error) setErr("Email o password sbagliate.");
      }}>
        <div className="brand">{app}<i>.</i></div>
        {sent ? (
          <p>Ti ho mandato un link a <b>{email}</b>. Aprilo da questo telefono e sei dentro.</p>
        ) : (
          <>
            <Field label="Email"><input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
            <Field label="Password"><input className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Lascia vuoto per ricevere un link" /></Field>
            {err && <p className="red small">{err}</p>}
            <button className="btn primary block" disabled={busy}>{busy ? "Un attimo…" : pw ? "Entra" : "Mandami il link per entrare"}</button>
          </>
        )}
      </form>
    </div>
  );
}

// ───── Face ID: lucchetto sul telefono (WebAuthn, autenticatore del dispositivo) ─────
const LOCK_KEY = "ojo-faceid";
const getLock = () => { try { return localStorage.getItem(LOCK_KEY); } catch { return null; } };
const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rnd = () => crypto.getRandomValues(new Uint8Array(32));

export const faceId = {
  enabled: () => !!getLock(),
  supported: async () =>
    !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.().catch(() => false)),
  async enable(app: string) {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: rnd(),
        rp: { name: app },
        user: { id: rnd(), name: app.toLowerCase(), displayName: app },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;
    if (!cred) throw new Error("annullato");
    localStorage.setItem(LOCK_KEY, b64(cred.rawId));
  },
  disable() { try { localStorage.removeItem(LOCK_KEY); } catch { /* */ } },
  async check() {
    const id = getLock();
    if (!id) return true;
    const ok = await navigator.credentials.get({
      publicKey: { challenge: rnd(), allowCredentials: [{ type: "public-key", id: unb64(id) }], userVerification: "required", timeout: 60000 },
    });
    return !!ok;
  },
};

export function FaceIdGate({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(faceId.enabled());
  const unlock = useCallback(() => { faceId.check().then((ok) => ok && setLocked(false)).catch(() => {}); }, []);
  useEffect(() => {
    if (locked) unlock();
    let hiddenAt = 0;
    const v = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (faceId.enabled() && Date.now() - hiddenAt > 60_000) { setLocked(true); unlock(); }
    };
    document.addEventListener("visibilitychange", v);
    return () => document.removeEventListener("visibilitychange", v);
  }, []); // eslint-disable-line
  return (
    <>
      {children}
      {locked && (
        <div className="lock valle">
          <button className="btn primary block" onClick={unlock}>Sblocca con Face ID</button>
        </div>
      )}
    </>
  );
}

// ───── notifiche push ─────
// La chiave la dà il server (/api/notifiche). Se le chiavi cambiano, il telefono si riscrive da solo.
const b64u = (k: string) => Uint8Array.from(atob(k.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(k.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => { if (!a) return false; const x = new Uint8Array(a); return x.length === b.length && x.every((v, i) => v === b[i]); };
async function pushKey(): Promise<string> {
  try { const r = await fetch("/api/notifiche", { cache: "no-store" }); if (r.ok) { const j = await r.json(); if (j?.chiave) return j.chiave; } } catch { /* sotto */ }
  const v = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  if (v) return v;
  throw new Error("Notifiche non raggiungibili: riprova tra poco.");
}
async function subscribe(app: "regia" | "radar") {
  const reg = await navigator.serviceWorker.ready;
  const key = b64u(await pushKey());
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options?.applicationServerKey as ArrayBuffer | null, key)) { await sub.unsubscribe().catch(() => {}); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { data: u } = await supabase!.auth.getUser();
  if (!u.user) throw new Error("Entra prima nell'app.");
  const j = sub.toJSON();
  const { error } = await supabase!.from("push_subscriptions").upsert({ endpoint: j.endpoint, user_id: u.user.id, app, subscription: j });
  if (error) throw new Error("Non sono riuscito a salvare il dispositivo: riprova.");
}
export async function enablePush(app: "regia" | "radar") {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("Su iPhone apri l'app dalla schermata Home, non da Safari.");
  if (!supabase) throw new Error("Anteprima: qui le notifiche non partono.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Permesso negato: riattivalo dalle impostazioni del telefono.");
  await subscribe(app);
}
/** All'apertura: se le notifiche sono già permesse, rinnova in silenzio l'iscrizione (chiavi nuove, iscrizione scaduta). */
export function refreshPush(app: "regia" | "radar") {
  if (DEMO || !supabase || typeof Notification === "undefined" || Notification.permission !== "granted" || !("serviceWorker" in navigator)) return;
  subscribe(app).catch(() => {});
}
/** Manda una notifica di prova a chi la chiede. */
export async function testPush(): Promise<number> {
  const { data } = await supabase!.auth.getSession();
  const r = await fetch("/api/notifiche", { method: "POST", headers: { authorization: "Bearer " + (data.session?.access_token ?? "") } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Prova non riuscita: riprova tra poco.");
  return Number(j.inviate ?? 0);
}

export function registerSW(path: string) {
  if ("serviceWorker" in navigator && !DEMO) navigator.serviceWorker.register(path).catch(() => {});
}

export const DemoBanner = () => (DEMO ? <p className="demo">Anteprima con dati di esempio: niente viene salvato online.</p> : null);
