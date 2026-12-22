// I disegni delle app. Ognuno mostra un numero vero: la cresta dei soldi, il sentiero verso il traguardo, il quadrante di RADAR, le sigle dei clienti.
// Sono SVG scritti qui: niente librerie, niente dati che escono.
import { useId, useMemo } from "react";

const curva = (p: [number, number][]) => p.reduce((s, [x, y], i) => {
  if (!i) return `M${x} ${y}`;
  const [a, b] = p[i - 1], m = (x - a) * 0.45;                       // morbida ma senza inventare gobbe: le maniglie restano orizzontali
  return s + `C${(a + m).toFixed(1)} ${b} ${(x - m).toFixed(1)} ${y} ${x} ${y}`;
}, "");

/** Il netto del mese, giorno per giorno, come il profilo di una montagna: tre fogli uno dietro l'altro, il primo è quello vero. */
export function Cresta({ mov, mese, alta = 96 }: { mov: { date: string; kind: string; amount: any }[]; mese: string; alta?: number }) {
  const id = useId().replace(/:/g, "");
  const d = useMemo(() => {
    const [a, m] = mese.split("-").map(Number), giorni = new Date(a, m, 0).getDate(), ora = new Date(), qui = ora.getFullYear() === a && ora.getMonth() + 1 === m;
    const fino = qui ? ora.getDate() : new Date(a, m - 1, 1) > ora ? 0 : giorni, per = Array<number>(giorni + 1).fill(0);
    for (const t of mov) { const g = Number(String(t.date).slice(8, 10)); if (g >= 1 && g <= giorni) per[g] += (t.kind === "entrata" ? 1 : -1) * Number(t.amount || 0); }
    let s = 0; const serie = [0]; for (let g = 1; g <= Math.max(fino, 1); g++) serie.push((s += per[g] || 0));
    return { serie, giorni, fino };
  }, [mov, mese]);
  if (!mov.length || d.fino < 1) return null;
  const W = 320, H = alta, su = Math.max(...d.serie, 0), giu = Math.min(...d.serie, 0), k = (H - 16) / Math.max(1, su - giu), x = (g: number) => (g / d.giorni) * W, y = (v: number) => 8 + (su - v) * k;
  const punti = d.serie.map((v, g): [number, number] => [Math.round(x(g) * 10) / 10, Math.round(y(v) * 10) / 10]), linea = curva(punti), [ux, uy] = punti[punti.length - 1];
  const foglio = (t: number) => `${curva(punti.map(([a, b]) => [a, Math.round((y(0) + (b - y(0)) * t) * 10) / 10]))}L${ux} ${H}L0 ${H}Z`;
  return (
    <div className="cresta" style={{ height: H }} aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#39FF14" stopOpacity=".34" /><stop offset="1" stopColor="#39FF14" stopOpacity="0" /></linearGradient></defs>
        <path d={foglio(1)} fill={`url(#${id})`} /><path d={foglio(0.68)} className="dietro" /><path d={foglio(0.36)} className="dietro" />
        {giu < 0 && <line x1="0" x2={W} y1={y(0)} y2={y(0)} className="zero" />}
        <path d={linea} className="linea" />
      </svg>
      <i className="dot on" style={{ left: `${(ux / W) * 100}%`, top: uy }} />
    </div>
  );
}

/** Il sentiero verso il traguardo: la parte già fatta è accesa, il resto è tratteggiato, in cima c'è la bandiera. */
export function Sentiero({ quota }: { quota: number }) {
  const q = Math.max(0, Math.min(1, quota)), P: [number, number][] = [[4, 78], [58, 62], [104, 70], [168, 40], [214, 46], [292, 14]];
  const d = P.reduce((s, [x, y], i) => { if (!i) return `M${x} ${y}`; const [a, b] = P[i - 1], m = (x - a) / 2; return s + `C${a + m} ${b} ${x - m} ${y} ${x} ${y}`; }, "");
  // Il punto dove si è adesso, misurato sulla curva.
  const { px, py } = useMemo(() => {
    const pt: [number, number][] = [];
    for (let i = 1; i < P.length; i++) { const [a, b] = P[i - 1], [x, y] = P[i], m = (x - a) / 2; for (let k = i === 1 ? 0 : 1; k <= 24; k++) { const t = k / 24, u = 1 - t; pt.push([u ** 3 * a + 3 * u * u * t * (a + m) + 3 * u * t * t * (x - m) + t ** 3 * x, u ** 3 * b + 3 * u * u * t * b + 3 * u * t * t * y + t ** 3 * y]); } }
    const l = [0]; for (let i = 1; i < pt.length; i++) l.push(l[i - 1] + Math.hypot(pt[i][0] - pt[i - 1][0], pt[i][1] - pt[i - 1][1]));
    const v = q * l[l.length - 1]; let i = l.findIndex((z) => z >= v); if (i < 1) i = 1;
    const t = (v - l[i - 1]) / Math.max(1e-6, l[i] - l[i - 1]); return { px: pt[i - 1][0] + (pt[i][0] - pt[i - 1][0]) * t, py: pt[i - 1][1] + (pt[i][1] - pt[i - 1][1]) * t };
  }, [q]); // eslint-disable-line
  return (
    <svg className="sentiero" viewBox="0 0 312 88" role="img" aria-label={`Sei al ${Math.round(q * 100)}% del percorso`}>
      <path d={d + "C300 18 306 30 312 38L312 88L4 88Z"} className="monte" /><path d={d} className="manca" /><path d={d} className="fatto" pathLength={100} strokeDasharray={`${q * 100} 200`} />
      <path d="M292 14V-6" className="asta" transform="translate(0 6)" /><path d="M292 0l16 5.5-16 5.5z" className={"bandiera" + (q >= 1 ? " su" : "")} />
      <circle cx={px} cy={py} r="11" className="alone" /><circle cx={px} cy={py} r="5" className="qui" />
    </svg>
  );
}

/** Le iniziali di un cliente, con il colore della fase in cui si trova. */
export function Sigla({ nome, fase }: { nome: string; fase?: string }) {
  const p = String(nome ?? "").replace(/[^\p{L}\p{N} ]/gu, "").trim().split(/\s+/).filter(Boolean), s = ((p[0]?.[0] ?? "?") + (p.length > 1 ? p[p.length - 1][0] : p[0]?.[1] ?? "")).toUpperCase();
  return <span className={"sigla " + (fase ?? "")} aria-hidden="true">{s}</span>;
}

export type Segnale = { id: string; nome: string; calore: number; gruppo: string };
/** Il quadrante di RADAR: più un trend è vicino al centro, più è caldo; ogni spicchio è una nicchia (sono quattro, i nomi stanno negli angoli). Si tocca il punto per aprirlo. */
export function Quadrante({ segnali, gruppi, acceso, onApri }: { segnali: Segnale[]; gruppi: [string, string][]; acceso?: string; onApri: (id: string) => void }) {
  const R = 150, passo = 360 / gruppi.length;
  const punti = useMemo(() => gruppi.flatMap(([g], i) => {
    const s = segnali.filter((t) => t.gruppo === g).sort((a, b) => b.calore - a.calore);
    return s.map((t, k) => {
      const a = ((i * passo + ((k + 0.5) / s.length) * passo * 0.8 + passo * 0.1 - 90) * Math.PI) / 180, r = 34 + (1 - Math.max(0, Math.min(100, t.calore)) / 100) * (R - 48) * 1.35;
      const rr = Math.min(R - 14, r); return { ...t, x: Math.cos(a) * rr, y: Math.sin(a) * rr, n: 5 + (t.calore / 100) * 7 };
    });
  }), [segnali, gruppi]); // eslint-disable-line
  const primo = [...segnali].sort((a, b) => b.calore - a.calore)[0]?.id;
  return (
    <div className="quadrante">
      <div className="schermo" aria-hidden="true"><i /></div>
      <svg viewBox="-170 -170 340 340">
        {[1, 0.74, 0.48, 0.22].map((k) => <circle key={k} r={R * k} className="anello" />)}
        {gruppi.map(([g], i) => { const a = ((i * passo - 90) * Math.PI) / 180; return <line key={g} x1={Math.cos(a) * R * 0.22} y1={Math.sin(a) * R * 0.22} x2={Math.cos(a) * R} y2={Math.sin(a) * R} className="raggio" />; })}
        {punti.map((t) => (
          <g key={t.id} className={"segnale" + (acceso && acceso !== "tutte" && acceso !== t.gruppo ? " spento" : "") + (t.id === primo ? " primo" : "")} transform={`translate(${t.x.toFixed(1)} ${t.y.toFixed(1)})`} role="button" tabIndex={0} aria-label={`${t.nome}, calore ${t.calore}`} onClick={() => onApri(t.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onApri(t.id); } }}>
            <circle r="21" className="presa" /><circle r={t.n + 6} className="alone" /><circle r={t.n} className="punto" />
          </g>
        ))}
      </svg>
      {gruppi.map(([g, l]) => <span key={g} className={"nome" + (acceso === g ? " on" : "")}>{l}</span>)}
    </div>
  );
}
