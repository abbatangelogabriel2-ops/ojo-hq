// Il fascio di luce dietro al titolo, disegnato dalla scheda grafica del telefono.
// È un abbellimento: se qualcosa non va (telefono vecchio, risparmio energetico) resta il fascio in CSS e la pagina funziona uguale.
const FRAG = `precision mediump float;
uniform vec2 r; uniform float t;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, r.y - gl_FragCoord.y);
  vec2 d = p - vec2(r.x * .78, -r.y * .1);
  float a = atan(d.x, d.y), L = length(d) / r.y;
  float k = .5 * (.5 + .5 * sin(a * 9. + t * .16 + .6)) + .32 * (.5 + .5 * sin(a * 23. - t * .23)) + .18 * (.5 + .5 * sin(a * 47. + t * .31 + 2.));
  k = pow(k, 1.7);
  float cone = smoothstep(.95, .05, abs(a + .3));
  float v = (k * .62 * exp(-L * 2.) + .3 * exp(-L * 3.6)) * cone;
  // La polvere nel fascio, come davanti a un proiettore: pochi granelli che salgono piano e si accendono a turno.
  vec2 q = p / r.y * 30.; q.y += t * .22; q.x += sin(t * .17 + q.y * .6) * .35;
  vec2 id = floor(q), f = fract(q) - .5;
  float s = h(id);
  float dust = step(.8, s) * smoothstep(.13, 0., length(f + (vec2(h(id + 3.1), h(id + 7.7)) - .5) * .6)) * (.5 + .5 * sin(t * (.6 + s * 1.6) + s * 40.));
  v += dust * cone * exp(-L * 1.5) * .75;
  v = clamp(v + (h(p + t) - .5) * .025, 0., 1.);
  vec3 c = mix(vec3(.224, 1., .078), vec3(.8, 1., .74), clamp(v * .8 + dust, 0., 1.));
  gl_FragColor = vec4(c * v, v);
}`;
const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }";

export function rays(box: HTMLElement): () => void {
  const canvas = box.querySelector("canvas");
  if (!canvas) return () => {};
  let gl: WebGLRenderingContext | null = null;
  try { gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" }); } catch { /* resta il CSS */ }
  if (!gl) return () => {};
  const g = gl;
  const sh = (type: number, src: string) => { const s = g.createShader(type)!; g.shaderSource(s, src); g.compileShader(s); return g.getShaderParameter(s, g.COMPILE_STATUS) ? s : null; };
  const vs = sh(g.VERTEX_SHADER, VERT), fs = sh(g.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return () => {};
  const prog = g.createProgram()!; g.attachShader(prog, vs); g.attachShader(prog, fs); g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) return () => {};
  g.useProgram(prog);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const loc = g.getAttribLocation(prog, "a"); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
  const uR = g.getUniformLocation(prog, "r"), uT = g.getUniformLocation(prog, "t");

  // Metà risoluzione: la luce è morbida, non serve di più, e il telefono non scalda.
  const size = () => { const w = Math.max(2, Math.round(box.clientWidth / 2)), h = Math.max(2, Math.round(box.clientHeight / 2)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } g.viewport(0, 0, w, h); g.uniform2f(uR, w, h); };
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let raf = 0, last = 0, seen = true, alive = true;
  const draw = (ms: number) => { g.uniform1f(uT, ms / 1000); g.drawArrays(g.TRIANGLES, 0, 3); };
  const loop = (ms: number) => {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    if (!seen || document.hidden || ms - last < 33) return;
    last = ms; draw(ms);
  };
  size(); draw(4000); box.classList.add("gl");
  const onResize = () => { size(); draw(last || 4000); };
  window.addEventListener("resize", onResize);
  const io = "IntersectionObserver" in window ? new IntersectionObserver((e) => { seen = e[0].isIntersecting; }) : null;
  io?.observe(box);
  const lost = (e: Event) => { e.preventDefault(); alive = false; box.classList.remove("gl"); };
  canvas.addEventListener("webglcontextlost", lost);
  if (!still) raf = requestAnimationFrame(loop);
  return () => { alive = false; cancelAnimationFrame(raf); window.removeEventListener("resize", onResize); io?.disconnect(); canvas.removeEventListener("webglcontextlost", lost); };
}
