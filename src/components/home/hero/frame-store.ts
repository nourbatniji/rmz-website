import type { HeroBanner, SequenceRef } from "@/content/types";

export function sequenceLength(seq: SequenceRef): number {
  return "frames" in seq ? seq.frames.length : seq.frameCount;
}

/**
 * The frame list to load for a wall `width` device pixels wide: the smallest saved size (see SequenceField: 960 / 1600 px copies made at upload) that is at
 * least that wide, else the original frames. A size with a different frame count is ignored. `width` 0 = the original frames.
 */
export function framesFor(seq: SequenceRef, width: number): string[] | null {
  if (!("frames" in seq)) return null;
  if (width > 0 && seq.sizes?.length) {
    const fit = seq.sizes.filter((s) => s.width >= width && s.frames.length === seq.frames.length).sort((a, b) => a.width - b.width)[0];
    if (fit) return fit.frames;
  }
  return seq.frames;
}

export function frameUrl(seq: SequenceRef, i: number, width = 0): string {
  const list = framesFor(seq, width);
  if (list) return list[i];
  const p = seq as Extract<SequenceRef, { pattern: string }>;
  return p.pattern.replace("{n}", String(p.startAt + i).padStart(p.digits, "0"));
}

/**
 * True when the browser may hand this picture to WebGL: this site's own files, and the Vercel Blob stores (they answer every GET with
 * Access-Control-Allow-Origin: *). Pictures on any other host keep the 2D renderer, which can draw them without CORS.
 */
export function corsReady(url: string): boolean {
  if (!url) return true;
  try {
    const u = new URL(url, window.location.href);
    return u.origin === window.location.origin || u.hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

/** The poster file for a wall `width` device pixels wide: the smallest saved size at least that wide, else the original. */
export function pickPoster(b: HeroBanner, width: number): string {
  const src = b.poster?.src ?? "";
  if (width > 0 && b.posterSizes?.length) {
    const fit = b.posterSizes.filter((s) => s.width >= width && (!s.from || s.from === src)).sort((a, c) => a.width - c.width)[0];
    if (fit) return fit.src;
  }
  return src;
}

type Options = {
  /** Max decoded frames kept in memory (keyframes + frame 0 are exempt from eviction). */
  maxDecoded: number;
  concurrency: number;
  /** Every Nth frame is a "keyframe" loaded early so a fast scrub still shows something close. */
  keyEvery: number;
  /** Frames loaded around the current one. */
  window: number;
  /** Device-pixel width of the wall: picks the smallest saved frame size that covers it. */
  width?: number;
};

/** Sequences up to this many frames are loaded completely in the background (nearest frames first). */
const SMALL_SEQUENCE = 30;

const DEFAULTS: Options = { maxDecoded: 20, concurrency: 3, keyEvery: 10, window: 5 };

/**
 * Staged, memory-bounded frame loader for ONE banner.
 *  1. frame 0 immediately, 2. keyframes in the background, 3. a window around the current frame.
 * A missing/failed frame never blanks the picture: `best()` returns the nearest valid frame.
 */
export class FrameStore {
  private imgs = new Map<number, HTMLImageElement>();
  private pending = new Set<number>();
  private failed = new Set<number>();
  private queue: number[] = [];
  private active = 0;
  private cur = 0;
  private dir = 1;
  private disposed = false;
  private all = false;
  private enabled = false;
  /** The frames around the current one (needed soon: high fetch priority); keyframes and far frames are background (low). */
  private near = new Set<number>();
  private opts: Options;
  readonly count: number;

  constructor(
    private seq: SequenceRef,
    private onChange: () => void,
    opts: Partial<Options> = {},
  ) {
    this.opts = { ...DEFAULTS, ...opts };
    this.count = sequenceLength(seq);
    // A short sequence is small enough to keep entirely: load every frame in the background and never evict.
    this.all = this.count <= SMALL_SEQUENCE;
    if (this.all) this.opts.maxDecoded = Math.max(this.opts.maxDecoded, this.count);
    this.focus(0, 1);
  }

  /** True while the sequence can still produce something (some frame loaded, or loading is in flight). */
  get usable(): boolean {
    return this.count > 0 && (this.imgs.size > 0 || this.pending.size > 0 || this.queue.length > 0);
  }

  /** The decoded frame `i` itself, or null while it is still loading. */
  get(i: number): HTMLImageElement | null {
    return this.imgs.get(i) ?? null;
  }

  /** Nearest valid frame to `i` (ties prefer the earlier one), else null. */
  best(i: number): HTMLImageElement | null {
    const hit = this.imgs.get(i);
    if (hit) return hit;
    for (let d = 1; d < this.count; d++) {
      const a = this.imgs.get(i - d);
      if (a) return a;
      const b = this.imgs.get(i + d);
      if (b) return b;
    }
    return null;
  }

  /** Tell the store which frame is wanted so it can prioritise what to load. */
  focus(i: number, dir: number) {
    this.cur = i;
    if (dir) this.dir = dir > 0 ? 1 : -1;
    const n = this.count;
    if (!this.enabled || this.disposed) return;
    const wanted = [i];
    for (let d = 1; d <= this.opts.window; d++) {
      wanted.push(i + this.dir * d, i - this.dir * Math.ceil(d / 2));
    }
    for (let k = 0; k < n; k += this.opts.keyEvery) wanted.push(k);
    wanted.push(n - 1);
    if (this.all) for (let d = 1; d < n; d++) wanted.push(i + d, i - d); // then everything else, nearest first
    this.near = new Set(wanted.slice(0, 1 + 2 * this.opts.window));
    this.queue = wanted.filter((k) => k >= 0 && k < n && !this.imgs.has(k) && !this.pending.has(k));
    this.pump();
  }

  /** Drop everything except keyframes (called when a banner goes off-stage). */
  trim() {
    for (const k of [...this.imgs.keys()]) {
      if (k !== 0 && k % this.opts.keyEvery !== 0) this.imgs.delete(k);
    }
  }

  /** Only the selected, visible banner can schedule frames. Let already issued requests finish. */
  setEnabled(enabled: boolean, frame: number) {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.queue = [];
    if (enabled) this.focus(frame, 0);
  }

  private pump() {
    while (this.enabled && !this.disposed && this.active < this.opts.concurrency && this.queue.length) {
      const k = this.queue.shift()!;
      if (this.imgs.has(k) || this.pending.has(k) || this.failed.has(k)) continue;
      this.load(k);
    }
  }

  private load(k: number) {
    this.pending.add(k);
    this.active++;
    const im = new Image();
    im.decoding = "async";
    const url = frameUrl(this.seq, k, this.opts.width ?? 0);
    if (corsReady(url)) im.crossOrigin = "anonymous"; // CORS where the host allows it: the WebGL renderer can read the picture, the 2D one does not mind
    im.fetchPriority = this.near.has(k) ? "high" : "low";
    const done = (ok: boolean) => {
      this.pending.delete(k);
      this.active--;
      if (this.disposed) return;
      if (ok) {
        this.imgs.set(k, im);
        this.evict();
        this.onChange();
      } else {
        this.failed.add(k); // keep showing the nearest valid frame
      }
      this.pump();
      if (!ok) this.onChange(); // lets the engine re-check `usable` and fall back to the poster
    };
    // decoded off the main thread before the frame is used: drawing an undecoded picture would decode it synchronously on the main thread
    im.onload = () => (im.decode ? im.decode().then(() => done(true), () => done(true)) : done(true));
    im.onerror = () => done(false);
    im.src = url;
  }

  private evict() {
    while (this.imgs.size > this.opts.maxDecoded) {
      let worst = -1;
      let dist = -1;
      for (const k of this.imgs.keys()) {
        if (k === 0 || k % this.opts.keyEvery === 0) continue;
        const d = Math.abs(k - this.cur);
        if (d > dist) {
          dist = d;
          worst = k;
        }
      }
      if (worst < 0) return;
      this.imgs.delete(worst);
    }
  }

  dispose() {
    this.disposed = true;
    this.imgs.clear();
    this.queue = [];
  }
}
