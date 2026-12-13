// La luce sotto il dito: scrive nella scheda toccata il punto esatto, e il CSS (ui.css) ci accende un riflesso.
// Un solo ascoltatore per tutta la pagina; non legge e non manda niente.
const SEL = ".card, .rows, .lp-opts";
const set = (e: PointerEvent) => {
  const el = e.target instanceof Element ? (e.target.closest(SEL) as HTMLElement | null) : null;
  if (!el) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--mx", Math.round(e.clientX - r.left) + "px");
  el.style.setProperty("--my", Math.round(e.clientY - r.top) + "px");
};
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", set, { passive: true });
  window.addEventListener("pointermove", set, { passive: true });
}
export {};
