/**
 * WebGL renderer for the hero's rib wall: ONE canvas, one shader, three draw calls (one per banner face) for all ribs.
 *
 * It reproduces the CSS 3D scene it replaces exactly (the 2D fallback in prism-engine-2d.ts still uses that scene):
 *   button: perspective 1900px, origin = wall centre · inner: translateZ(−r) · rib i: left = i·w, rotateY(θᵢ) about its centre ·
 *   face b: rotateY(120°·b) translateZ(r), backface hidden · r = w · 0.288675 (equilateral prism) · per-rib shading as the 2D slices had it.
 * The rib rotation is animated here (it used to be a CSS transition on each rib): same duration, stagger, delay and cubic-bezier(.65,0,.35,1);
 * an interrupted turn restarts from the current angle, as a CSS transition does.
 * Pictures are uploaded as textures and cover-cropped in the shader (no offscreen 2D canvas, no per-rib canvases, no per-frame getContext/gradients).
 */

export type FaceSource =
  | { kind: "img"; el: TexImageSource & { width: number; height: number }; w: number; h: number }
  | { kind: "ground" } // the near-black hero ground (picture still loading)
  | { kind: "blank" }; // nothing (the opening's empty front face)

type Tween = { from: number; to: number; start: number; dur: number };

const RADIUS_PER_RIB = 0.288675;
const PERSPECTIVE = 1900;
const GROUND = [15 / 255, 15 / 255, 14 / 255];
/** GPU memory kept for recently shown frames, so scrubbing back and forth does not re-upload them. */
const TEXTURE_BUDGET = 96 * 1024 * 1024;
const MAX_RIBS = 32;

/** CSS cubic-bezier(x1, y1, x2, y2) as a function of progress (Newton, then bisection). */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const e = sx(t) - x;
      if (Math.abs(e) < 1e-5) return sy(t);
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    let lo = 0, hi = 1;
    t = x;
    for (let i = 0; i < 30; i++) {
      const v = sx(t);
      if (Math.abs(v - x) < 1e-5) break;
      if (v < x) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
    return sy(t);
  };
}
const EASE = bezier(0.65, 0, 0.35, 1);

const VS = `
attribute vec2 a_uv;      // corner of the face: u across the rib, v down
attribute float a_rib;
uniform float u_angles[${MAX_RIBS}];
uniform float u_faceAngle;
uniform vec2 u_size;       // wall size in CSS px
uniform float u_ribs;
uniform vec2 u_depth;      // z_ndc = depth.x + depth.y / w
varying vec2 v_wall;       // position on the wall (0..1, 0..1): the picture is sampled here
varying float v_u;
void main() {
  float w = u_size.x / u_ribs;
  float r = w * ${RADIUS_PER_RIB.toFixed(6)};
  float th = 0.0;
  for (int k = 0; k < ${MAX_RIBS}; k++) { if (float(k) == a_rib) th = u_angles[k]; }
  vec3 p = vec3((a_uv.x - 0.5) * w, (a_uv.y - 0.5) * u_size.y, r);
  // CSS rotateY(a): x' = x cos a + z sin a, z' = -x sin a + z cos a
  float c1 = cos(u_faceAngle), s1 = sin(u_faceAngle);
  p = vec3(p.x * c1 + p.z * s1, p.y, -p.x * s1 + p.z * c1);
  float c2 = cos(th), s2 = sin(th);
  p = vec3(p.x * c2 + p.z * s2, p.y, -p.x * s2 + p.z * c2);
  vec3 q = vec3(a_rib * w + w * 0.5 + p.x, u_size.y * 0.5 + p.y, p.z - r);
  float ww = (${PERSPECTIVE.toFixed(1)} - q.z) / ${PERSPECTIVE.toFixed(1)};
  gl_Position = vec4((q.x - u_size.x * 0.5) / (u_size.x * 0.5), -(q.y - u_size.y * 0.5) / (u_size.y * 0.5), u_depth.x * ww + u_depth.y, ww);
  v_wall = vec2((a_rib + a_uv.x) / u_ribs, a_uv.y);
  v_u = a_uv.x;
}`;

const FS = `
precision mediump float;
uniform sampler2D u_tex;
uniform vec4 u_crop;       // uv = wall * crop.xy + crop.zw (cover fit of the picture into the wall)
uniform float u_mode;      // 1 = picture, 0 = ground colour
uniform vec3 u_ground;
varying vec2 v_wall;
varying float v_u;
void main() {
  vec3 col = u_mode > 0.5 ? texture2D(u_tex, v_wall * u_crop.xy + u_crop.zw).rgb : u_ground;
  if (u_mode > 0.5) {
    // the per-rib shading of the approved canvas: a faint light on the left edge, a soft shade towards the right
    float a; vec3 c;
    if (v_u < 0.4) { a = mix(0.05, 0.0, v_u / 0.4); c = vec3(1.0); } else { a = mix(0.0, 0.14, (v_u - 0.4) / 0.6); c = vec3(0.0); }
    col = col * (1.0 - a) + c * a;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

type Tex = { tex: WebGLTexture; bytes: number; used: number };

export class PrismGL {
  private gl: WebGLRenderingContext | WebGL2RenderingContext;
  private gl2: boolean;
  private prog: WebGLProgram;
  private buf: WebGLBuffer;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private aUv = 0;
  private aRib = 0;
  private texs = new Map<object, Tex>();
  private texBytes = 0;
  private clock = 0;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private ribs = 30;
  private tweens: Tween[] = [];
  private target = 0;
  private lastTurnAt = 0;
  private holdAt: number | null = null;
  private raf = 0;
  private disposed = false;
  private lost = false;
  private onLostCb: (() => void) | null = null;

  /** Returns null when WebGL is unavailable (the caller then uses the 2D fallback). */
  static create(canvas: HTMLCanvasElement, sources: () => FaceSource[]): PrismGL | null {
    const attrs: WebGLContextAttributes = { alpha: true, antialias: false, depth: true, premultipliedAlpha: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false };
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    try {
      gl = (canvas.getContext("webgl2", attrs) as WebGL2RenderingContext | null) ?? (canvas.getContext("webgl", attrs) as WebGLRenderingContext | null);
    } catch {
      gl = null;
    }
    if (!gl) return null;
    try {
      return new PrismGL(canvas, gl, sources);
    } catch {
      return null;
    }
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    gl: WebGLRenderingContext | WebGL2RenderingContext,
    private sources: () => FaceSource[],
  ) {
    this.gl = gl;
    this.gl2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "link");
    this.prog = prog;
    for (const n of ["u_angles", "u_faceAngle", "u_size", "u_ribs", "u_depth", "u_tex", "u_crop", "u_mode", "u_ground"]) this.loc[n] = gl.getUniformLocation(prog, n);
    this.aUv = gl.getAttribLocation(prog, "a_uv");
    this.aRib = gl.getAttribLocation(prog, "a_rib");
    // Geometry for the most ribs ever drawn: one quad (two triangles, clockwise on screen = front facing) per rib; a draw uses the first 6·ribs vertices.
    const data: number[] = [];
    const quad = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
    for (let i = 0; i < MAX_RIBS; i++) for (const [u, v] of quad) data.push(u, v, i);
    this.buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    canvas.addEventListener("webglcontextlost", this.onLost);
    this.tweens = Array.from({ length: MAX_RIBS }, () => ({ from: 0, to: 0, start: 0, dur: 1 }));
  }

  private onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
    cancelAnimationFrame(this.raf);
    this.onLostCb?.();
  };

  /** Called once if the GPU context is lost: the hero switches to its 2D fallback. */
  onContextLost(cb: () => void) {
    this.onLostCb = cb;
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.dpr = Math.min(dpr, 1.5);
    const cw = Math.max(1, Math.round(w * this.dpr));
    const ch = Math.max(1, Math.round(h * this.dpr));
    if (this.canvas.width !== cw) this.canvas.width = cw;
    if (this.canvas.height !== ch) this.canvas.height = ch;
    this.request();
  }

  setRibs(n: number) {
    if (n === this.ribs) return;
    this.ribs = Math.min(MAX_RIBS, Math.max(1, n));
    // a new rib count (layout change) shows the current target at once
    for (const t of this.tweens) { t.from = t.to = this.target; t.start = 0; t.dur = 1; }
    this.request();
  }

  /**
   * Turn every rib to `turns` (θ = −120° · turns). `instant` = no animation (reduced motion, the opening's start pose). Otherwise each rib starts after
   * `delay` + its share of the stagger (left → right) and takes `duration`, from wherever it is now.
   */
  turnTo(turns: number, o: { instant?: boolean; delay?: number; duration: number; stagger: number }) {
    const to = (-120 * turns * Math.PI) / 180;
    const now = performance.now();
    this.target = to;
    this.lastTurnAt = now;
    const n = this.ribs;
    for (let i = 0; i < MAX_RIBS; i++) {
      const t = this.tweens[i];
      const cur = this.angleAt(i, now);
      if (o.instant) {
        t.from = t.to = to;
        t.start = 0;
        t.dur = 1;
      } else {
        t.from = cur;
        t.to = to;
        t.start = now + (o.delay ?? 0) + Math.round((n > 1 ? i / (n - 1) : 0) * o.stagger * o.duration);
        t.dur = o.duration;
      }
    }
    this.request();
  }

  /** Every running turn jumps to its end (the opening being finished by input). */
  finish() {
    for (const t of this.tweens) { t.from = t.to; t.start = 0; t.dur = 1; }
    this.request();
  }

  /** Preview only: hold the turn at `ms` after it started (null = run normally). */
  hold(ms: number | null) {
    this.holdAt = ms;
    this.request();
  }

  private angleAt(i: number, now: number): number {
    const t = this.tweens[i];
    if (now <= t.start) return t.from;
    const p = (now - t.start) / t.dur;
    return p >= 1 ? t.to : t.from + (t.to - t.from) * EASE(p);
  }

  private moving(now: number): boolean {
    if (this.holdAt !== null) return false;
    for (let i = 0; i < this.ribs; i++) {
      const t = this.tweens[i];
      if (t.from !== t.to && now < t.start + t.dur) return true;
    }
    return false;
  }

  /** Draw on the next animation frame (and keep drawing while a turn is running). */
  request() {
    if (this.raf || this.disposed || this.lost) return;
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = () => {
    this.raf = 0;
    if (this.disposed || this.lost) return;
    const now = performance.now();
    try {
      this.render(this.holdAt !== null ? this.lastTurnAt + this.holdAt : now);
    } catch {
      // e.g. a picture WebGL may not read (cross-origin without CORS): stop here and let the hero fall back to its 2D renderer
      this.lost = true;
      this.onLostCb?.();
      return;
    }
    if (this.moving(now)) this.request();
  };

  private texture(src: Extract<FaceSource, { kind: "img" }>, live: FaceSource[]): WebGLTexture | null {
    const gl = this.gl;
    const hit = this.texs.get(src.el);
    if (hit) {
      hit.used = ++this.clock;
      return hit.tex;
    }
    const tex = gl.createTexture();
    if (!tex) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src.el);
    } catch (e) {
      // a cross-origin picture served without CORS cannot be used by WebGL: hand over to the 2D fallback
      gl.deleteTexture(tex);
      throw e;
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    let bytes = src.w * src.h * 4;
    if (this.gl2 && src.w > this.canvas.width * 1.5) {
      // a picture shown much smaller than its size (an original 2880 px frame on a 1440 px wall): mipmaps keep it as smooth as the 2D canvas'
      // downscaling. A saved size close to the wall's width (see frame-store framesFor) needs none, and skips the extra work.
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      bytes = Math.round(bytes * 1.34);
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    this.texs.set(src.el, { tex, bytes, used: ++this.clock });
    this.texBytes += bytes;
    this.evict(src.el, live);
    return tex;
  }

  private evict(keep: object, faces: FaceSource[]) {
    if (this.texBytes <= TEXTURE_BUDGET) return;
    const live = new Set<object>(faces.flatMap((s) => (s.kind === "img" ? [s.el] : [])));
    const old = [...this.texs.entries()].filter(([k]) => k !== keep && !live.has(k)).sort((a, b) => a[1].used - b[1].used);
    for (const [k, t] of old) {
      if (this.texBytes <= TEXTURE_BUDGET) break;
      this.gl.deleteTexture(t.tex);
      this.texs.delete(k);
      this.texBytes -= t.bytes;
    }
  }

  private render(now: number) {
    const gl = this.gl;
    const { w: W, h: H } = this;
    if (!W || !H) return;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CW); // the quads are clockwise on screen when they face the viewer (y flipped into clip space)
    gl.useProgram(this.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.enableVertexAttribArray(this.aUv);
    gl.vertexAttribPointer(this.aUv, 2, gl.FLOAT, false, 12, 0);
    gl.enableVertexAttribArray(this.aRib);
    gl.vertexAttribPointer(this.aRib, 1, gl.FLOAT, false, 12, 8);

    const n = this.ribs;
    const angles = new Float32Array(MAX_RIBS);
    for (let i = 0; i < n; i++) angles[i] = this.angleAt(i, now);
    gl.uniform1fv(this.loc.u_angles, angles);
    gl.uniform2f(this.loc.u_size, W, H);
    gl.uniform1f(this.loc.u_ribs, n);
    // depth: z_ndc = A + B / w, mapping the scene's depth range (a prism never reaches further than ~2 rib widths) onto −1…1
    const reach = 3 * (W / n) + 4;
    const wNear = (PERSPECTIVE - reach) / PERSPECTIVE, wFar = (PERSPECTIVE + reach) / PERSPECTIVE;
    const B = -2 / (1 / wNear - 1 / wFar), A = -1 - B / wNear;
    gl.uniform2f(this.loc.u_depth, A, B);
    gl.uniform3f(this.loc.u_ground, GROUND[0], GROUND[1], GROUND[2]);
    gl.uniform1i(this.loc.u_tex, 0);
    gl.activeTexture(gl.TEXTURE0);

    const faces = this.sources();
    faces.forEach((src, bi) => {
      if (src.kind === "blank") return;
      gl.uniform1f(this.loc.u_faceAngle, ((120 * bi) * Math.PI) / 180);
      if (src.kind === "img" && src.w > 0 && src.h > 0) {
        const tex = this.texture(src, faces);
        if (!tex) return;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        // cover: the picture scaled to fill the wall, centred
        const k = Math.max(W / src.w, H / src.h);
        const dw = src.w * k, dh = src.h * k;
        gl.uniform4f(this.loc.u_crop, W / dw, H / dh, (dw - W) / 2 / dw, (dh - H) / 2 / dh);
        gl.uniform1f(this.loc.u_mode, 1);
      } else {
        gl.uniform1f(this.loc.u_mode, 0);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6 * n);
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    if (!this.lost) {
      for (const t of this.texs.values()) this.gl.deleteTexture(t.tex);
      this.gl.deleteBuffer(this.buf);
      this.gl.deleteProgram(this.prog);
    }
    this.texs.clear();
  }
}
