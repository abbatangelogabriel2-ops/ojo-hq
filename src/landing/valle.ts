// La carta della valle: curve di livello che si muovono piano e si alzano sotto il dito.
// Le disegna la scheda grafica del telefono. È un abbellimento: se non parte, la pagina resta uguale, senza curve.
const FRAG = `#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform vec2 r; uniform float t; uniform vec3 m; uniform float dark;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + vec2(17.3, 9.1); a *= .5; } return s; }
void main(){
  vec2 p = vec2(gl_FragCoord.x, r.y - gl_FragCoord.y);
  vec2 q = p / r.x;
  float h = fbm(q * 1.7 + vec2(t * .011, -t * .007)) + .18 * n2(q * .7 - t * .004);
  float d = distance(p, m.xy) / r.x;
  h += m.z * .16 * exp(-d * d * 16.);
  float k = h * 15.;
  float w = fwidth(k);
  float f = abs(fract(k) - .5);
  float line = 1. - smoothstep(w * .55, w * 1.5, f);
  float bold = 1. - smoothstep(w * .8, w * 1.75, f);
  float hot = step(abs(mod(floor(k), 9.) - 4.), .1);
  vec3 base = mix(vec3(.043, .07, .035), vec3(.925, .914, .882), dark);
  vec3 acc = mix(vec3(.11, .72, .03), vec3(.224, 1., .078), dark);
  float a = mix(line * mix(.14, .085, dark), bold * mix(.7, .5, dark), hot);
  vec3 c = mix(base, acc, hot);
  gl_FragColor = vec4(c * a, a);
}`;
const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }";

export function valle(box: HTMLElement, dark: boolean): () => void {
  const canvas = box.querySelector("canvas");
  if (!canvas) return () => {};
  let gl: WebGLRenderingContext | null = null;
  try { gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" }); } catch { /* senza curve */ }
  if (!gl || !gl.getExtension("OES_standard_derivatives")) return () => {};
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
  const uR = g.getUniformLocation(prog, "r"), uT = g.getUniformLocation(prog, "t"), uM = g.getUniformLocation(prog, "m");
  g.uniform1f(g.getUniformLocation(prog, "dark"), dark ? 1 : 0);

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const size = () => { const w = Math.max(2, Math.round(box.clientWidth * dpr)), h = Math.max(2, Math.round(box.clientHeight * dpr)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } g.viewport(0, 0, w, h); g.uniform2f(uR, w, h); };
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Il dito: dove tocchi nasce una collina, che poi si abbassa da sola.
  let mx = -9999, my = -9999, force = 0, target = 0;
  const touch = (e: PointerEvent) => { const b = box.getBoundingClientRect(); if (e.clientY < b.top || e.clientY > b.bottom) return; mx = (e.clientX - b.left) * dpr; my = (e.clientY - b.top) * dpr; target = 1; };
  const release = () => { target = 0; };
  let raf = 0, last = 0, seen = true, alive = true;
  const draw = (ms: number) => { force += (target - force) * (target > force ? .12 : .03); g.uniform3f(uM, mx, my, force); g.uniform1f(uT, ms / 1000); g.drawArrays(g.TRIANGLES, 0, 3); };
  const loop = (ms: number) => { if (!alive) return; raf = requestAnimationFrame(loop); if (!seen || document.hidden || ms - last < 40) return; last = ms; draw(ms); };
  size(); draw(9000); box.classList.add("gl");
  const onResize = () => { size(); draw(last || 9000); };
  window.addEventListener("resize", onResize);
  window.addEventListener("pointerdown", touch, { passive: true }); window.addEventListener("pointermove", touch, { passive: true });
  window.addEventListener("pointerup", release, { passive: true }); window.addEventListener("pointercancel", release, { passive: true });
  const io = "IntersectionObserver" in window ? new IntersectionObserver((e) => { seen = e[0].isIntersecting; }) : null;
  io?.observe(box);
  const lost = (e: Event) => { e.preventDefault(); alive = false; box.classList.remove("gl"); };
  canvas.addEventListener("webglcontextlost", lost);
  if (!still) raf = requestAnimationFrame(loop);
  return () => { alive = false; cancelAnimationFrame(raf); window.removeEventListener("resize", onResize); window.removeEventListener("pointerdown", touch); window.removeEventListener("pointermove", touch); window.removeEventListener("pointerup", release); window.removeEventListener("pointercancel", release); io?.disconnect(); canvas.removeEventListener("webglcontextlost", lost); };
}
