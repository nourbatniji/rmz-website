"use client";

import { moveLayer } from "@/lib/motion-hint";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import { loaderGate } from "@/components/brand/page-loader/loader-gate";
import { responsiveImg } from "@/lib/media/responsive";
import { useMedia, useTabHidden } from "@/lib/use-media";
import type { RedLineContent, RedLineProject } from "./red-line-data";

/**
 * Selected work — "The Red Line" (concept F of the canvas "RMZ — Selected Work / Radical Explorations"). RMZ's Interrupt → Reframe → Resolve,
 * one project at a time:
 *  • Interrupt: a small red square (the logo's square) draws itself into a line across the dark.
 *  • Reframe: the line splits into two edges that open to the artwork's own shape (apart vertically for wide work, sideways for upright
 *    work such as a 9:16 reel) and reveal it. Nothing is cropped: the frame IS the picture's (or the playing film's) shape.
 *  • Resolve: the name rises out of the edge, with the category, the project's small line and "Open project".
 * Then the aperture closes, the line shrinks back to the square and the square travels to where the next line starts (each line starts at the
 * end nearest to where the previous one finished). The opening heading and the closing "full archive" line are the first and last stops.
 *
 * Scroll: one scroll = one stop. A tall track and a sticky stage under the fixed header, as the showreel corridor; while the stage is pinned
 * each scroll of the wheel / trackpad (however hard: its momentum belongs to it), each swipe and each arrow / page / space key moves the line
 * exactly one stop: the opening, then one project after another, then the closing. The move plays at its own pace (MOVE_MS) and always
 * finishes, so the line always reaches its end; scrolling the other way plays it backwards, also from the middle of a move. One more scroll may
 * wait while the line is still on its way (the project in between then stays for QUEUED_HOLD_MS); further ones do nothing. The page's own
 * scroll position follows the line to the stop's place (one --rl-u per stop), so the scrollbar stays true.
 * Coming in and going out: a scroll that reaches the section from outside stops on the first stop on that side (the opening from above, the
 * closing from below) and does nothing more. The page leaves only from those two, at rest: the next scroll up from the opening, down from the
 * closing. So nobody passes the section without every project. Section links in the header, other jumps and the scrollbar pass freely; the
 * line follows and the page settles on the nearest stop.
 * The frame loop runs only while the section is on screen and a move is playing.
 * Keyboard: Tab moves through the projects' names; focusing one that is not on screen scrolls to its stop.
 * Reduced motion / no JS (and the server render): no pin, no motion, the same content as a plain column (as the previous Selected work).
 * Films: a project whose film plays by itself shows it in its aperture, muted, only while the aperture is open and the section is on screen.
 * See docs/selected-work-red-line.md.
 */

const REDUCED = "(prefers-reduced-motion: reduce)";
const STEPS_EXTRA = 1; // stops = opening + projects + closing, one step of page scroll apart: the opening is the section's top edge, the closing its bottom edge
const MOVE_MS = 2100; // one move, from a stop at rest to the next one at rest
const QUEUED_HOLD_MS = 600; // a project that has just opened stays at least this long when the next scroll is already waiting
const MAX_BOOST = 2.2; // the fastest a move plays when the line is more than a stop behind (a scrollbar drag)
const HYST = 0.08; // of a step: how far past the halfway point a scrollbar drag must go before the stop changes (no flicker on the boundary)
const SIL = 200; // ms of wheel silence that ends one scroll (a trackpad's momentum is part of the scroll that started it)
const THR = 30; // px of wheel travel that counts as a scroll
const SWIPE = 40; // px of finger travel that counts as a swipe
const BUSY_MS = 600; // after a step nothing counts as a new scroll for this long
const ENTER_MS = 400; // …and after the page has stopped on the section's first stop
const NOTCH_MS = 50; // a mouse wheel's notches come at least this far apart (a trackpad's events and its momentum come every frame)…
const AGAIN_MS = 1000; // …a wheel kept turning without a pause counts as the next scroll only this long after the last one…
const REST_MS = 400; // …and once the line has rested this long
const GLIDE_MS = 700; // the page's own scroll position follows the line to the stop's place
const SETTLE_MS = 140; // after a scrollbar drag or a jump ends inside the section, the page settles on the nearest stop
const LINE = 2; // px, the line and the aperture's edges

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const eio = (t: number) => {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
const two = (v: number) => String(v).padStart(2, "0");
const r2 = (v: number) => Math.round(v * 100) / 100;
const px = (v: number) => `${r2(v)}px`;

/** Width : height of a project's frame: its film's when the film plays in it, else its cover's; 16:9 until known. */
const ratioOf = (p: RedLineProject) => {
  if (p.video?.width && p.video.height) return p.video.width / p.video.height;
  if (p.image?.width && p.image.height) return p.image.width / p.image.height;
  return 16 / 9;
};
const shapeKnown = (p: RedLineProject) => !!((p.video?.width && p.video.height) || (p.image?.width && p.image.height));
const SHAPES: [number, number][] = [[9, 16], [4, 5], [1, 1], [4, 3], [16, 9], [21, 9]];
/** "Reel · 9:16" / "Film · 16:9" (the nearest common shape) on the frame of a project whose film plays in it. */
const filmTag = (p: RedLineProject) => {
  if (!p.video) return "";
  const r = ratioOf(p);
  let best = SHAPES[0];
  for (const s of SHAPES) if (Math.abs(s[0] / s[1] - r) < Math.abs(best[0] / best[1] - r)) best = s;
  return `${r < 0.8 ? "Reel" : "Film"} · ${best[0]}:${best[1]}`;
};

type Pt = { x: number; y: number };
type Rect = { x: number; y: number; w: number; h: number };
/** One stop on the line: the opening / closing words, or a project (with its frame). */
type Stop = {
  proj: boolean;
  R: Rect | null;
  /** Upright work: the edges are vertical and open sideways. */
  vertical: boolean;
  S: Pt;
  E: Pt;
  /** The words that rise out of the line (inside their mask) and how far they travel. */
  rise: HTMLElement | null;
  riseBy: number;
  /** What fades in and out with them (small label, paragraph, details). */
  fades: HTMLElement[];
};

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function RedLineWork({ content, projects }: { content: RedLineContent; projects: RedLineProject[] }) {
  const reduced = useMedia(REDUCED, true); // server / no JS = the plain column
  const tabHidden = useTabHidden();
  const holding = useSyncExternalStore(loaderGate.subscribe, loaderGate.isHolding, () => false);
  const n = projects.length;
  const live = !reduced && n > 0;
  const rootRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  // Read by the engine without re-rendering: whether a film may play right now.
  const playable = useRef({ tabHidden: false, holding: false });
  const syncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    playable.current = { tabHidden, holding };
    syncRef.current?.();
  }, [tabHidden, holding]);

  useIsoLayoutEffect(() => {
    if (!live) return;
    const root = rootRef.current, track = trackRef.current, pin = pinRef.current;
    if (!root || !track || !pin) return;
    const part = <T extends HTMLElement = HTMLElement>(el: ParentNode | null, sel: string) => (el ? el.querySelector<T>(sel) : null);
    const items = [...root.querySelectorAll<HTMLElement>("[data-rl-item]")]; // opening, the projects, closing (page order)
    const run = part(root, ".rl-run"), ea = part(root, ".rl-ea"), eb = part(root, ".rl-eb"), rail = part(root, ".rl-rail");
    const counts = [...root.querySelectorAll<HTMLElement>(".rl-count > span")];
    if (!run || !ea || !eb || items.length !== n + 2) return;
    const frames = items.map((el) => part(el, ".rl-frame"));
    const pics = items.map((el) => part(el, ".rl-pic"));
    const vids = items.map((el) => part<HTMLVideoElement>(el, "video"));
    const ratios = projects.map(ratioOf);

    let alive = true;
    let stops: Stop[] = [];
    let U = 600; // scroll per stop (the track's extra height / number of steps, as set in CSS)
    let span = U * (n + STEPS_EXTRA); // the pinned range: the page's scroll from the opening stop to the closing stop
    let sq = 12;
    let pinTop = 0;
    let shown = -1; // stop on screen
    let active = -1; // stop whose film may play
    let open = 0; // how far its aperture is open
    let inView = false;
    let q = -1; // where the line is: -1 = opening … n = closing; whole numbers = a stop at rest
    let goal = -1; // the stop the visitor has scrolled to (the line is there or on its way)
    let openedAt = -Infinity; // when the line last arrived at a project
    let restAt = -Infinity; // when the line last came to rest at any stop
    let raf = 0;
    let last = 0;

    // ── Layout: every frame and every block of words, solved from the stage's real size (resize, web fonts, a cover's real shape) ──
    // Each stop yields when it needs layout after a write. Advance every stop to that point,
    // then commit the whole batch. Wrapping rounds now cost one layout per pass across all projects.
    const writes: (() => void)[] = [];
    const place = (el: HTMLElement | null, x: number, y: number) => {
      if (el) writes.push(() => {
        el.style.left = px(x);
        el.style.top = px(y);
      });
    };
    const widthOf = (el: HTMLElement | null, w: number) => {
      if (el) writes.push(() => { el.style.width = px(w); });
    };
    /** Keeps the CSS size of a heavy line unless its longest word would not fit; then shrinks it (a name never breaks inside a word). */
    function* fitType(el: HTMLElement | null): Generator<void, void> {
      if (el) writes.push(() => { el.style.fontSize = ""; });
      yield;
      if (!el) return;
      let fs = parseFloat(getComputedStyle(el).fontSize) || 40;
      for (let k = 0; k < 6 && fs > 18; k++) {
        const width = el.clientWidth, text = el.scrollWidth;
        if (text <= width + 1) break;
        fs = Math.max(18, Math.floor((fs * width) / text));
        const size = px(fs);
        writes.push(() => { el.style.fontSize = size; });
        yield;
      }
    }
    /** A long name at the larger size: smaller until it takes at most `max` lines (it never breaks inside a word). */
    function* capLines(el: HTMLElement | null, max: number): Generator<void, void> {
      if (!el) return;
      for (let k = 0; k < 6; k++) {
        const fs = parseFloat(el.style.fontSize || getComputedStyle(el).fontSize) || 40;
        const lh = parseFloat(getComputedStyle(el).lineHeight) || fs * 0.92;
        if (Math.round(el.offsetHeight / lh) <= max || fs <= 36) return;
        const size = px(Math.max(36, Math.floor(fs * 0.9)));
        writes.push(() => { el.style.fontSize = size; });
        yield;
      }
    }
    const layout = () => {
      const W = pin.clientWidth, H = pin.clientHeight;
      if (!W || !H) return;
      const desk = W >= 1024;
      sq = desk ? 12 : 9;
      pinTop = parseFloat(getComputedStyle(pin).top) || 0;
      span = Math.max(1, track.offsetHeight - pin.offsetHeight);
      U = span / (n + STEPS_EXTRA);
      const M = desk ? clamp(W * 0.0667, 40, 96) : clamp(W * 0.0513, 16, 32);
      const top = desk ? clamp(H * 0.03, 18, 40) : clamp(H * 0.035, 12, 28);
      const avail = Math.max(240, H - top - (desk ? 56 : 50)); // the rail sits below this

      function* words(el: HTMLElement): Generator<void, Stop> {
        const small = part(el, ".rl-kick"), mask = part(el, ".rl-tmask"), below = part(el, ".rl-below");
        const cw = W - 2 * M;
        widthOf(small, cw);
        widthOf(mask, cw);
        widthOf(below, Math.min(cw, desk ? 700 : 460));
        const head = part(mask, ".rl-h");
        yield* fitType(head);
        const kh = small?.offsetHeight ?? 0, bh = below?.offsetHeight ?? 0;
        let hh = mask?.offsetHeight ?? 0;
        const kg = small ? (desk ? 28 : 16) : 0;
        const lg = desk ? clamp(H * 0.05, 28, 56) : clamp(H * 0.04, 20, 40);
        const bg = desk ? 32 : 24;
        const rest = kh + kg + lg + bg + bh;
        // a long heading (dashboard words) on a short screen: smaller, so the whole block stays on the stage
        for (let k = 0; k < 4 && head && hh > 0 && rest + hh > avail; k++) {
          const fs = parseFloat(head.style.fontSize || getComputedStyle(head).fontSize) || 40;
          const size = px(Math.max(32, Math.floor(fs * Math.max(0.5, (avail - rest) / hh))));
          writes.push(() => { head.style.fontSize = size; });
          yield;
          hh = mask?.offsetHeight ?? 0;
        }
        const y0 = top + Math.max(0, (avail - (rest + hh)) / 2);
        place(small, M, y0);
        place(mask, M, y0 + kh + kg);
        const ly = y0 + kh + kg + hh + lg;
        place(below, M, ly + bg);
        return {
          proj: false, R: null, vertical: false, S: { x: M, y: ly }, E: { x: M + cw, y: ly },
          rise: (mask?.firstElementChild as HTMLElement | null) ?? null, riseBy: hh * 1.04,
          fades: [small, below].filter((e): e is HTMLElement => !!e),
        };
      }

      function* project(el: HTMLElement, i: number): Generator<void, Stop> {
        const ar = ratios[i], frame = frames[i + 1];
        const mask = part(el, ".rl-tmask"), meta = part(el, ".rl-meta"), name = part(mask, ".rl-name");
        const setShape = (shape: string, align: "start" | "end") => {
          writes.push(() => {
            if (mask) mask.dataset.shape = shape;
            if (meta) meta.dataset.align = align;
          });
        };
        let R: Rect;
        if (desk && ar < 1.5) {
          // Upright, square and 4:3 work: the frame takes the height, the words stand beside it.
          setShape("side", "start");
          let fh = avail, fw = fh * ar;
          if (fw > W * 0.46) {
            fw = W * 0.46;
            fh = fw / ar;
          }
          const gap = clamp(W * 0.039, 40, 64);
          const tw = clamp(W - 2 * M - fw - gap, 280, 680);
          widthOf(mask, tw);
          widthOf(meta, tw);
          yield* fitType(name);
          yield* capLines(name, 3);
          const nh = mask?.offsetHeight ?? 0, mh = meta?.offsetHeight ?? 0, th = nh + 32 + mh, gw = fw + gap + tw;
          const x0 = clamp((W - gw) / 2 + (i % 2 ? -1 : 1) * W * 0.04, M, Math.max(M, W - M - gw));
          R = { x: x0, y: top + (avail - fh) / 2, w: fw, h: fh };
          const ty = clamp(R.y + fh / 2 - th / 2, top, Math.max(top, top + avail - th));
          place(mask, x0 + fw + gap, ty);
          place(meta, x0 + fw + gap, ty + nh + 32);
        } else if (desk) {
          // Wide work: the name under the frame's lower edge, the details right-aligned under its right end (under the name when the frame
          // is too narrow for both). The frame is as large as the words under it allow: measured, then solved again (a narrower frame can
          // wrap the name onto more lines).
          const maxW = clamp(W * 0.72, 600, 1360), metaW = clamp(W * 0.21, 270, 360), mg = clamp(W * 0.028, 32, 48);
          let fw = maxW, fh = fw / ar, side = true, nameW = 0, nh = 0, mh = 0;
          function* measure(): Generator<void, number> {
            side = fw - metaW - mg >= 260;
            nameW = side ? fw - metaW - mg : Math.max(fw, 320);
            setShape("wide", side ? "end" : "start");
            widthOf(mask, nameW);
            widthOf(meta, side ? metaW : nameW);
            yield* fitType(name);
            yield* capLines(name, 2);
            nh = mask?.offsetHeight ?? 0;
            mh = meta?.offsetHeight ?? 0;
            return side ? Math.max(nh, mh) : nh + 20 + mh;
          }
          for (let pass = 0; pass < 6; pass++) {
            const fit = Math.min(maxW / ar, Math.max(140, avail - 24 - (yield* measure())));
            if (Math.abs(fit - fh) < 0.5) break;
            fh = pass > 1 ? Math.min(fh, fit) : fit; // a name that keeps changing its number of lines: the frame only gets smaller from here
            fw = fh * ar;
          }
          let th = yield* measure();
          if (fh + 24 + th > avail + 0.5) {
            // still too tall (the last narrowing put the name on one more line): smaller, so nothing runs into the rail
            fh = Math.max(140, avail - 24 - th);
            fw = fh * ar;
            th = yield* measure();
          }
          const x = M + (W - 2 * M - fw) * [0.5, 0.22, 0.78, 0.36, 0.64][i % 5];
          const y0 = top + Math.max(0, (avail - (fh + 24 + th)) / 2);
          R = { x, y: y0, w: fw, h: fh };
          const tx = clamp(x, M, Math.max(M, W - M - nameW));
          place(mask, tx, y0 + fh + 24);
          if (side) place(meta, x + fw - metaW, y0 + fh + 26);
          else place(meta, tx, y0 + fh + 24 + nh + 20);
        } else {
          // Phones and tablets: the frame, then the name and the details under it.
          setShape("stack", "start");
          const cw = Math.min(W - 2 * M, 680), cx = (W - cw) / 2;
          widthOf(mask, cw);
          widthOf(meta, cw);
          yield* fitType(name);
          yield* capLines(name, 3);
          const nh = mask?.offsetHeight ?? 0, mh = meta?.offsetHeight ?? 0, textH = 20 + nh + 14 + mh;
          const maxH = Math.max(avail * 0.3, Math.min(avail * (ar < 1 ? 0.66 : 0.56), avail - textH));
          let fw = cw, fh = fw / ar;
          if (fh > maxH) {
            fh = maxH;
            fw = fh * ar;
          }
          const y0 = top + Math.max(0, (avail - (fh + textH)) / 2);
          R = { x: (W - fw) / 2, y: y0, w: fw, h: fh };
          place(mask, cx, y0 + fh + 20);
          place(meta, cx, y0 + fh + 20 + nh + 14);
        }
        if (frame) {
          place(frame, R.x, R.y);
          writes.push(() => { frame.style.width = px(R.w); frame.style.height = px(R.h); });
        }
        const vertical = ar < 1;
        return {
          proj: true, R, vertical,
          S: vertical ? { x: R.x + R.w / 2, y: R.y } : { x: R.x, y: R.y + R.h / 2 },
          E: vertical ? { x: R.x + R.w / 2, y: R.y + R.h } : { x: R.x + R.w, y: R.y + R.h / 2 },
          rise: (mask?.firstElementChild as HTMLElement | null) ?? null, riseBy: (mask?.offsetHeight ?? 0) * 1.04,
          fades: meta ? [meta] : [],
        };
      }

      const tasks = items.map((el, j) => j === 0 || j === n + 1 ? words(el) : project(el, j - 1));
      const pending = new Set(tasks.keys());
      stops = [];
      while (pending.size) {
        for (const j of pending) {
          const result = tasks[j].next();
          if (!result.done) continue;
          stops[j] = result.value;
          pending.delete(j);
        }
        for (const commit of writes) commit();
        writes.length = 0;
      }
      // Each line starts at the end nearest to where the previous one finished, so the square's trip stays short.
      for (let j = 1; j < stops.length; j++) {
        const pe = stops[j - 1].E, s = stops[j];
        if (Math.hypot(s.E.x - pe.x, s.E.y - pe.y) < Math.hypot(s.S.x - pe.x, s.S.y - pe.y)) [s.S, s.E] = [s.E, s.S];
      }
    };

    // ── One moment of the line: at = -1 opening … n closing; whole numbers = a stop at rest ──
    // Each stop's own timeline t (0.5 = at rest): the square arrives 0–0.14, the line draws 0.14–0.26, the aperture opens 0.26–0.46 and the
    // words come in (projects 0.40–0.50); leaving mirrors it: words out (projects 0.50–0.58), aperture closes 0.54–0.74, the line shrinks back to
    // the square 0.74–0.86, the square leaves 0.86–1.
    const flag = (el: HTMLElement | null | undefined, key: "on" | "read", on: boolean) => {
      if (!el) return;
      if (on) {
        if (el.dataset[key] === undefined) el.dataset[key] = "";
      } else if (el.dataset[key] !== undefined) delete el.dataset[key];
    };
    const show = (el: HTMLElement | null, on: boolean) => {
      if (!el) return;
      const v = on ? "visible" : "hidden";
      if (el.style.visibility !== v) el.style.visibility = v;
    };
    /** A 1 px red element stretched over a rectangle (transform only: nothing is laid out again while scrolling). */
    const box = (el: HTMLElement, x: number, y: number, w: number, h: number) => {
      el.style.transform = `translate3d(${r2(x)}px,${r2(y)}px,0) scale(${r2(Math.max(w, 0.01))},${r2(Math.max(h, 0.01))})`;
    };
    const draw = (at: number) => {
      const qq = clamp(at, -1, n), a = Math.round(qq), ai = a + 1, t = qq - a + 0.5, st = stops[ai];
      if (!st) return;
      if (shown !== ai) {
        items.forEach((el, j) => {
          flag(el, "on", j === ai);
          if (j !== ai) flag(el, "read", false);
        });
        counts.forEach((c, k) => flag(c, "on", k === a));
        flag(rail, "on", st.proj);
        shown = ai;
      }
      const prev = stops[ai - 1], next = stops[ai + 1], S = st.S, E = st.E;
      const along = Math.abs(E.x - S.x) >= Math.abs(E.y - S.y);
      let o = 0;
      let dot: Pt | null = null;
      let seg: { a: Pt; b: Pt } | null = null;
      if (t < 0.14) {
        // the square arrives from the previous line's end
        const P0 = prev ? prev.E : S, e = eio(0.5 + (0.5 * t) / 0.14);
        dot = { x: lerp(P0.x, S.x, e), y: lerp(P0.y, S.y, e) };
      } else if (t < 0.26) {
        const u = eio((t - 0.14) / 0.12); // Interrupt: the line draws itself, end to end
        seg = { a: S, b: { x: lerp(S.x, E.x, u), y: lerp(S.y, E.y, u) } };
      } else if (t <= 0.74) {
        seg = { a: S, b: E };
        if (st.proj) o = eio((t - 0.26) / 0.2) * (1 - eio((t - 0.54) / 0.2)); // Reframe: the aperture opens, holds, closes
      } else if (t < 0.86) {
        const u = eio((t - 0.74) / 0.12); // the line shrinks back to the square
        seg = { a: { x: lerp(S.x, E.x, u), y: lerp(S.y, E.y, u) }, b: E };
      } else {
        const P1 = next ? next.S : E, e = eio((0.5 * (t - 0.86)) / 0.14); // the square leaves for the next line
        dot = { x: lerp(E.x, P1.x, e), y: lerp(E.y, P1.y, e) };
      }
      const frame = frames[ai], pic = pics[ai];
      if (o > 0.003 && st.R && frame) {
        const R = st.R, half = ((st.vertical ? R.w : R.h) / 2) * o;
        show(run, false);
        show(ea, true);
        show(eb, true);
        if (st.vertical) {
          box(ea, R.x + R.w / 2 - half - LINE / 2, R.y, LINE, R.h);
          box(eb, R.x + R.w / 2 + half - LINE / 2, R.y, LINE, R.h);
          frame.style.clipPath = `inset(0 ${px(R.w / 2 - half)} 0 ${px(R.w / 2 - half)})`;
        } else {
          box(ea, R.x, R.y + R.h / 2 - half - LINE / 2, R.w, LINE);
          box(eb, R.x, R.y + R.h / 2 + half - LINE / 2, R.w, LINE);
          frame.style.clipPath = `inset(${px(R.h / 2 - half)} 0 ${px(R.h / 2 - half)} 0)`;
        }
        show(frame, true);
        if (pic) moveLayer(pic, `scale(${(1.08 - 0.08 * o).toFixed(4)})`);
      } else {
        show(ea, false);
        show(eb, false);
        show(frame, false);
        show(run, true);
        if (dot) box(run, dot.x - sq / 2, dot.y - sq / 2, sq, sq);
        else if (seg) {
          const len = along ? Math.abs(seg.b.x - seg.a.x) : Math.abs(seg.b.y - seg.a.y);
          const th = lerp(sq, LINE, clamp(len / 60, 0, 1)), l2 = Math.max(len, th);
          if (along) box(run, Math.min(seg.a.x, seg.b.x), seg.a.y - th / 2, l2, th);
          else box(run, seg.a.x - th / 2, Math.min(seg.a.y, seg.b.y), th, l2);
        }
      }
      // Resolve: the words rise out of the line and leave upwards; the smaller words fade with them.
      const tin = st.proj ? eio((t - 0.4) / 0.1) : eio((t - 0.22) / 0.24);
      const tout = st.proj ? eio((t - 0.5) / 0.08) : eio((t - 0.54) / 0.18);
      if (st.rise) moveLayer(st.rise, `translate3d(0,${px((1 - tin - tout) * st.riseBy)},0)`);
      const vis = tin * (1 - tout);
      for (const f of st.fades) f.style.opacity = String(r2(vis));
      flag(items[ai], "read", vis > 0.6); // its links take clicks only while readable
      active = st.proj ? ai : -1;
      open = o;
      syncFilms();
    };

    // ── Films: only the open project's, only while the section is on screen, the tab visible and the page loader gone ──
    const syncFilms = () => {
      const p = playable.current;
      vids.forEach((v, j) => {
        if (!v) return;
        if (inView && Math.abs(j - shown) <= 1 && !v.getAttribute("src") && v.dataset.src) v.src = v.dataset.src; // the next film gets ready
        if (j === active && open > 0.3 && inView && !p.tabHidden && !p.holding) {
          v.muted = true;
          if (v.paused) v.play().catch(() => {});
        } else if (!v.paused) v.pause();
      });
    };
    syncRef.current = syncFilms;

    // ── One scroll = one stop. The line moves on the visitor's scrolls (wheel, swipe, keys), never on how far the page has travelled ──
    const yIn = () => pinTop - track.getBoundingClientRect().top; // the page inside the section: 0 = the top edge (the opening), span = the bottom edge (the closing)
    const within = (y: number) => y >= -1 && y <= span + 1; // the stage is pinned
    const posOf = () => clamp(-1 + yIn() / U, -1, n);
    /** The stop a page position asks for (a scrollbar drag, a jump): it changes a little past halfway between two stops (no flicker on the boundary). */
    const goalFrom = (g: number) => {
      const pos = posOf();
      while (g < n && pos > g + 0.5 + HYST) g++;
      while (g > -1 && pos < g - 0.5 - HYST) g--;
      return g;
    };
    /** Straight to a stop, at rest, without playing the moves on the way. */
    const land = (stop: number) => {
      goal = stop;
      q = stop;
      openedAt = -Infinity;
      restAt = -Infinity;
      draw(q);
    };
    /** Straight to the stop the page is at (first paint, arriving from far away). */
    const jump = () => land(Math.round(posOf()));
    const tick = (now: number) => {
      raf = 0;
      if (!inView) return jump();
      const dt = Math.min(64, Math.max(1, now - last));
      last = now;
      if (goal === q) return;
      if (now - openedAt < QUEUED_HOLD_MS) {
        // the next scroll came while the line was still on its way: the project that has just opened stays a moment first
        raf = requestAnimationFrame(tick);
        return;
      }
      // One stop at a time. Further than one stop away (a second scroll already waiting, a scrollbar drag): a little faster.
      const lag = Math.abs(goal - q), dir = Math.sign(goal - q), next = dir > 0 ? Math.floor(q) + 1 : Math.ceil(q) - 1;
      const by = (dt / MOVE_MS) * Math.min(MAX_BOOST, 1 + 0.6 * Math.max(0, lag - 1));
      if (Math.abs(next - q) <= by) {
        q = next;
        openedAt = stops[q + 1]?.proj ? now : -Infinity;
        restAt = now;
      } else q += dir * by;
      draw(q);
      if (q !== goal) raf = requestAnimationFrame(tick);
    };
    const kick = () => {
      if (!inView || raf || goal === q) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };

    let navAt = -Infinity; // a section link or hash jump: the page passes straight through
    let inputAt = -Infinity; // the visitor's own scrolling…
    let inputKind: "" | "wheel" | "touch" | "key" | "pointer" = ""; // …and what it came from (pointer = the scrollbar)
    let userRun = false; // the scroll events now arriving come from the visitor's wheel, finger or keys (not the scrollbar, not a jump)
    let scrollAt = -Infinity;
    let lastY = yIn();
    let leaving = 0; // ±1 while a scroll that began on the opening (up) / the closing (down) at rest takes the page out of the section
    let held = false; // the page is in the section and belongs at the line's stop (until a scroll leaves, or a jump / the scrollbar takes it away)
    let busy = 0; // until then nothing counts as a new scroll
    let touching = false;
    let settleT = 0;
    let glideRaf = 0;
    let glideEnd = 0;
    const passing = () => performance.now() - navAt < 1500 || playable.current.holding;
    const gliding = () => glideRaf !== 0 || performance.now() < glideEnd;
    /** The page's own scroll position follows the line to its stop (nothing moves on screen: the stage is pinned; the scrollbar stays true). */
    const glide = () => {
      cancelAnimationFrame(glideRaf);
      glideRaf = 0;
      held = true;
      const y0 = window.scrollY, d = (goal + 1) * U - yIn();
      if (Math.abs(d) < 1) return;
      const t0 = performance.now();
      const frame = (now: number) => {
        const t = clamp((now - t0) / GLIDE_MS, 0, 1);
        window.scrollTo(0, y0 + d * eio(t));
        lastY = yIn();
        if (t < 1) glideRaf = requestAnimationFrame(frame);
        else {
          glideRaf = 0;
          glideEnd = now + 60; // its last scroll events
        }
      };
      glideRaf = requestAnimationFrame(frame);
    };
    /** The page may leave: the line rests on the opening (going up) / on the closing (going down). */
    const canLeave = (dir: number) => q === goal && (dir > 0 ? q === n : q === -1);
    /** One scroll: the next / previous stop. At most one more scroll waits while the line is still on its way; the rest do nothing. */
    const step = (dir: number) => {
      const to = clamp(goal + dir, -1, n);
      if (to === goal || Math.abs(to - q) >= 2) return;
      goal = to;
      glide();
      kick();
    };
    let wg: { last: number; stamp: number; lastAbs: number; mode: "native" | "handled"; fired: boolean; at: number; sum: number; dec: boolean; inc: number } | null = null; // the wheel scroll in progress
    /** The page has reached the section from outside: it stops on the first stop on that side, and the rest of that scroll does nothing more. */
    const enter = (stop: number, now: number) => {
      goal = stop;
      leaving = 0;
      held = true;
      const d = (goal + 1) * U - yIn();
      if (Math.abs(d) > 0.5) window.scrollBy(0, d);
      lastY = (goal + 1) * U;
      if (wg) {
        wg.mode = "handled";
        wg.fired = true;
        wg.at = now;
      }
      busy = Math.max(busy, now + ENTER_MS);
      kick();
    };
    const settle = () => {
      settleT = 0;
      if (!alive || !inView || touching || gliding()) return;
      const y = yIn(), inside = within(y);
      if (!inside || !userRun) {
        // the scrollbar, a jump, or the page outside the section: the stop nearest to where the page came to rest (far away: straight there)
        const s = clamp(Math.round(y / U) - 1, -1, n);
        if (Math.abs(s - q) > 1.5) land(s);
        else if (s !== goal) {
          goal = s;
          kick();
        }
      }
      if (inside) glide();
    };
    const settleSoon = () => {
      window.clearTimeout(settleT);
      settleT = window.setTimeout(settle, SETTLE_MS);
    };
    const inDialog = (e: Event) => !!(e.target as Element | null)?.closest?.('[aria-modal="true"], [role="dialog"]');

    // Wheel: one scroll = one stop, however hard. A scroll lasts until the wheel has been silent for SIL (a trackpad's momentum belongs to the
    // scroll that started it) or until a clearly new push begins. On the opening (up) and the closing (down), once the line rests there, the
    // scroll is the page's own and it leaves the section.
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || inDialog(e) || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
      if (Math.abs(dy) < 0.5) return;
      const now = performance.now(), a = Math.abs(dy), dir = dy > 0 ? 1 : -1;
      inputAt = now;
      inputKind = "wheel";
      if (passing()) return;
      const y = yIn(), seated = held || within(y);
      const gap = wg ? e.timeStamp - wg.stamp : Infinity; // between the two events themselves, whenever they are handled
      let fresh = !wg || now - wg.last > SIL;
      if (!fresh && wg && wg.fired && now >= busy) {
        // a trackpad's momentum keeps one scroll alive for seconds: a clear re-acceleration after the tail is a new scroll
        if (a < wg.lastAbs) {
          wg.dec = true;
          wg.inc = 0;
        } else if (wg.dec && a > wg.lastAbs * 1.2 + 2) wg.inc++;
        if (wg.inc >= 3 && a >= 15) fresh = true;
        // a mouse wheel kept turning, notch after notch, well after the line came to rest: the next scroll. (A trackpad's momentum arrives
        // every frame, never in separate notches, so however long it lasts it stays part of the scroll that started it.)
        else if (seated && q === goal && gap >= NOTCH_MS && a >= 24 && now - wg.at >= AGAIN_MS && now - restAt >= REST_MS) fresh = true;
      }
      if (!seated) {
        // outside the section: the page's own scrolling…
        if (fresh || !wg) {
          wg = { last: now, stamp: e.timeStamp, lastAbs: a, mode: "native", fired: true, at: now, sum: 0, dec: false, inc: 0 };
          leaving = 0;
        } else {
          wg.last = now;
          wg.stamp = e.timeStamp;
          wg.lastAbs = a;
        }
        // …until it reaches the section
        if ((y < 0 && dy > 0 && y + dy >= 0) || (y > span && dy < 0 && y + dy <= span)) {
          if (e.cancelable) e.preventDefault();
          enter(y < 0 ? -1 : n, now);
        }
        return;
      }
      if (fresh || !wg) {
        const out = canLeave(dir);
        leaving = out ? dir : 0;
        wg = { last: now, stamp: e.timeStamp, lastAbs: a, mode: out ? "native" : "handled", fired: now < busy, at: now, sum: 0, dec: false, inc: 0 };
      } else {
        wg.last = now;
        wg.stamp = e.timeStamp;
        wg.lastAbs = a;
        if (wg.mode === "native" && !(leaving === dir && canLeave(dir))) {
          // the scroll that brought the page here (or one that turned back at the edge): it does nothing more
          wg.mode = "handled";
          wg.fired = true;
          wg.at = now;
          leaving = 0;
        }
      }
      if (wg.mode === "native") return;
      if (e.cancelable) e.preventDefault();
      if (wg.fired) return;
      wg.sum += dy;
      if (Math.abs(wg.sum) >= THR) {
        wg.fired = true;
        wg.at = now;
        busy = now + BUSY_MS;
        step(wg.sum > 0 ? 1 : -1);
      }
    };

    // Touch: decided when the finger starts to move (a swipe that begins outside the section is never taken over), one stop per swipe.
    let tg: { x: number; y: number; on: boolean; mode: "" | "native" | "handled"; fired: boolean } | null = null;
    const onTouchStart = (e: TouchEvent) => {
      touching = true;
      window.clearTimeout(settleT);
      inputAt = performance.now();
      inputKind = "touch";
      leaving = 0;
      const t = e.touches[0];
      tg = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY, on: (held || within(yIn())) && !passing() && !inDialog(e), mode: "", fired: false } : null;
    };
    const onTouchMove = (e: TouchEvent) => {
      inputAt = performance.now();
      inputKind = "touch";
      if (!tg || !tg.on || e.touches.length !== 1) return;
      const t = e.touches[0], dx = tg.x - t.clientX, dy = tg.y - t.clientY; // finger up = page down
      if (!tg.mode) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          tg.mode = "native";
          return;
        }
        const dir = dy > 0 ? 1 : -1;
        if (canLeave(dir)) {
          tg.mode = "native";
          leaving = dir;
        } else tg.mode = "handled";
      }
      if (tg.mode !== "handled") return;
      if (e.cancelable) e.preventDefault();
      if (!tg.fired && Math.abs(dy) >= SWIPE) {
        tg.fired = true;
        step(dy > 0 ? 1 : -1);
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length) return;
      touching = false;
      tg = null;
      settleSoon();
    };

    // Keys: the arrows, Page Up / Down and Space step like one scroll; Home and End jump like a link.
    const KEYS: Record<string, number> = { ArrowDown: 1, PageDown: 1, End: 1, " ": 1, ArrowUp: -1, PageUp: -1, Home: -1 };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !KEYS[e.key] || inDialog(e)) return;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || (e.key === " " && !!t.closest("button, [role='button']")))) return;
      if (e.key === "Home" || e.key === "End") {
        navAt = performance.now();
        return;
      }
      const dir = e.key === " " && e.shiftKey ? -1 : KEYS[e.key];
      inputAt = performance.now();
      inputKind = "key";
      leaving = 0;
      if (passing() || !(held || within(yIn()))) return;
      if (canLeave(dir)) {
        leaving = dir;
        return;
      }
      e.preventDefault();
      step(dir);
    };
    const onPointer = () => {
      inputAt = performance.now();
      inputKind = "pointer";
    };

    // The page's own scroll position. The visitor's scrolling (wheel, finger, keys) never carries the page through the section: reaching it
    // from outside stops on the first stop on that side, and inside it the page stays at the line's stop (an approach scroll's momentum, a
    // fling, a key that slipped through) until a scroll leaves from the opening / the closing. The scrollbar and jumps (section links, a
    // typed #hash, focus) move freely; the line follows them and the page then settles on the nearest stop.
    const onScroll = () => {
      const now = performance.now(), y = yIn(), was = lastY;
      lastY = y;
      if (!inView) {
        held = false;
        return;
      }
      // the visitor's own scrolling: it starts within a moment of a wheel / touch / key event and lasts while the scroll events keep coming (a fling)
      userRun = now - inputAt < 500 ? inputKind !== "pointer" : userRun && now - scrollAt < 200;
      scrollAt = now;
      if (gliding()) return;
      const inside = within(y);
      if (userRun && !passing() && (inside || held) && !(leaving !== 0 && Math.sign(y - was) === leaving)) {
        if (!held) enter(was < -1 ? -1 : was > span + 1 ? n : y < span / 2 ? -1 : n, now);
        else {
          const d = (goal + 1) * U - y;
          if (Math.abs(d) > 0.5) {
            window.scrollBy(0, d);
            lastY = y + d;
          }
        }
        settleSoon();
        return;
      }
      held = inside;
      if (!passing()) {
        // the scrollbar, the page outside the section: the line follows to the stop next to it; further away is decided where the page comes to rest
        const to = goalFrom(goal);
        if (Math.abs(to - q) <= 1.5) {
          goal = to;
          kick();
        }
      }
      settleSoon();
    };
    const relayout = () => {
      if (!alive) return;
      const seat = inView && !touching && !gliding() && !passing() && performance.now() - scrollAt > 300 && within(yIn());
      layout();
      draw(q);
      if (seat) {
        // the stops have moved (a resize): the page stays on the line's stop
        const d = (goal + 1) * U - yIn();
        if (Math.abs(d) > 1) window.scrollBy(0, d);
        lastY = yIn();
      }
      kick();
    };
    const onNav = (e: Event) => {
      if (e.type === "click") {
        const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
        if (!a) return;
        try {
          const u = new URL(a.href, window.location.href);
          if (u.origin !== window.location.origin || u.pathname !== window.location.pathname || !u.hash) return; // only same-page section links
        } catch {
          return;
        }
      }
      navAt = performance.now();
    };
    let gateOn = false;
    /** Wheel, touch and keys are listened to only while the section is on screen (a wheel listener that can cancel scrolling costs the page otherwise). */
    const gate = (on: boolean) => {
      if (on === gateOn) return;
      gateOn = on;
      if (on) {
        lastY = yIn();
        window.addEventListener("wheel", onWheel, { passive: false });
        window.addEventListener("touchstart", onTouchStart, { passive: true });
        window.addEventListener("touchmove", onTouchMove, { passive: false });
        window.addEventListener("touchend", onTouchEnd, { passive: true });
        window.addEventListener("touchcancel", onTouchEnd, { passive: true });
        window.addEventListener("keydown", onKey);
        window.addEventListener("pointerdown", onPointer, { passive: true });
      } else {
        window.removeEventListener("wheel", onWheel);
        window.removeEventListener("touchstart", onTouchStart);
        window.removeEventListener("touchmove", onTouchMove);
        window.removeEventListener("touchend", onTouchEnd);
        window.removeEventListener("touchcancel", onTouchEnd);
        window.removeEventListener("keydown", onKey);
        window.removeEventListener("pointerdown", onPointer);
        touching = false;
        tg = null;
        wg = null;
        held = false;
      }
    };
    document.addEventListener("click", onNav, true);
    window.addEventListener("hashchange", onNav);

    const cleanups: (() => void)[] = [];
    // A cover whose size was not saved: the frame takes its real shape once it has loaded.
    items.forEach((el, j) => {
      const i = j - 1, p = projects[i];
      const img = part<HTMLImageElement>(el, ".rl-pic img");
      if (p && img && !shapeKnown(p)) {
        const onLoad = () => {
          if (!img.naturalWidth || !img.naturalHeight) return;
          const r = img.naturalWidth / img.naturalHeight;
          if (Math.abs(r - ratios[i]) < 0.005) return;
          ratios[i] = r;
          relayout();
        };
        if (img.complete) queueMicrotask(onLoad);
        img.addEventListener("load", onLoad);
        cleanups.push(() => img.removeEventListener("load", onLoad));
      }
      const v = vids[j];
      if (v) {
        const onData = () => {
          v.dataset.ready = "";
        };
        v.addEventListener("loadeddata", onData);
        cleanups.push(() => v.removeEventListener("loadeddata", onData));
      }
    });

    // Keyboard: focusing a project that is not on screen brings it there (its stop's scroll position).
    const onFocus = (e: FocusEvent) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-rl-item]");
      const j = el ? items.indexOf(el) : -1;
      if (j < 0) return;
      if (Math.abs(j - 1 - q) > 1.5) land(j - 1);
      else if (goal !== j - 1) {
        goal = j - 1;
        kick();
      }
      glide();
    };
    root.addEventListener("focusin", onFocus);

    const io = new IntersectionObserver(
      ([e]) => {
        inView = e.isIntersecting;
        if (inView) {
          // Arriving from far away (a jump to another section): start at the stop the page is at, without replaying the moves on the way.
          lastY = yIn();
          held = within(lastY);
          goal = goalFrom(goal);
          if (Math.abs(goal - q) > 1) jump();
          else kick();
          settleSoon();
        }
        syncFilms();
      },
      { rootMargin: "25% 0px" },
    );
    io.observe(root);
    // Keep the video preparation margin independent of scroll interception.
    const input = new IntersectionObserver(([e]) => gate(e.isIntersecting && e.intersectionRatio > 0), { threshold: 0.000001 });
    input.observe(root);
    const ro = new ResizeObserver(relayout);
    ro.observe(pin);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.fonts?.ready.then(relayout).catch(() => {});

    layout();
    jump();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(glideRaf);
      window.clearTimeout(settleT);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      input.disconnect();
      gate(false);
      document.removeEventListener("click", onNav, true);
      window.removeEventListener("hashchange", onNav);
      root.removeEventListener("focusin", onFocus);
      cleanups.forEach((f) => f());
      syncRef.current = null;
      // Hand the DOM back as React drew it (the plain column, when motion was just turned off).
      vids.forEach((v) => v?.pause());
      root.querySelectorAll<HTMLElement>(".rl-kick, .rl-tmask, .rl-tin, .rl-h, .rl-name, .rl-below, .rl-meta, .rl-frame, .rl-pic, .rl-run, .rl-ea, .rl-eb").forEach((el) => el.removeAttribute("style"));
      root.querySelectorAll<HTMLElement>("[data-on], [data-read], [data-shape], [data-align]").forEach((el) => {
        delete el.dataset.on;
        delete el.dataset.read;
        delete el.dataset.shape;
        delete el.dataset.align;
      });
    };
  }, [live, n, projects]);

  const kicker = [content.label, n > 0 ? `${two(n)} ${n === 1 ? "project" : "projects"}` : ""].filter(Boolean).join(" — ");
  return (
    <section ref={rootRef} id="work" aria-label="Selected work" className={`rl ${live ? "rl-live" : "rl-flow"}`} style={{ "--rl-steps": n + STEPS_EXTRA } as CSSProperties}>
      <div ref={trackRef} className="rl-track">
        <div ref={pinRef} className="rl-pin">
          <div className="rl-stage">
            <div className="rl-item rl-words" data-rl-item="">
              {kicker && <p className="t-meta rl-kick">{kicker}</p>}
              {(content.headingLead || content.headingEmphasis) && (
                <div className="rl-tmask">
                  <div className="rl-tin">
                    <h2 className="t-display rl-h">
                      {content.headingLead} {content.headingEmphasis && <span className="t-italic rl-em">{content.headingEmphasis}</span>}
                    </h2>
                  </div>
                </div>
              )}
              <span className="rl-rule" aria-hidden="true" />
              <div className="rl-below">
                {n > 0 ? (
                  <>
                    {content.intro && <p className="t-body rl-p">{content.intro}</p>}
                    <Link href="/work" className="t-meta rl-all">
                      View all work <span aria-hidden="true">↗</span>
                    </Link>
                  </>
                ) : (
                  <>
                    {content.emptyTitle && <p className="t-display rl-empty">{content.emptyTitle}</p>}
                    {content.emptyBody && <p className="t-body rl-p">{content.emptyBody}</p>}
                    {content.contact.href && (
                      <a href={content.contact.href} className="t-meta rl-all">
                        {content.contact.label} <span aria-hidden="true">↗</span>
                      </a>
                    )}
                  </>
                )}
              </div>
            </div>

            {projects.map((p, i) => {
              const tag = filmTag(p);
              const vars = { "--rl-ar": ratioOf(p).toFixed(4), ...(p.ground ? { "--rl-ground": p.ground } : {}) } as CSSProperties;
              return (
                <article key={p.slug} className="rl-item rl-proj" data-rl-item="" style={vars}>
                  <span className="rl-rule" aria-hidden="true" />
                  <Link href={`/work/${p.slug}`} className={`rl-frame${shapeKnown(p) ? "" : " rl-free"}`} tabIndex={-1} aria-hidden="true">
                    <span className="rl-pic">
                      {p.image && (
                        // eslint-disable-next-line @next/next/no-img-element -- the frame takes the picture's own shape
                        <img src={p.image.src} alt="" width={p.image.width} height={p.image.height} {...responsiveImg(p.image.src, "(max-width: 1023px) 92vw, 78vw", p.image.width)} loading="lazy" decoding="async" />
                      )}
                      {p.video && <video data-src={p.video.src} muted loop playsInline preload="metadata" aria-hidden="true" tabIndex={-1} />}
                    </span>
                    {tag && <span className="rl-tag">{tag}</span>}
                  </Link>
                  <div className="rl-tmask">
                    <div className="rl-tin">
                      <h3 className="t-display rl-name">
                        <Link href={`/work/${p.slug}`}>{p.name}</Link>
                      </h3>
                    </div>
                  </div>
                  <div className="rl-meta">
                    <p className="rl-num">
                      {two(i + 1)} / {two(n)}
                    </p>
                    {p.discipline && <p className="t-italic rl-cat">{p.discipline}</p>}
                    {p.note && <p className="rl-note">{p.note}</p>}
                    <Link href={`/work/${p.slug}`} className="rl-open" tabIndex={-1} aria-hidden="true">
                      Open project <span>↗</span>
                    </Link>
                  </div>
                </article>
              );
            })}

            {n > 0 && (
              <div className="rl-item rl-words" data-rl-item="">
                {content.closingLabel && <p className="t-meta rl-kick">{content.closingLabel}</p>}
                {(content.closingLead || content.closingEmphasis) && (
                  <div className="rl-tmask">
                    <div className="rl-tin">
                      <h2 className="t-display rl-h">
                        {content.closingLead} {content.closingEmphasis && <span className="t-italic rl-em">{content.closingEmphasis}</span>}
                      </h2>
                    </div>
                  </div>
                )}
                <span className="rl-rule" aria-hidden="true" />
                <div className="rl-below">
                  {content.closingText && <p className="t-body rl-p">{content.closingText}</p>}
                  <Link href="/work" className="t-meta rl-all">
                    View all work <span aria-hidden="true">↗</span>
                  </Link>
                </div>
              </div>
            )}

            <span className="rl-run" aria-hidden="true" />
            <span className="rl-ea" aria-hidden="true" />
            <span className="rl-eb" aria-hidden="true" />
            {n > 0 && (
              <div className="rl-rail" aria-hidden="true">
                <p className="rl-count">
                  {projects.map((p, k) => (
                    <span key={p.slug}>
                      {two(k + 1)} / {two(n)}
                    </span>
                  ))}
                </p>
                <Link href="/work" className="rl-all" tabIndex={-1}>
                  View all work <span>↗</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
