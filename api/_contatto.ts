// Come si legge un contatto scritto a mano. Una regola sola, usata dalla pagina (src/landing) e dal server (richiesta.ts).
// Il nome inizia con "_": Vercel non lo espone come indirizzo.
export type Contatto = { tipo: "telefono" | "instagram" | "email"; valore: string };

const EMAIL = /^[^\s@<>()"',;]+@[^\s@<>()"',;]+\.[a-z]{2,}$/i;

/** «333 1234567», «0342/701234», «tel. 333…», «@nome», «instagram.com/nome»: ritorna il contatto pulito, oppure null. */
export function leggiContatto(grezzo: unknown): Contatto | null {
  const t = String(grezzo ?? "").trim().slice(0, 120);
  if (EMAIL.test(t)) return { tipo: "email", valore: t };
  const n = t.replace(/^(?:telefono|tel|cellulare|cell|whatsapp|numero)[\s.:]+/i, "").trim();
  const cifre = n.replace(/\D/g, "");
  if (/^[+\d\s()./-]+$/.test(n) && cifre.length >= 7 && cifre.length <= 15) return { tipo: "telefono", valore: (n.startsWith("+") ? "+" : "") + cifre };
  // Il nome Instagram si salva sempre come «@nome», anche quando viene incollato il link del profilo.
  const ig = t.replace(/^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\//i, "").replace(/[/?#].*$/, "").replace(/^@/, "");
  if (/^[A-Za-z0-9._]{4,30}$/.test(ig) && /[A-Za-z_]/.test(ig)) return { tipo: "instagram", valore: "@" + ig.toLowerCase() };
  return null;
}

/** Le fasce della chiamata e l'ora in cui finiscono: una fascia di oggi già finita non si può proporre. */
export const FINE_FASCIA: Record<string, number> = { mattina: 12, pranzo: 14, pomeriggio: 18, sera: 21 };
