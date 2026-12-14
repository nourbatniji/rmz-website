/**
 * RMZ logo choreography, measured from the motion reference (rmz_3.mp4: 25 fps, 6.04 s) and applied to the supplied PDF artwork.
 * Start/duration/easing of every property were fitted to per-frame measurements of the reference (square areas and edges, outline
 * progress along the letter silhouettes, fill-wipe coverage per piece, wordmark and ® offsets); easings are cubic-bezier fits.
 * Times are in seconds from the start of the sequence.
 *
 * Played with the browser's own Web Animations API (no animation library): every tween is one Element.animate() call with the same start, duration,
 * easing and values the GSAP version used, all started on the same clock, so the motion is identical frame for frame. GSAP's named eases have exact
 * cubic-bezier equivalents: power1.in (p²) = cubic-bezier(1/3, 0, 2/3, 1/3), power2.out (1 − (1 − p)³) = cubic-bezier(1/3, 1, 2/3, 1).
 * The result is a small paused timeline (play / pause / time / call / revert). It knows nothing about page loading.
 */

export const LOGO_DURATION = 6.04;
/**
 * The time at which every part has settled: the complete lockup is at rest from here (the last movement, the ® travel, ends at 3.895 s).
 * Everything after it in the reference is a pure hold, so a consumer that has to wait (e.g. the page loader) pauses here instead of replaying.
 */
export const LOGO_RESOLVED_AT = 3.9;

export type Phase = { id: string; label: string; at: number };
/** Phase markers (start times) for the scrubber. */
export const PHASES: readonly Phase[] = [
  { id: "orange", label: "Orange square", at: 0.14 },
  { id: "squares", label: "Squares spread", at: 0.72 },
  { id: "outlines", label: "Outlines draw", at: 0.72 },
  { id: "fills", label: "Fills wipe in", at: 1.44 },
  { id: "lockup", label: "Wordmark + ®", at: 2.4 },
  { id: "hold", label: "Hold", at: LOGO_RESOLVED_AT },
];

/** Logo units (PDF 1080 space). */
const SQUARE_PITCH = 62.44; // orange x 433.42 -> yellow x 370.98 (yellow) / green x 495.87 (green)
const LOCKUP_OFFSET = 86.3; // the lockup starts with the orange square centred on the canvas (454.3 -> 540.6)
const WORDMARK_START = -200; // fully hidden behind the Z (needs <= -186)
const REG_START = { x: 38, y: 45 }; // ® starts hidden behind the r's corner

const bez = (x1: number, y1: number, x2: number, y2: number) => `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
const POWER1_IN = "cubic-bezier(0.3333333, 0, 0.6666667, 0.3333333)";
const POWER2_OUT = "cubic-bezier(0.3333333, 1, 0.6666667, 1)";

/** The paused logo timeline (the subset of a GSAP timeline the page loader uses). Times in seconds. */
export interface LogoTimeline {
  /** Play from `from` (default 0). */
  play(from?: number): void;
  /** Pause, optionally at time `at`. */
  pause(at?: number): void;
  /** Jump to `t` and stay paused there. */
  time(t: number): void;
  /** Run `cb` once when playback reaches `at`. */
  call(cb: () => void, at: number): void;
  /** Stop everything and put the svg back as it was rendered. */
  revert(): void;
}

export function buildLogoTimeline(svg: SVGSVGElement): LogoTimeline {
  const part = (name: string): SVGElement => {
    const el = svg.querySelector<SVGElement>(`[data-part="${name}"]`);
    if (!el) throw new Error(`logo-timeline: missing [data-part="${name}"]`);
    return el;
  };
  const parts = (name: string): SVGElement[] => Array.from(svg.querySelectorAll<SVGElement>(`[data-part="${name}"]`));

  const anims: Animation[] = [];
  const undo: Array<() => void> = [];
  /** One tween: from `at` for `dur` seconds; held at its first values before it starts and at its last values after it ends (as GSAP's fromTo). */
  const tween = (els: SVGElement | SVGElement[], frames: Keyframe[], at: number, dur: number, easing: string) => {
    for (const el of Array.isArray(els) ? els : [els]) {
      const a = el.animate(frames, { delay: at * 1000, duration: dur * 1000, easing, fill: "both" });
      a.pause();
      a.currentTime = 0;
      anims.push(a);
    }
  };
  /** Transforms in the svg's own units, about the element's own box (GSAP's SVG transform origin). */
  const box = (el: SVGElement, origin = "0 0") => {
    const st = el.style;
    const prev = [st.transformBox, st.transformOrigin];
    st.transformBox = "fill-box";
    st.transformOrigin = origin;
    undo.push(() => {
      st.transformBox = prev[0];
      st.transformOrigin = prev[1];
    });
  };

  /** stroke-dash "draw": 0 -> 1 along the path (pathLength is normalised to 1 in the markup). */
  const draw = (el: SVGElement, at: number, dur: number, easing: string) => {
    tween(el, [
      { strokeDasharray: "1px 1px", strokeDashoffset: "1px" },
      { strokeDasharray: "1px 1px", strokeDashoffset: "0px" },
    ], at, dur, easing);
  };
  /** A mask rectangle grows down from its top edge to `to` units tall (its height is set to `to` and it is scaled from 0 about its top). */
  const grow = (els: SVGElement[], to: number, at: number, dur: number, easing: string) => {
    for (const el of els) {
      const prev = el.getAttribute("height");
      el.setAttribute("height", String(to));
      undo.push(() => (prev === null ? el.removeAttribute("height") : el.setAttribute("height", prev)));
      box(el, "50% 0");
    }
    tween(els, [{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], at, dur, easing);
  };
  const reveal = (els: SVGElement[], at: number) => {
    tween(els, [{ opacity: 0, visibility: "hidden" }, { opacity: 1, visibility: "visible" }], at, 0.001, "linear");
  };
  const moveX = (el: SVGElement, from: number, at: number, dur: number, easing: string) => {
    box(el);
    tween(el, [{ transform: `translate(${from}px, 0px)` }, { transform: "translate(0px, 0px)" }], at, dur, easing);
  };

  // ── 1. lockup re-centring: starts offset right (orange square on the canvas centre), glides to the true layout ──
  moveX(part("lockup"), LOCKUP_OFFSET, 2.388, 1.058, bez(0.36, 0, 0, 0.97));

  // ── 2. orange square grows from a point at its own centre ──
  const orange = part("orange");
  box(orange, "50% 50%");
  tween(orange, [{ transform: "scale(0.001)" }, { transform: "scale(1)" }], 0.142, 0.539, bez(0.25, 0.91, 0.69, 0.82));

  // ── 3. yellow and green slide out from behind the orange square, one pitch each ──
  reveal([part("yellow"), part("green")], 0.7);
  moveX(part("yellow"), SQUARE_PITCH, 0.722, 0.809, bez(0.27, 0.26, 0.02, 0.89));
  moveX(part("green"), -SQUARE_PITCH, 0.722, 0.809, bez(0.27, 0.26, 0.02, 0.89));

  // ── 4. hairline outlines draw on, each starting where the reference starts it (r: top-right end going left; m: top-left going down; Z: top-left going right) ──
  draw(part("outline-r"), 0.895, 0.778, POWER1_IN);
  draw(part("outline-m"), 1.069, 0.997, POWER1_IN);
  draw(part("outline-z"), 1.21, 1.008, bez(0.24, 0.07, 0.15, 0.04));
  // outlines are scaffolding: they leave once the fills have covered them, so the final frame is exactly the artwork
  tween(part("outlines"), [{ opacity: 1 }, { opacity: 0 }], 2.75, 0.25, "linear");

  // ── 5. fills ──
  // r: wipe along its centre-line, right end -> round the corner -> bottom of the stem
  draw(part("wipe-r"), 1.432, 1.212, bez(0.27, 0.16, 0.01, 0.92));
  // m: top bar thickens down from its top edge, then the three legs wipe downward
  grow(parts("wipe-bar"), 44, 1.9, 0.224, POWER1_IN); // mask edge sits 1.5 units above the bar so it never coincides with the artwork edge
  grow([part("wipe-legs")], 68, 2.127, 0.487, bez(0.14, 0.26, 0.27, 0.7));
  // Z: top bar right -> left, diagonal top-right -> bottom-left (45° leading edge), bottom bar left -> right
  draw(part("wipe-zt"), 1.984, 0.692, bez(0.27, 0, 0.39, 0.85));
  draw(part("wipe-zd"), 2.078, 0.883, bez(0.31, 0.37, 0.3, 1));
  draw(part("wipe-zb"), 2.103, 0.861, POWER2_OUT);

  // ── 6. ® glides out from behind the r's corner (diagonal up-left, long ease-out) ──
  const reg = part("reg");
  reveal([reg], 2.412);
  box(reg);
  tween(reg, [{ transform: `translate(${REG_START.x}px, ${REG_START.y}px)` }, { transform: "translate(0px, 0px)" }], 2.412, 1.483, bez(0.37, 0, 0.03, 0.89));

  // ── 7. wordmark slides out from behind the Z's right edge ──
  moveX(part("wordmark"), WORDMARK_START, 2.558, 1.004, bez(0.12, 0.68, 0.27, 1));

  // All tweens share one clock: they are started together (same startTime) and seeked together.
  let calls: Array<{ at: number; cb: () => void; done: boolean }> = [];
  let timers: number[] = [];
  const clearTimers = () => {
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
  };
  const seek = (t: number) => anims.forEach((a) => (a.currentTime = Math.max(0, t) * 1000));

  return {
    play(from = 0) {
      clearTimers();
      const now = document.timeline.currentTime;
      const start = (typeof now === "number" ? now : performance.now()) - from * 1000;
      anims.forEach((a) => {
        a.startTime = start; // plays it, on exactly the same clock as all the others
      });
      for (const c of calls) {
        if (c.done || c.at < from) continue;
        // fired from the tweens' own clock: whichever comes first, the frame at `at` or a timer as a fallback
        const fire = () => {
          if (c.done) return;
          c.done = true;
          c.cb();
        };
        const probe = svg.animate([], { duration: Math.max(0, c.at - from) * 1000 });
        probe.onfinish = fire;
        anims.push(probe);
        timers.push(window.setTimeout(fire, Math.max(0, c.at - from) * 1000 + 250));
      }
    },
    pause(at) {
      clearTimers();
      anims.forEach((a) => a.pause());
      if (typeof at === "number") seek(at);
    },
    time(t) {
      clearTimers();
      anims.forEach((a) => a.pause());
      seek(t);
    },
    call(cb, at) {
      calls.push({ at, cb, done: false });
    },
    revert() {
      clearTimers();
      calls = [];
      anims.splice(0).forEach((a) => a.cancel());
      undo.splice(0).reverse().forEach((f) => f());
    },
  };
}
