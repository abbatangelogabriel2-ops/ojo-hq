// La valle vera, di carta. Due immagini dello stesso modello 3D (rilievo reale della Valtellina, fatto in Blender) con la stessa inquadratura:
// di giorno dietro la domanda, di notte dietro le risposte. Il confine tra giorno e notte è il bordo della sezione scura che sale con lo scorrimento.
// La scheda grafica aggiunge tre cose: la profondità (i fogli alti si spostano più di quelli bassi), la luce che scorre lungo l'Adda e l'onda sotto il dito.
// È un abbellimento: se non parte resta l'immagine ferma e la pagina funziona uguale.
export const VISTE = {
  tel: { w: 960, h: 1920, fx: 0.62, luoghi: { Tirano: [0.5883, 0.2824], Sondrio: [0.2987, 0.4257], Bormio: [0.5007, 0.0976], Teglio: [0.5258, 0.3428] } },
  pc: { w: 1920, h: 1200, fx: 0.6, luoghi: { Tirano: [0.6816, 0.3595], Sondrio: [0.4355, 0.4343], Morbegno: [0.1689, 0.4974], Bormio: [0.7916, 0.0644] } },
} as const;
type Vista = keyof typeof VISTE;
export const vistaGiusta = (): Vista => (window.innerWidth < window.innerHeight * 1.05 ? "tel" : "pc");

const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }";
const FRAG = `precision highp float;
uniform vec2 R; uniform float D; uniform vec4 I; uniform sampler2D g; uniform sampler2D n; uniform sampler2D q;
uniform vec2 par; uniform float c; uniform float buio; uniform vec4 b1; uniform vec4 b2; uniform float t; uniform vec4 o; uniform float lampo; uniform vec2 fiume;
const vec3 CARTA = vec3(.9451, .9333, .902); const vec3 NOTTE = vec3(.0824, .0902, .0667);
float quadro(vec2 p, vec4 b){ vec2 m = (b.xy + b.zw) * .5, h = (b.zw - b.xy) * .5, d = abs(p - m) - h; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, R.y * D - gl_FragCoord.y) / D;
  vec2 u = (p - I.xy) / I.zw, k = par / I.zw;
  float h = .4; for (int i = 0; i < 4; i++) h = texture2D(q, u - k * (h - .35)).r;
  vec2 s = u - k * (h - .35);
  // il foglio della notte, con gli angoli tondi in alto
  float r = 28.; vec2 e = vec2(min(p.x, R.x - p.x), p.y - c);
  float notte = (e.x < r && e.y < r) ? smoothstep(r + .8, r - .8, length(vec2(r) - e)) : smoothstep(-.8, .8, e.y);
  vec3 G = texture2D(g, s).rgb, N = texture2D(n, s).rgb;
  // dietro alle scritte il rilievo si scioglie nella carta
  float f = max(smoothstep(170., -10., quadro(p, b1)), smoothstep(150., -10., quadro(p, b2)));
  float vG = clamp(G.g - max(G.r, G.b), 0., 1.), vN = clamp(N.g - max(N.r, N.b), 0., 1.);
  G = mix(G, CARTA, f * .985);
  N = mix(N, NOTTE, buio) + vec3(.05, .24, .02) * vN * buio;
  // la luce che scende lungo l'Adda, da Bormio al lago
  float a = fract(t / 6.5), y = mix(fiume.x, fiume.y, a), v = exp(-pow((s.y - y) * 24., 2.)) * smoothstep(0., .08, a) * smoothstep(1., .9, a);
  float tutta = max(v, lampo);
  G = mix(G, vec3(.90, 1., .86), clamp(vG * 1.6, 0., 1.) * tutta * .85 * (1. - f));
  N = mix(N, vec3(.86, 1., .80), clamp(vN * 1.5, 0., 1.) * max(v * mix(.9, -.25, buio), lampo * .8));
  vec3 col = mix(G, N, notte);
  // l'onda sotto il dito corre sui bordi dei fogli
  if (o.w > .001) {
    vec2 px = 1.3 / I.zw; float bordo = abs(texture2D(q, s + vec2(px.x, 0.)).r - h) + abs(texture2D(q, s + vec2(0., px.y)).r - h);
    float anello = exp(-pow((distance(p, o.xy) - o.z) / 44., 2.)) * o.w;
    col = mix(col, vec3(.224, 1., .078), clamp(anello * clamp(bordo * 14., 0., 1.) * mix(1. - f, 1., notte), 0., .9));
  }
  gl_FragColor = vec4(col, 1.);
}`;

const carica = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.decoding = "async"; i.onload = () => ok(i); i.onerror = no; i.src = src; });

export interface Comandi { lampo: () => void; fine: () => void }
/** Accende la scena. `radice` è la pagina: dentro ci sono la tela, le etichette dei paesi, i blocchi di testo e la sezione scura. */
export function scena(radice: HTMLElement): Comandi {
  const niente: Comandi = { lampo: () => {}, fine: () => {} };
  const tela = radice.querySelector<HTMLCanvasElement>(".lp4-scena canvas"), segni = radice.querySelector<HTMLElement>(".lp4-segni");
  if (!tela || !segni) return niente;
  const fermo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let viva = true, gl: WebGLRenderingContext | null = null, prog: WebGLProgram | null = null, vista = vistaGiusta(), pronta = false, raf = 0, ultimo = 0;
  let px = 0, py = 0, mx = 0, my = 0, onda = { x: 0, y: 0, da: -9e9 }, lampoDa = -9e9;
  const U: Record<string, WebGLUniformLocation | null> = {};
  const trova = (s: string) => radice.querySelector<HTMLElement>(s);

  const avviaGl = () => {
    try { gl = tela.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" }); } catch { gl = null; }
    if (!gl) return false;
    const g = gl, sh = (tipo: number, src: string) => { const s = g.createShader(tipo)!; g.shaderSource(s, src); g.compileShader(s); return g.getShaderParameter(s, g.COMPILE_STATUS) ? s : null; };
    const vs = sh(g.VERTEX_SHADER, VERT), fs = sh(g.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return false;
    prog = g.createProgram()!; g.attachShader(prog, vs); g.attachShader(prog, fs); g.linkProgram(prog);
    if (!g.getProgramParameter(prog, g.LINK_STATUS)) return false;
    g.useProgram(prog); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const l = g.getAttribLocation(prog, "a"); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0);
    for (const k of ["R", "D", "I", "g", "n", "q", "par", "c", "buio", "b1", "b2", "t", "o", "lampo", "fiume"]) U[k] = g.getUniformLocation(prog, k);
    ["g", "n", "q"].forEach((k, i) => g.uniform1i(U[k], i));
    return true;
  };
  const texture = (i: number, img: HTMLImageElement) => {
    const g = gl!; g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, g.createTexture());
    g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, img);
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
  };
  /** Dove cade l'immagine sullo schermo: copre tutto, con un po' di margine per la profondità. */
  const posa = () => {
    const V = VISTE[vista], W = tela.clientWidth, H = tela.clientHeight, s = Math.max(W / V.w, H / V.h) * 1.05, w = V.w * s, h = V.h * s;
    return { W, H, x: (W - w) * V.fx, y: Math.max(H - h, (H - h) * 0.3), w, h };
  };
  const largo = new Map<Element, number>();
  const etichette = (P: ReturnType<typeof posa>, confine: number) => {
    const L = VISTE[vista].luoghi as Record<string, readonly number[]>, titolo = trova(".lp4-h")?.getBoundingClientRect();
    segni.style.setProperty("--confine", Math.max(0, P.H - confine) + "px");
    for (const el of Array.from(segni.children) as HTMLElement[]) {
      const q = L[el.dataset.luogo ?? ""], x = q ? P.x + q[0] * P.w : 0, y = q ? P.y + q[1] * P.h : 0;
      // Un'etichetta resta solo se non finisce sotto la testata o sopra il titolo.
      const ok = Boolean(q) && y > 84 && x > 16 && x < P.W - 60 && (!titolo || y < titolo.top - 42 || x > titolo.right + 60);
      if (!largo.has(el)) largo.set(el, (el.lastElementChild as HTMLElement).offsetWidth);
      el.classList.toggle("sinistra", x + 30 + (largo.get(el) ?? 0) > P.W);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; el.style.opacity = ok ? "1" : "0";
    }
  };
  const misura = () => { if (!gl) return; const d = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(tela.clientWidth * d), h = Math.round(tela.clientHeight * d); if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; } gl.viewport(0, 0, w, h); gl.uniform2f(U.R, tela.clientWidth, tela.clientHeight); gl.uniform1f(U.D, d); };
  const disegna = (ms: number) => {
    const P = posa(), scura = trova(".lp4-dark")?.getBoundingClientRect(), modulo = trova(".lp4-form")?.getBoundingClientRect(), piede = trova(".lp4-foot")?.getBoundingClientRect();
    const nelPiede = Boolean(piede && piede.top < P.H && (!modulo || modulo.bottom < P.H * 0.9)), confine = nelPiede ? piede!.top : scura ? scura.top : P.H + 99;
    // Se il foglio del modulo copre tutto lo schermo non c'è niente da disegnare.
    if (modulo && modulo.top <= 0 && modulo.bottom >= P.H) return;
    etichette(P, Math.min(P.H, confine));
    if (!gl || !pronta) return;
    px += (mx - px) * 0.07; py += (my - py) * 0.07;
    const giu = Math.min(1, Math.max(0, window.scrollY / P.H)), riq = (s: string, sotto: boolean) => { const b = trova(s)?.getBoundingClientRect(); return b ? [b.left - 20, b.top, b.right, sotto ? 9e3 : b.bottom] : [-9e3, -9e3, -8e3, -8e3]; };
    const grande = P.W >= 1100, b1 = grande ? riq(".lp4-h", true) : (() => { const b = riq(".lp4-body", true); return [-400, b[1] + 26, P.W + 400, 9e3]; })(), b2 = grande ? riq(".lp4-lato", true) : [-9e3, -9e3, -8e3, -8e3];
    gl.uniform4f(U.I, P.x, P.y, P.w, P.h); gl.uniform2f(U.par, px * 16, py * 9 + (nelPiede ? 0 : giu * 20)); gl.uniform1f(U.c, confine);
    gl.uniform1f(U.buio, nelPiede ? 0.12 : 0.2 + 0.54 * Math.min(1, Math.max(0, (P.H * 0.9 - confine) / (P.H * 0.5))));
    gl.uniform4f(U.b1, b1[0], b1[1], b1[2], b1[3]); gl.uniform4f(U.b2, b2[0], b2[1], b2[2], b2[3]); gl.uniform1f(U.t, fermo ? 2.6 : ms / 1000);
    gl.uniform2f(U.fiume, vista === "tel" ? 0.1 : 0.07, vista === "tel" ? 0.56 : 0.52);
    const eta = (ms - onda.da) / 1000; gl.uniform4f(U.o, onda.x, onda.y, eta * 420, eta < 1.5 && !fermo ? (1 - eta / 1.5) ** 1.4 : 0);
    const l = (ms - lampoDa) / 900; gl.uniform1f(U.lampo, l >= 0 && l < 1 ? Math.sin(l * Math.PI) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const giro = (ms: number) => { if (!viva) return; raf = requestAnimationFrame(giro); if (document.hidden || ms - ultimo < 30) return; ultimo = ms; disegna(ms); };
  const accendi = async () => {
    const v = vista;
    try {
      const [g, n, q] = await Promise.all(["giorno", "notte", "quota"].map((k) => carica(`/valle/${k}-${v}.webp`)));
      if (!viva || v !== vista || !gl) return;
      texture(0, g); texture(1, n); texture(2, q); pronta = true; misura(); disegna(performance.now()); radice.classList.add("gl");
    } catch { /* resta l'immagine ferma */ }
  };
  const ridimensiona = () => { largo.clear(); const v = vistaGiusta(); if (v !== vista) { vista = v; pronta = false; if (gl) accendi(); } misura(); disegna(ultimo || performance.now()); };
  const muovi = (e: PointerEvent) => { if (e.pointerType === "mouse") { mx = (e.clientX / window.innerWidth - 0.5) * 2; my = (e.clientY / window.innerHeight - 0.5) * 2; } };
  const tocca = (e: PointerEvent) => { if (e.target instanceof Element && e.target.closest(".lp4-form, input, textarea")) return; onda = { x: e.clientX, y: e.clientY, da: performance.now() }; };
  const scorri = () => { if (fermo) requestAnimationFrame(disegna); };
  const persa = (e: Event) => { e.preventDefault(); radice.classList.remove("gl"); gl = null; pronta = false; };

  if (avviaGl()) accendi(); else gl = null;
  disegna(performance.now());
  window.addEventListener("resize", ridimensiona); window.addEventListener("pointermove", muovi, { passive: true }); window.addEventListener("pointerdown", tocca, { passive: true }); window.addEventListener("scroll", scorri, { passive: true });
  tela.addEventListener("webglcontextlost", persa);
  if (!fermo) raf = requestAnimationFrame(giro);
  return {
    lampo: () => { lampoDa = performance.now(); },
    fine: () => { viva = false; cancelAnimationFrame(raf); window.removeEventListener("resize", ridimensiona); window.removeEventListener("pointermove", muovi); window.removeEventListener("pointerdown", tocca); window.removeEventListener("scroll", scorri); tela.removeEventListener("webglcontextlost", persa); },
  };
}
