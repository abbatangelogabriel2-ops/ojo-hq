// La sfera di VOCE: un pianeta di carta con le sue curve di livello. Si muove in modo diverso quando aspetta, ascolta, pensa e parla.
// La disegna la scheda grafica; se non parte resta il pulsante normale (voce.css).
export type Stato = "fermo" | "ascolto" | "penso" | "parlo";
const FRAG = `#extension GL_OES_standard_derivatives : enable
precision highp float; uniform vec2 r; uniform float t; uniform float g; uniform vec4 s;
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float rilievo(vec3 p){ return n3(p * 1.35) * .62 + n3(p * 2.7 + 7.) * .28 + n3(p * 5.4 + 3.) * .1; }
mat3 giro(float a){ float c = cos(a), d = sin(a); return mat3(c, 0., d, 0., 1., 0., -d, 0., c); }
void main(){
  vec2 p = (gl_FragCoord.xy - .5 * r) / (.5 * min(r.x, r.y)); float d = length(p), a = atan(p.y, p.x);
  // s: x ampiezza, y luce, z densità, w alone. Il bordo respira con la voce.
  float R = .70 + s.x * .055 * (n3(vec3(cos(a) * 1.4, sin(a) * 1.4, g * 1.7)) - .5) * 2.;
  vec3 col = vec3(0.); float al = 0.;
  float alone = exp(-max(d - R, 0.) * 7.) * s.w * smoothstep(1., .82, d); col += vec3(.224, 1., .078) * alone * .55; al = alone * .55;
  if (d < R) {
    float z = sqrt(R * R - d * d) / R; vec3 n = vec3(p / R, z), q = giro(g * .35) * n;
    float h = rilievo(q + vec3(0., g * .12, 0.)) + s.x * .05 * sin(8. * d - t * 6.), k = h * s.z, w = fwidth(k), f = abs(fract(k) - .5);
    float riga = 1. - smoothstep(w * .7, w * 1.7, f), foglio = floor(k + .5) / s.z, caldo = step(abs(mod(floor(k), 5.) - 2.), .1);
    vec3 base = mix(vec3(.075, .083, .058), vec3(.185, .20, .15), clamp((foglio - .25) * 1.5, 0., 1.) * (.35 + .65 * max(dot(n, normalize(vec3(-.5, .62, .6))), 0.)));
    vec3 luce = mix(vec3(.45, .62, .40), vec3(.224, 1., .078), caldo);
    base += luce * riga * mix(.20, 1., caldo) * s.y * smoothstep(0., .35, z);
    base += vec3(.224, 1., .078) * pow(1. - z, 3.2) * (.18 + .5 * s.w);
    float bordo = smoothstep(R, R - .014, d); col = mix(col, base, bordo); al = mix(al, 1., bordo);
  }
  gl_FragColor = vec4(col, al);
}`;
const OBIETTIVI: Record<Stato, { s: [number, number, number, number]; v: number }> = {
  fermo: { s: [0.25, 0.75, 15, 0.22], v: 0.28 }, ascolto: { s: [1, 1, 17, 0.85], v: 0.75 }, penso: { s: [0.35, 0.95, 24, 0.4], v: 2.4 }, parlo: { s: [1.7, 1.1, 14, 0.7], v: 0.9 },
};

export function sfera(tela: HTMLCanvasElement, stato: () => Stato): () => void {
  let gl: WebGLRenderingContext | null = null;
  try { gl = tela.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "low-power" }); } catch { /* resta il pulsante normale */ }
  if (!gl || !gl.getExtension("OES_standard_derivatives")) return () => {};
  const g = gl, sh = (tipo: number, src: string) => { const s = g.createShader(tipo)!; g.shaderSource(s, src); g.compileShader(s); return g.getShaderParameter(s, g.COMPILE_STATUS) ? s : null; };
  const vs = sh(g.VERTEX_SHADER, "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }"), fs = sh(g.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return () => {};
  const p = g.createProgram()!; g.attachShader(p, vs); g.attachShader(p, fs); g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) return () => {};
  g.useProgram(p); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const l = g.getAttribLocation(p, "a"); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0);
  const U = (k: string) => g.getUniformLocation(p, k), uR = U("r"), uT = U("t"), uG = U("g"), uS = U("s");
  const d = Math.min(window.devicePixelRatio || 1, 2), lato = Math.round(tela.clientWidth * d); tela.width = tela.height = lato; g.viewport(0, 0, lato, lato); g.uniform2f(uR, lato, lato);
  const fermo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let s = [...OBIETTIVI.fermo.s], v = OBIETTIVI.fermo.v, fase = 3, prima = 0, raf = 0, viva = true;
  const giro = (ms: number) => {
    if (!viva) return; raf = requestAnimationFrame(giro);
    if (document.hidden || ms - prima < 30) return;
    const dt = Math.min(0.1, (ms - prima) / 1000 || 0.033), st = stato(), o = OBIETTIVI[st]; prima = ms;
    s = s.map((x, i) => x + (o.s[i] - x) * 0.09); v += (o.v - v) * 0.06; fase += dt * (fermo ? 0 : v);
    // Quando parla il bordo segue un ritmo simile a quello delle sillabe.
    const voce = st === "parlo" && !fermo ? 0.55 + 0.45 * Math.sin(ms * 0.013) * Math.sin(ms * 0.0047 + 1) : 1;
    g.uniform1f(uT, ms / 1000); g.uniform1f(uG, fase); g.uniform4f(uS, s[0] * voce, s[1], s[2], s[3] * (0.7 + 0.3 * voce)); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3);
  };
  raf = requestAnimationFrame(giro); tela.parentElement?.classList.add("gl");
  const persa = (e: Event) => { e.preventDefault(); viva = false; tela.parentElement?.classList.remove("gl"); };
  tela.addEventListener("webglcontextlost", persa);
  return () => { viva = false; cancelAnimationFrame(raf); tela.removeEventListener("webglcontextlost", persa); tela.parentElement?.classList.remove("gl"); };
}
