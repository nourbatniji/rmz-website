import type { HeroBanner } from "@/content/types";
import { FrameStore, corsReady, pickPoster } from "./frame-store";
import type { FaceSource, PrismGL } from "./prism-gl";

const SETTLE_MS = 1800; // longer than the prism transition: the outgoing face stays rendered until then

/**
 * Renders the prism faces.
 *
 *  - ONE shared normalised progress (0–1, from the global page scroll) drives every banner;
 *    each banner maps it to its own frame count: frame = round(progress × (count − 1)).
 *  - Each banner is drawn once per update into an offscreen canvas (fixed cover crop), then sliced
 *    across its rib canvases, so every rib of a face always shows the same frame, correctly aligned.
 *  - Only the active face (plus the outgoing one during a prism transition) is redrawn;
 *    nothing is drawn while the hero is offscreen. On return the current frame is drawn immediately.
 *
 * Two renderers share this frame logic: the WebGL renderer (./prism-gl: one canvas, the rib rotation animated there) and, only where WebGL is not available,
 * the 2D renderer below (one canvas per rib face, rotated by CSS 3D transforms).
 */
export class PrismEngine {
  // 2D renderer only: the offscreen canvas each face is composed in before it is sliced across the rib canvases (created on first use, never in WebGL mode)
  private offEl: HTMLCanvasElement | null = null;
  private offCtxEl: CanvasRenderingContext2D | null = null;
  private get off(): HTMLCanvasElement {
    if (!this.offEl) {
      this.offEl = document.createElement("canvas");
      this.offEl.width = Math.max(1, Math.round(this.w * this.dpr));
      this.offEl.height = Math.max(1, Math.round(this.h * this.dpr));
    }
    return this.offEl;
  }
  private get offCtx(): CanvasRenderingContext2D {
    return (this.offCtxEl ??= this.off.getContext("2d")!);
  }
  private grid: HTMLCanvasElement[][] = [];
  private stores: (FrameStore | null)[];
  private posters: (HTMLImageElement | null)[];
  private frames: number[];
  private w = 0;
  private h = 0;
  private dpr = 1;
  private progress = 0;
  private active = 0;
  private leaving = -1;
  private leaveTimer = 0;
  private visible = true;
  private raf = 0;
  private dirty = new Set<number>();
  private disposed = false;
  private painted = false;
  private shown: (HTMLImageElement | null)[];
  private blank = -1; // opening only: this face is drawn empty (transparent) so the wall shows nothing until the prism turns the real faces into view
  private font = "sans-serif";

  private sequencesStarted = false;
  private posterFailed = new Set<number>();
  private posterDone: Promise<void>[] = [];
  private gl: PrismGL | null = null;
  private placeholders = new Map<number, HTMLCanvasElement>();
  private viewportKnown = false;
  private posterReady = false;
  private readonly frameWidth: number;
  private readonly firstPoster: (() => string) | null;

  /** The homepage defers sequence setup until the first hero image is decoded. */
  constructor(
    private banners: HeroBanner[],
    private onFirstPaint: () => void,
    opts: { deferSequences?: boolean; frameWidth?: number; firstPoster?: () => string } = {},
  ) {
    this.frameWidth = opts.frameWidth ?? 0;
    this.firstPoster = opts.firstPoster ?? null;
    this.font = getComputedStyle(document.body).fontFamily || "sans-serif";
    this.frames = banners.map(() => 0);
    this.shown = banners.map(() => null);
    // The poster of the banner on the wall loads at once; the others at idle or when selected (see createStores / setActive).
    this.posters = banners.map(() => null);
    this.loadPoster(this.active);
    this.stores = banners.map(() => null);
    if (!opts.deferSequences) this.createStores();
    // Test-only hook, compiled out unless the build sets NEXT_PUBLIC_HERO_DEBUG=1.
    if (process.env.NEXT_PUBLIC_HERO_DEBUG === "1") {
      (window as unknown as { __rmzHero?: unknown }).__rmzHero = () => ({
        progress: this.progress,
        active: this.active,
        frames: [...this.frames],
        visible: this.visible,
        counts: this.stores.map((s) => s?.count ?? 0),
      });
    }
  }

  /** Starts fetching a banner's poster (idempotent); resolves when it has loaded and been decoded, or failed. The smallest saved size that covers the wall. */
  private loadPoster(bi: number): Promise<void> {
    const b = this.banners[bi];
    if (!b?.poster) return Promise.resolve();
    const known = this.posterDone[bi];
    if (known) return known;
    // banner 1's poster is already in the page (the hero's <img>, chosen from the same sizes): reuse exactly that file
    const src = (bi === 0 && this.firstPoster?.()) || pickPoster(b, this.frameWidth);
    const im = new Image();
    im.decoding = "async";
    if (corsReady(src)) im.crossOrigin = "anonymous"; // WebGL may only read pictures fetched with CORS (same request mode as the page's own poster)
    const done = new Promise<void>((resolve) => {
      // decoded off the main thread before it is drawn: drawing an undecoded picture stalls the frame while the browser decodes it synchronously
      const ok = () => { this.mark(bi); resolve(); };
      im.onload = () => (im.decode ? im.decode().then(ok, ok) : ok());
      im.onerror = () => { this.posterFailed.add(bi); this.mark(bi); resolve(); };
    });
    im.src = src;
    this.posters[bi] = im;
    this.posterDone[bi] = done;
    return done;
  }

  /** Start loading the frame sequences (staged: frame 0, keyframes, nearest first — see FrameStore). Idempotent. */
  startSequences() {
    if (this.sequencesStarted || this.disposed) return;
    this.createStores();
    this.syncFrames();
    this.markStage();
  }

  /** The banner whose pictures matter now: the one on the wall — except during the opening, when the face on the wall is the empty one and the banner about to
   *  turn in is the next face (the hidden banners must not be fetched just because the opening holds the prism one face early). */
  private lead(): number {
    return this.active === this.blank ? (this.active + 1) % this.banners.length : this.active;
  }

  private createStores() {
    this.sequencesStarted = true;
    const lead = this.lead();
    // Keep a single still ready for each turn, even on slow connections. Never warm a hidden sequence.
    const posters = this.loadPoster(lead);
    const loadStills = () => {
      if (!this.disposed) this.banners.forEach((_, bi) => this.loadPoster(bi));
    };
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(loadStills, { timeout: 4000 });
    else window.setTimeout(loadStills, 1500);
    this.stores = this.banners.map((b, bi) => b.sequence
      ? new FrameStore(b.sequence, () => this.mark(bi), { width: this.frameWidth })
      : null);
    void Promise.race([posters, new Promise<void>((r) => window.setTimeout(r, 2500))]).then(() => {
      if (this.disposed) return;
      this.posterReady = true;
      this.syncLoading();
    });
  }

  private syncLoading() {
    const lead = this.viewportKnown && this.visible && this.posterReady ? this.lead() : -1;
    this.stores.forEach((store, bi) => store?.setEnabled(bi === lead, this.frameFor(bi)));
  }

  /** WebGL mode: one canvas for the whole wall (instead of setCanvases). */
  setGL(gl: PrismGL | null) {
    this.gl = gl;
    gl?.resize(this.w, this.h, this.dpr);
    this.markStage();
  }

  /** The rib rotation (WebGL mode only; the 2D renderer is rotated by CSS). */
  turnTo(turns: number, o: { instant?: boolean; delay?: number; duration: number; stagger: number }) {
    this.gl?.turnTo(turns, o);
  }

  finishTurn() {
    this.gl?.finish();
  }

  holdTurn(ms: number | null) {
    this.gl?.hold(ms);
  }

  setRibs(n: number) {
    this.gl?.setRibs(n);
  }

  setCanvases(grid: HTMLCanvasElement[][]) {
    this.grid = grid;
    this.sizeCanvases();
    this.markStage();
  }

  resize(w: number, h: number, dpr: number) {
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w;
    this.h = h;
    this.dpr = Math.min(dpr, 1.5);
    if (this.offEl) {
      this.offEl.width = Math.max(1, Math.round(w * this.dpr));
      this.offEl.height = Math.max(1, Math.round(h * this.dpr));
    }
    this.gl?.resize(w, h, dpr);
    this.sizeCanvases();
    this.markStage();
  }

  /** Shared normalised page-scroll progress (0..1). Never changes on banner change. */
  setProgress(p: number) {
    this.progress = Math.min(1, Math.max(0, p));
    this.syncFrames();
  }

  /** Opening only: face `face` is left empty (transparent) until cleared with null. Nothing else about rendering changes. */
  setBlankFace(face: number | null) {
    const prev = this.blank;
    this.blank = face ?? -1;
    for (const f of [prev, this.blank]) {
      if (f < 0) continue;
      this.shown[f] = null;
      this.mark(f);
    }
  }

  /** Which banner faces the viewer. Does not touch progress. */
  setActive(i: number) {
    if (i === this.active) return;
    this.leaving = this.active;
    this.active = i;
    clearTimeout(this.leaveTimer);
    this.leaveTimer = window.setTimeout(() => {
      const gone = this.leaving;
      this.leaving = -1;
      if (gone >= 0 && gone !== this.lead()) this.stores[gone]?.trim();
    }, SETTLE_MS);
    this.loadPoster(this.lead());
    this.syncLoading();
    this.syncFrames();
    this.markStage();
  }

  /** Hero on/off screen. Offscreen = no loading, no drawing; onscreen = draw the correct frame now. */
  setVisible(v: boolean) {
    if (this.viewportKnown && v === this.visible) return;
    this.viewportKnown = true;
    this.visible = v;
    this.syncLoading();
    if (v) {
      this.syncFrames();
      this.markStage();
    }
  }

  private stage(): number[] {
    return this.leaving >= 0 && this.leaving !== this.active ? [this.active, this.leaving] : [this.active];
  }

  private markStage() {
    this.stage().forEach((b) => this.mark(b));
  }

  private mark(b: number) {
    if (this.disposed) return;
    this.dirty.add(b);
    if (!this.visible) return;
    if (this.gl) {
      this.gl.request();
      return;
    }
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }

  private frameFor(b: number): number {
    const n = this.stores[b]?.count ?? 0;
    return n > 1 ? Math.round(this.progress * (n - 1)) : 0;
  }

  private syncFrames() {
    if (!this.visible) return;
    for (const b of this.stage()) {
      const f = this.frameFor(b);
      if (f !== this.frames[b]) {
        const dir = f - this.frames[b];
        this.frames[b] = f;
        this.stores[b]?.focus(f, dir);
        this.mark(b);
      }
    }
  }

  private sizeCanvases() {
    const ribs = this.grid[0]?.length ?? 0;
    if (!ribs || !this.w) return;
    const rw = Math.max(1, Math.round((this.w / ribs) * this.dpr));
    const rh = Math.max(1, Math.round(this.h * this.dpr));
    for (const row of this.grid) {
      for (const c of row) {
        if (c.width !== rw || c.height !== rh) {
          c.width = rw;
          c.height = rh;
        }
      }
    }
  }

  private ctxs = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D | null>();
  private shade: { w: number; g: CanvasGradient } | null = null;
  private ctx2d(c: HTMLCanvasElement) {
    if (!this.ctxs.has(c)) this.ctxs.set(c, c.getContext("2d"));
    return this.ctxs.get(c) ?? null;
  }
  private ribShade(ctx: CanvasRenderingContext2D, w: number): CanvasGradient {
    if (this.shade?.w === w) return this.shade.g;
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, "rgba(255,255,255,.05)");
    g.addColorStop(0.4, "rgba(255,255,255,0)");
    g.addColorStop(1, "rgba(0,0,0,.14)");
    this.shade = { w, g };
    return g;
  }

  private draw() {
    if (this.disposed || !this.visible || !this.w || !this.grid.length) return;
    const todo = [...this.dirty].filter((b) => this.stage().includes(b));
    this.dirty.clear();
    for (const bi of todo) {
      const row = this.grid[bi];
      if (!row) continue;
      if (bi === this.blank) {
        row.forEach((c) => this.ctx2d(c)?.clearRect(0, 0, c.width, c.height));
        continue;
      }
      this.compose(bi);
      const n = row.length;
      const sw = this.off.width / n;
      row.forEach((c, i) => {
        const ctx = this.ctx2d(c);
        if (!ctx) return;
        ctx.drawImage(this.off, i * sw, 0, sw, this.off.height, 0, 0, c.width, c.height);
        // subtle per-rib shading so the wall reads as ribbed (as in the approved canvas); one gradient per rib width, reused
        ctx.fillStyle = this.ribShade(ctx, c.width);
        ctx.fillRect(0, 0, c.width, c.height);
      });
    }
    if (!this.painted && todo.length) {
      this.painted = true;
      this.onFirstPaint();
    }
  }

  /**
   * The picture a face shows now. The requested frame if it is decoded; while it is still loading keep showing the LAST RENDERED frame (never a blank or a
   * jump to some other frame); only before anything was rendered fall back to the nearest valid frame, then the poster.
   * "ground" = the dark hero ground (a poster still on its way); "placeholder" = no picture at all, or it failed to load.
   */
  private pick(bi: number): { img: HTMLImageElement } | "ground" | "placeholder" {
    const store = this.stores[bi];
    const exact = store && store.usable ? store.get(this.frames[bi]) : null;
    const frame = exact ?? this.shown[bi] ?? (store && store.usable ? store.best(this.frames[bi]) : null);
    const poster = this.posters[bi];
    const img = frame ?? (poster && poster.naturalWidth > 0 ? poster : null);
    if (img && (exact || !this.shown[bi])) this.shown[bi] = img;
    if (img) return { img };
    const b = this.banners[bi];
    if ((b.poster || b.sequence) && !this.posterFailed.has(bi) && !(store && !store.usable && !b.poster)) return "ground";
    return "placeholder";
  }

  /** WebGL mode: what each of the three faces shows (called by the renderer for every frame it draws). */
  faceSources(): FaceSource[] {
    const stage = this.stage();
    this.dirty.clear();
    const out = this.banners.map((b, bi): FaceSource => {
      if (bi === this.blank) return { kind: "blank" };
      // faces that are not turned towards the viewer keep what they last showed (as the 2D canvases did)
      const p = stage.includes(bi) ? this.pick(bi) : this.shown[bi] ? { img: this.shown[bi]! } : this.pick(bi);
      if (p === "ground") return { kind: "ground" };
      if (p === "placeholder") {
        let c = this.placeholders.get(bi);
        if (!c) {
          c = document.createElement("canvas");
          c.width = 1280;
          c.height = 800;
          const ctx = c.getContext("2d");
          if (ctx) this.placeholder(ctx, b, c.width, c.height);
          this.placeholders.set(bi, c);
        }
        return { kind: "img", el: c, w: c.width, h: c.height };
      }
      return { kind: "img", el: p.img, w: p.img.naturalWidth, h: p.img.naturalHeight };
    });
    // the first frame the renderer draws counts as painted, even when the face in front is the opening's empty one (as with the 2D canvases): the loader and the
    // opening wait for this signal, and the opening starts precisely from that empty front face
    if (!this.painted) {
      this.painted = true;
      queueMicrotask(() => { if (!this.disposed) this.onFirstPaint(); });
    }
    return out;
  }

  /** Fixed "cover" crop for every frame, so only the pixels change — never position or scale. */
  private compose(bi: number) {
    const ctx = this.offCtx;
    const W = this.off.width;
    const H = this.off.height;
    const p = this.pick(bi);
    if (typeof p === "object") {
      const img = p.img;
      ctx.fillStyle = "#0F0F0E";
      ctx.fillRect(0, 0, W, H);
      const k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
      const dw = img.naturalWidth * k;
      const dh = img.naturalHeight * k;
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
      return;
    }
    if (p === "ground") {
      ctx.fillStyle = "#0F0F0E";
      ctx.fillRect(0, 0, W, H);
      return;
    }
    this.placeholder(ctx, this.banners[bi], W, H);
  }

  /** Last-resort labelled placeholder (no sequence, no poster). */
  private placeholder(ctx: CanvasRenderingContext2D, b: HeroBanner, W: number, H: number) {
    ctx.fillStyle = "#1a1a18";
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, b.accent);
    g.addColorStop(1, "#0F0F0E");
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#F3E8CC";
    ctx.font = `900 ${Math.round(H * 0.22)}px ${this.font}`;
    ctx.fillText(b.number, W * 0.05, H * 0.5);
    ctx.font = `600 ${Math.round(14 * this.dpr)}px ${this.font}`;
    ctx.fillText(`DEV PLACEHOLDER · ${b.label.toUpperCase()} · NO SEQUENCE OR POSTER`, W * 0.05, H * 0.58);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.leaveTimer);
    this.stores.forEach((s) => s?.dispose());
    this.gl = null;
  }
}
