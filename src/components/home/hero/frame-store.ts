import type { SequenceRef } from "@/content/types";

export function sequenceLength(seq: SequenceRef): number {
  return "frames" in seq ? seq.frames.length : seq.frameCount;
}

export function frameUrl(seq: SequenceRef, i: number): string {
  if ("frames" in seq) return seq.frames[i];
  return seq.pattern.replace("{n}", String(seq.startAt + i).padStart(seq.digits, "0"));
}

/** A small shared budget of downloads for the banners that are NOT on the wall (so three stores never add up to nine requests in flight). */
export class SharedSlots {
  private n = 0;
  private waiters = new Set<() => void>();
  constructor(private max: number) {}
  tryAcquire(): boolean {
    if (this.n >= this.max) return false;
    this.n++;
    return true;
  }
  release() {
    this.n--;
    this.waiters.forEach((w) => w());
  }
  onFree(w: () => void): () => void {
    this.waiters.add(w);
    return () => this.waiters.delete(w);
  }
}

type Options = {
  /** Max decoded frames kept in memory (keyframes + frame 0 are exempt from eviction). */
  maxDecoded: number;
  concurrency: number;
  /** Every Nth frame is a "keyframe" loaded early so a fast scrub still shows something close. */
  keyEvery: number;
  /** Frames loaded around the current one. */
  window: number;
  /** Do not fetch anything until `start()` (a banner that is not on the wall yet). */
  defer?: boolean;
  /** Shared budget used while this store is not the primary one (the banner on the wall is never limited by it). */
  slots?: SharedSlots;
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
  private started = true;
  /** Held while the hero is offscreen: nothing new is scheduled (requests already in flight finish, none is cancelled). */
  private held = false;
  private primary = true;
  private unsub: (() => void) | null = null;
  /** The frames around the current one (needed soon: high fetch priority); keyframes and far frames are background (low). */
  private near = new Set<number>();
  private opts: Options;
  /** Called when the staged loading has nothing left to fetch (used to warm the next banner one after another). */
  onIdle: (() => void) | null = null;
  readonly count: number;

  constructor(
    private seq: SequenceRef,
    private onChange: () => void,
    opts: Partial<Options> = {},
  ) {
    this.opts = { ...DEFAULTS, ...opts };
    this.started = !this.opts.defer;
    this.unsub = this.opts.slots?.onFree(() => this.pump()) ?? null;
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
    // A banner that is not on the wall keeps only frame 0 and its keyframes (a handful of decoded frames); the banner on the wall also gets the window around the
    // current frame. Together with trim() this bounds the decoded frames of ALL banners, not just of each.
    const background = !this.primary && !!this.opts.slots;
    const wanted: number[] = background ? [0] : [i];
    if (!background) {
      for (let d = 1; d <= this.opts.window; d++) {
        wanted.push(i + this.dir * d, i - this.dir * Math.ceil(d / 2));
      }
    }
    for (let k = 0; k < n; k += this.opts.keyEvery) wanted.push(k);
    wanted.push(n - 1);
    if (this.all && !background) for (let d = 1; d < n; d++) wanted.push(i + d, i - d); // then everything else, nearest first
    this.near = background ? new Set() : new Set(wanted.slice(0, 1 + 2 * this.opts.window));
    this.queue = wanted.filter((k) => k >= 0 && k < n && !this.imgs.has(k) && !this.pending.has(k));
    this.pump();
  }

  /** Drop everything except keyframes (called when a banner goes off-stage). */
  trim() {
    for (const k of [...this.imgs.keys()]) {
      if (k !== 0 && k % this.opts.keyEvery !== 0) this.imgs.delete(k);
    }
  }

  /** Begin the staged loading of a deferred store (idempotent). */
  start() {
    if (this.started || this.disposed) return;
    this.started = true;
    this.focus(this.cur, 0);
  }

  /** The banner on the wall loads with its own concurrency; the others only through the shared budget. */
  setPrimary(v: boolean) {
    if (this.primary === v) return;
    this.primary = v;
    if (this.started && !this.disposed) this.focus(this.cur, 0);
  }

  /** Pause/resume scheduling of new downloads (the hero going off/on screen). In-flight requests are never cancelled. */
  hold(v: boolean) {
    if (this.held === v) return;
    this.held = v;
    if (!v) this.pump();
  }

  private pump() {
    if (!this.started || this.held) return;
    while (!this.disposed && this.active < this.opts.concurrency && this.queue.length) {
      const viaSlots = !this.primary && !!this.opts.slots;
      if (viaSlots && !this.opts.slots!.tryAcquire()) break;
      const k = this.queue.shift()!;
      if (this.imgs.has(k) || this.pending.has(k) || this.failed.has(k)) { if (viaSlots) this.opts.slots!.release(); continue; }
      this.load(k, viaSlots);
    }
    if (this.active === 0 && !this.queue.length) this.onIdle?.();
  }

  private load(k: number, viaSlots = false) {
    this.pending.add(k);
    this.active++;
    const im = new Image();
    im.decoding = "async";
    im.fetchPriority = this.near.has(k) ? "high" : "low";
    const done = (ok: boolean) => {
      this.pending.delete(k);
      this.active--;
      if (viaSlots) this.opts.slots!.release();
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
    im.onload = () => (im.decode ? im.decode().then(() => done(true), () => done(true)) : done(true));
    im.onerror = () => done(false);
    im.src = frameUrl(this.seq, k);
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
    this.unsub?.();
    this.imgs.clear();
    this.queue = [];
  }
}
