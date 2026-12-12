// La Rotta: quanto resta pulito al mese e quanto manca al traguardo.
// Sono stime (regime forfettario, ditta individuale): i numeri veri li conferma il commercialista.

export interface RottaParams {
  target: number;        // netto al mese che vuoi dall'attività
  coeff: number;         // quota del fatturato su cui si pagano le tasse (0,78 per i servizi)
  imposta: number;       // 0,05 nei primi 5 anni, poi 0,15
  inpsRate: number;      // contributi quando non sei più dipendente a tempo pieno
  inpsMin: number;       // reddito minimo su cui i contributi si pagano comunque (anno)
  rid35: boolean;        // riduzione del 35% dei contributi, se ti spetta
  office: number;        // costo al mese dell'ufficio che vuoi prendere
  ticket: number;        // valore medio al mese di un cliente nuovo
  cushion: number;       // soldi messi da parte oggi
  cushionMonths: number; // mesi di spese da avere da parte prima di lasciare
}

export const ROTTA_DEFAULT: RottaParams = {
  target: 2000, coeff: 0.78, imposta: 0.05, inpsRate: 0.2448, inpsMin: 18808, rid35: false,
  office: 800, ticket: 600, cushion: 0, cushionMonths: 3,
};

/** Tasse e contributi al mese su un fatturato mensile R. */
export function taxes(R: number, p: RottaParams, left: boolean) {
  const income = R * 12 * p.coeff;
  if (!left) return (p.imposta * income) / 12;
  const inps = Math.max(income, p.inpsMin) * p.inpsRate * (p.rid35 ? 0.65 : 1);
  return (inps + p.imposta * Math.max(0, income - inps)) / 12;
}
export const net = (R: number, costs: number, p: RottaParams, left: boolean) => R - costs - taxes(R, p, left);

/** Fatturato al mese che serve per avere `target` puliti. */
export function needed(costs: number, p: RottaParams, left: boolean) {
  let lo = 0, hi = 50000;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (net(mid, costs, p, left) < p.target) lo = mid; else hi = mid; }
  return Math.ceil(hi / 10) * 10;
}

export function rotta(recurring: number, costs: number, p: RottaParams) {
  const now = { net: net(recurring, costs, p, false), need: needed(costs, p, false) };
  const leftLight = { net: net(recurring, costs, p, true), need: needed(costs, p, true) };
  const leftOffice = { net: net(recurring, costs + p.office, p, true), need: needed(costs + p.office, p, true) };
  const cushionNeed = Math.round((costs + p.target) * p.cushionMonths);
  const gap = Math.max(0, leftLight.need - recurring);
  // Semaforo per lasciare il lavoro: verde solo con traguardo coperto E soldi da parte.
  const light: "verde" | "giallo" | "rosso" =
    leftLight.net >= p.target && p.cushion >= cushionNeed ? "verde" : leftLight.net >= p.target * 0.75 ? "giallo" : "rosso";
  return { now, leftLight, leftOffice, gap, clientsMissing: Math.ceil(gap / Math.max(1, p.ticket)), cushionNeed, light };
}
