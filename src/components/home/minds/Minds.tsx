"use client";

// styles: home-sections.css (bundled for the homepage; see that file)
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import type { MindsContent } from "@/content/types";
import { useEntrance } from "@/lib/use-entrance";
import { responsiveImg } from "@/lib/media/responsive";

/**
 * Minds — columns of minds / team members (formerly "ServiceFins"; canvas "HOME - MINDS SECTION"). NOT a services section:
 * the Services section is the lens (`ServicesLens`).
 *
 * Layout: a flat red space (80 px desktop / 40 px mobile, same red as the lens) sits above the columns, in normal flow; nothing under them.
 * No visible label/caption: the section is exactly as tall as the columns (an sr-only heading names it).
 * Any number of members, one open at a time. Desktop (≥ 1024 px): the approved composition is eight columns filling the FULL viewport
 * width; fewer members share the width the same way, more keep the eight-column sizes and continue to the RIGHT inside a horizontal
 * scroller (native trackpad/touch, prev/next buttons, keyboard focus) — the section never gets taller. Each column is a real <button>.
 * Below 1024 px ("mini fins", canvas "RMZ — Minds / Mobile options", option B): the same columns as narrow red fins with vertical names in a
 * horizontal scroller; one fin is open at a time as a cream card whose portrait is sized as close to the desktop's 520 × 380 as the screen
 * allows (see minds.css). A counter sits in the red space above, prev/next buttons below; the opened fin settles at the left gutter.
 * Horizontal browsing never takes over vertical page scrolling: no wheel capture, no pinning, no scroll mapping.
 * Phone / tablet: when the visitor's sideways swipe stops, one of the fins then on screen, picked at random, opens on its own (no tap needed) —
 * until the visitor opens a mind themselves (tap, previous / next button or key); from then on nothing opens by itself for the rest of the visit to the page.
 *
 * Desktop entrance: the columns grow DOWNWARD from their fixed top edge as the page scrolls (shuffled per-column offsets) — ONCE per mount.
 * Until approved names/roles/biographies/portraits exist, entries are labelled temporary placeholders.
 */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/** Columns in the approved desktop composition: more members than this keep the reference sizes and continue sideways (minds.css `--ref`). */
const REF = 8;
/** sessionStorage key: the "more to the side" hint has been shown this visit. */
const HINT_KEY = "rmz:minds-hint";
const HINT_MS = 4200;
/** sessionStorage: the phone / tablet first-visit demo (first card opens, then the next) has played this visit. */
const DEMO_KEY = "rmz:minds-demo";
/** Demo timing (ms after most of the fins came into view): the first card opens, rests, then the track moves on and opens the next one. */
const DEMO_OPEN_MS = 450;
const DEMO_HOLD_MS = 1800;
const DEMO_SETTLE_MS = 1100;
/** Any of these inside the section ends the demo at once: the visitor has taken over. */
const DEMO_STOP = ["pointerdown", "touchstart", "keydown", "focusin"] as const;
/** Phone / tablet: a swipe counts as stopped once the track has been still this long (covers momentum scrolling), then a random fin on screen opens. */
const SWIPE_IDLE_MS = 160;

// Desktop reveal: each column has its own slot 0…n−1 in ONE shuffled permutation per page load (module-level, so remounts/strict mode reuse it).
// The slot only offsets when that column starts/finishes growing (irregular, not left→right) — never positions, content or state.
let revealOrder: number[] | null = null;
function getRevealOrder(n: number): number[] {
  if (revealOrder && revealOrder.length === n) return revealOrder;
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  revealOrder = a;
  return a;
}

const DESKTOP = "(min-width: 1024px)";
/** A column's visible box: every .mind is open-width and clipped (minds.css), so its own rect is not what shows; .mind-box is. */
const visibleBox = (el: HTMLElement) => (el.querySelector<HTMLElement>(".mind-box") ?? el).getBoundingClientRect();
const REDUCED = "(prefers-reduced-motion: reduce)";
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const reducedMotion = () => window.matchMedia(REDUCED).matches;

export function Minds({ content }: { content: MindsContent }) {
  const { items } = content;
  const uid = useId();
  const n = items.length;
  const initial = Math.max(0, items.findIndex((i) => i.id === content.initialOpenId));
  const [selState, setSel] = useState(initial);
  const sel = Math.min(selState, Math.max(0, n - 1)); // one column / fin is always open, on every screen size
  const hoverT = useRef(0); // hover-to-open (mouse only): a short rest on a column opens it
  const hoverI = useRef(-1);
  const takenOver = useRef(false); // the visitor has opened a mind themselves (tap / key / prev-next): the random opening after a swipe stops for good
  const userPick = useRef(false); // the last selection came from a click / tap / key / prev-next (not hover): bring that column fully into view
  const rootRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  /** Reveal state survives effect re-runs (strict mode, member count changes): once complete it never runs again for this mount. */
  const reveal = useRef({ done: false, max: 0, finish: () => {} });
  const [scroll, setScroll] = useState({ overflow: false, start: true, end: true });
  const [hint, setHint] = useState<"off" | "on" | "gone">("off");
  const hintRef = useRef(hint);
  useEffect(() => {
    hintRef.current = hint;
  }, [hint]);

  // ── Desktop scroll-linked reveal, ONE-SHOT. Columns are laid out at their FINAL size from the start (nothing reflows); each `.mind` (the single
  // outer wrapper: red panel, cream card, portrait, text — everything) is masked from the bottom with clip-path; nothing is scaled, translated or
  // faded. `--rp` (0…1) follows the scroll position but only ever INCREASES (scrolling back never retracts it), and the reveal is finished
  // immediately — and then switched off for the rest of the mount — when it completes, when the section leaves the screen mid-reveal (either way),
  // on a jump past it, on horizontal browsing or keyboard use inside it, or if the layout leaves desktop. Reduced motion, mobile and no-JS never
  // get the mask (server markup = complete).
  useIsoLayoutEffect(() => {
    const R = reveal.current;
    const root = rootRef.current;
    const list = listRef.current;
    if (R.done || !root || !list || n === 0) return;
    const desktop = window.matchMedia(DESKTOP);
    const reduced = window.matchMedia(REDUCED);
    if (!desktop.matches || reduced.matches) {
      R.done = true; // mobile (own one-shot entrance) or reduced motion: final state, and nothing to replay later
      return;
    }
    const order = getRevealOrder(n);
    list.querySelectorAll<HTMLElement>(".mind").forEach((li, i) => li.style.setProperty("--o", String(order[i])));
    // Light smoothing: `cur` (rendered) eases toward the ratcheted target with frame-rate-independent exponential damping (≈ 135 ms), snaps when
    // within SNAP (exact endpoints) and on big jumps / stalled frames. The loop runs only while cur ≠ target.
    const TAU = 45;
    const SNAP = 0.002;
    const JUMP = 0.3;
    let raf = 0;
    let last = 0;
    let cur = -1;
    const write = (v: number) => {
      cur = v;
      list.style.setProperty("--rp", v === 0 ? "0" : v === 1 ? "1" : v.toFixed(4));
      if (v >= 1) finish();
    };
    let start = 0, D = 1;
    const measureEntrance = () => {
      const vh = window.innerHeight;
      const hh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 92;
      start = hh + 0.8 * (vh - hh); // section top at 80 % of the usable viewport (below the header) → reveal begins
      const above = parseFloat(getComputedStyle(root).paddingTop) || 0; // the flat red space above the columns
      const end = vh - list.offsetHeight - 20 - above; // section top at which the complete list is on screen
      D = clamp(start - end, 380, 760);
    };
    const target = (): number => {
      R.max = Math.max(R.max, clamp((start - root.getBoundingClientRect().top) / D, 0, 1)); // ratchet: never goes back
      return R.max;
    };
    const tick = (now: number) => {
      raf = 0;
      const t = target();
      const dt = last ? now - last : 16;
      last = now;
      if (cur < 0 || dt > 100 || Math.abs(t - cur) > JUMP) return write(t);
      const d = t - cur;
      if (Math.abs(d) <= SNAP) return write(t);
      write(cur + d * (1 - Math.exp(-dt / TAU)));
      if (!R.done) raf = requestAnimationFrame(tick);
    };
    const kick = () => {
      if (!raf && !R.done) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    };
    const resnap = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (!desktop.matches || reduced.matches) return finish();
      measureEntrance();
      write(target());
    };
    const hh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 92;
    // Left the screen (either way) after the reveal had started → complete it, so coming back always shows the final state.
    const io = new IntersectionObserver((es) => !es[es.length - 1].isIntersecting && R.max > 0 && finish(), { rootMargin: `-${hh}px 0px 0px 0px` });
    const onKey = () => finish();
    const cleanup = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      io.disconnect();
      window.removeEventListener("scroll", kick);
      window.removeEventListener("resize", resnap);
      desktop.removeEventListener("change", resnap);
      reduced.removeEventListener("change", resnap);
      root.removeEventListener("keydown", onKey, true);
      root.removeAttribute("data-reveal");
      list.style.removeProperty("--rp");
    };
    function finish() {
      if (R.done) return;
      R.done = true;
      R.max = 1;
      cleanup(); // no mask at all from now on: every column (including ones off to the side) is in its final, fully visible state
    }
    R.finish = finish;
    root.dataset.reveal = "on";
    resnap();
    if (R.done) return;
    io.observe(root);
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", resnap);
    desktop.addEventListener("change", resnap);
    reduced.addEventListener("change", resnap);
    root.addEventListener("keydown", onKey, true); // keyboard users never meet a partly hidden section
    return () => {
      R.finish = () => {};
      cleanup(); // unmount / strict-mode re-run: never leave anything masked (a re-run resumes from R.max, never lower)
    };
  }, [n]);
  useEntrance(rootRef, { mediaQuery: "(max-width: 1023.98px)" }); // mobile accordion only: unchanged one-shot staggered lift (see minds.css)

  // ── Horizontal browsing state: does the track overflow, and are we at either end? (Only flips React state when a value changes.)
  const measure = useCallback(() => {
    const s = scrollerRef.current;
    if (!s) return;
    const max = s.scrollWidth - s.clientWidth;
    const next = { overflow: max > 2, start: s.scrollLeft <= 2, end: s.scrollLeft >= max - 2 };
    setScroll((p) => (p.overflow === next.overflow && p.start === next.start && p.end === next.end ? p : next));
  }, []);

  useEffect(() => {
    const s = scrollerRef.current;
    const list = listRef.current;
    if (!s || !list) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(s);
    ro.observe(list);
    let x = s.scrollLeft;
    const onScroll = () => {
      measure();
      if (Math.abs(s.scrollLeft - x) < 1) return; // vertical-only events never reach here, but be strict
      x = s.scrollLeft;
      reveal.current.finish(); // browsing sideways: everything (including offscreen columns) is fully revealed
      if (hintRef.current === "on") setHint("gone");
    };
    s.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      ro.disconnect();
      s.removeEventListener("scroll", onScroll);
    };
  }, [measure, n]);

  // ── "More to the side" hint: once, when the section first comes into view AND the track overflows; at most once per visit (sessionStorage).
  // Never moves the cards; fades after HINT_MS or on the first horizontal interaction.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !scroll.overflow || hint !== "off") return;
    try {
      if (sessionStorage.getItem(HINT_KEY)) return;
    } catch {
      // storage unavailable: show it (once per mount)
    }
    const io = new IntersectionObserver(
      (es) => {
        const e = es[es.length - 1];
        if (!e.isIntersecting) return;
        io.disconnect();
        try {
          sessionStorage.setItem(HINT_KEY, "1");
        } catch {
          // storage unavailable
        }
        setHint("on");
      },
      { threshold: 0.3 },
    );
    io.observe(root);
    return () => io.disconnect();
  }, [scroll.overflow, hint]);
  useEffect(() => {
    if (hint !== "on") return;
    const t = window.setTimeout(() => setHint("gone"), HINT_MS);
    return () => window.clearTimeout(t);
  }, [hint]);

  /** Scroll the track just enough to show `el` (never moves the page vertically). */
  const bringIntoView = useCallback((el: HTMLElement, smooth: boolean) => {
    const s = scrollerRef.current;
    if (!s) return;
    const sr = s.getBoundingClientRect();
    const r = visibleBox(el);
    const pad = parseFloat(getComputedStyle(s).scrollPaddingLeft) || 0;
    let dx = 0;
    if (r.left < sr.left + pad) dx = r.left - sr.left - pad;
    else if (r.right > sr.right - pad) dx = Math.min(r.right - sr.right + pad, r.left - sr.left - pad);
    if (Math.abs(dx) > 1) s.scrollBy({ left: dx, behavior: smooth && !reducedMotion() ? "smooth" : "auto" });
  }, []);

  /** Phone / tablet (mini fins): scroll the track so fin `i` starts at the left gutter (the list's own padding). The fins before an opened fin are
   *  all closed, so its final place is simply index × (closed fin + gap), known before the width animation ends. Clamped by the browser at the end. */
  const settleFin = useCallback((i: number, smooth: boolean) => {
    const s = scrollerRef.current;
    const list = listRef.current;
    if (!s || !list) return;
    const cs = getComputedStyle(list);
    const step = (parseFloat(cs.getPropertyValue("--shut")) || 52) + (parseFloat(cs.getPropertyValue("--gap")) || 8);
    s.scrollTo({ left: i * step, behavior: smooth ? "smooth" : "auto" });
  }, []);

  // A column opened by click / key grows to the plate width; once it has (0.7 s width transition, or at once with reduced motion), make sure all of it
  // is visible. Hover-opened columns never move the track (cards are never slid around under the pointer).
  // Phone / tablet: the opened fin settles at the left gutter straight away, alongside the width animation.
  useEffect(() => {
    if (!userPick.current) return;
    userPick.current = false;
    const li = listRef.current?.querySelectorAll<HTMLElement>(".mind")[sel];
    if (!li) return;
    if (!window.matchMedia(DESKTOP).matches) {
      settleFin(sel, !reducedMotion());
      return;
    }
    const go = () => bringIntoView(li, true);
    if (reducedMotion()) {
      const r = requestAnimationFrame(go);
      return () => cancelAnimationFrame(r);
    }
    const t = window.setTimeout(go, 720);
    return () => window.clearTimeout(t);
  }, [sel, bringIntoView, settleFin]);

  // Phone / tablet: on load (and when the layout switches from desktop), the open fin starts at the left gutter.
  const selRef = useRef(sel);
  useEffect(() => {
    selRef.current = sel;
  }, [sel]);
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP);
    const place = () => {
      if (!mq.matches) settleFin(selRef.current, false);
    };
    place();
    mq.addEventListener("change", place);
    return () => mq.removeEventListener("change", place);
  }, [n, settleFin]);

  // ── Phone / tablet, first visit only: a short demo so the visitor sees there are more minds to the side. While the section is still off screen the
  // fins are all closed (a row of red strips, many names at once); when most of the track comes into view the first card opens, rests, then the track
  // moves on and opens the next one — the same move a swipe or the next button makes (the button pulses once, minds.css). Once per tab session
  // (sessionStorage), never on desktop, with reduced motion, when the section is entered by its anchor, or when it is already on screen at load.
  // Any touch, click, key or focus inside the section ends it at once (a still-closed row reopens on the first card); so does leaving the screen.
  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    const s = scrollerRef.current;
    if (!root || !s || n < 2) return;
    if (window.matchMedia(DESKTOP).matches || reducedMotion() || typeof IntersectionObserver === "undefined") return;
    try {
      if (sessionStorage.getItem(DEMO_KEY)) return;
    } catch {
      // storage unavailable: still at most once per mount
    }
    if (window.location.hash === "#minds" || root.getBoundingClientRect().top < window.innerHeight) return;
    const first = initial;
    const next = Math.min(first + 1, n - 1);
    const hh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 84;
    const mq = window.matchMedia(DESKTOP);
    const timers: number[] = [];
    let state: "armed" | "playing" | "done" = "armed";
    function end() {
      if (state === "done") return;
      state = "done";
      timers.forEach((t) => window.clearTimeout(t));
      io.disconnect();
      for (const ev of DEMO_STOP) root!.removeEventListener(ev, end, true);
      mq.removeEventListener("change", end);
      delete root!.dataset.demo;
      setSel((v) => (v < 0 ? first : v)); // never leave the row all closed
    }
    function play() {
      state = "playing";
      try {
        sessionStorage.setItem(DEMO_KEY, "1");
      } catch {
        // storage unavailable
      }
      root!.dataset.demo = "open";
      timers.push(
        window.setTimeout(() => {
          setSel(first);
          settleFin(first, true);
        }, DEMO_OPEN_MS),
      );
      timers.push(
        window.setTimeout(() => {
          root!.dataset.demo = "swipe";
          setSel(next);
          settleFin(next, true);
        }, DEMO_OPEN_MS + DEMO_HOLD_MS),
      );
      timers.push(window.setTimeout(end, DEMO_OPEN_MS + DEMO_HOLD_MS + DEMO_SETTLE_MS));
    }
    const io = new IntersectionObserver(
      (es) => {
        const e = es[es.length - 1];
        if (state === "armed" && e.intersectionRatio >= 0.6) play();
        else if (state === "playing" && !e.isIntersecting) end();
      },
      { threshold: [0, 0.6], rootMargin: `-${hh}px 0px 0px 0px` },
    );
    setSel(-1); // before paint and off screen: the closed row the demo opens from
    io.observe(s);
    for (const ev of DEMO_STOP) root.addEventListener(ev, end, true);
    mq.addEventListener("change", end);
    return end;
  }, [n, initial, settleFin]);

  // ── Phone / tablet: a sideways swipe opens a random mind. When the visitor's swipe (finger or trackpad) has stopped — momentum included — one of the
  // closed fins then mostly on screen, picked at random, opens and settles at the left gutter, the same move a tap makes; the strip stays where they
  // swiped. Only the visitor's own sideways swipes count: vertical page scrolling, taps and the track's own settling moves never trigger it. Never on desktop.
  useEffect(() => {
    const s = scrollerRef.current;
    const list = listRef.current;
    if (!s || !list || n < 2) return;
    const mq = window.matchMedia(DESKTOP);
    let swiping = false; // a sideways swipe by the visitor is under way (or still coasting)
    let down = false; // a finger is on the track
    let x0 = 0;
    let y0 = 0;
    let idle = 0;
    const openRandom = () => {
      idle = 0;
      if (!swiping || down) return;
      swiping = false;
      if (takenOver.current) return;
      if (mq.matches) return;
      const sr = s.getBoundingClientRect();
      const cur = selRef.current;
      const shown: number[] = [];
      list.querySelectorAll<HTMLElement>(".mind").forEach((el, i) => {
        if (i === cur) return;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && Math.min(r.right, sr.right) - Math.max(r.left, sr.left) >= r.width * 0.6) shown.push(i);
      });
      if (!shown.length) return;
      const i = shown[Math.floor(Math.random() * shown.length)];
      setSel(i);
      settleFin(i, !reducedMotion());
    };
    const wait = () => {
      window.clearTimeout(idle);
      idle = window.setTimeout(openRandom, SWIPE_IDLE_MS);
    };
    const onScroll = () => {
      if (swiping) wait();
    };
    const onTouchStart = (e: TouchEvent) => {
      down = true;
      x0 = e.touches[0]?.clientX ?? 0;
      y0 = e.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (swiping || !e.touches[0]) return;
      const dx = Math.abs(e.touches[0].clientX - x0);
      if (dx > 8 && dx > Math.abs(e.touches[0].clientY - y0)) swiping = true;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length) return;
      down = false;
      if (swiping) wait();
    };
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      swiping = true; // trackpad / mouse on a tablet browsing sideways
      wait();
    };
    s.addEventListener("scroll", onScroll, { passive: true });
    s.addEventListener("touchstart", onTouchStart, { passive: true });
    s.addEventListener("touchmove", onTouchMove, { passive: true });
    s.addEventListener("touchend", onTouchEnd, { passive: true });
    s.addEventListener("touchcancel", onTouchEnd, { passive: true });
    s.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      window.clearTimeout(idle);
      s.removeEventListener("scroll", onScroll);
      s.removeEventListener("touchstart", onTouchStart);
      s.removeEventListener("touchmove", onTouchMove);
      s.removeEventListener("touchend", onTouchEnd);
      s.removeEventListener("touchcancel", onTouchEnd);
      s.removeEventListener("wheel", onWheel);
    };
  }, [n, settleFin]);

  // Click / tap / prev-next: open that column or fin (one at a time on every screen size) and bring it into view.
  const pick = (i: number) => {
    if (i < 0 || i >= n) return;
    userPick.current = true;
    takenOver.current = true;
    setSel(i);
  };
  // Desktop: mouse hover opens a column. It reacts only to real pointer MOVEMENT (never to columns sliding under a still cursor while another one closes)
  // and after a brief rest. Phone / tablet: hover does nothing — a mind opens on click / tap only. Keyboard / click are unchanged everywhere.
  const onHover = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !window.matchMedia(DESKTOP).matches) return;
    const li = (e.target as HTMLElement).closest<HTMLElement>(".mind");
    const i = li ? Array.from(e.currentTarget.querySelectorAll(".mind")).indexOf(li) : -1;
    if (i < 0 || i === hoverI.current) return;
    hoverI.current = i;
    window.clearTimeout(hoverT.current);
    if (i === sel) return;
    hoverT.current = window.setTimeout(() => setSel(i), 50);
  };
  const onHoverEnd = () => {
    hoverI.current = -1;
    window.clearTimeout(hoverT.current);
  };
  useEffect(() => () => window.clearTimeout(hoverT.current), []);

  // Keyboard focus: the focused column is always brought fully into the track's view.
  const onFocus = (e: React.FocusEvent) => {
    const t = e.target as HTMLElement;
    if (!t.matches(":focus-visible")) return;
    const li = t.closest<HTMLElement>(".mind");
    if (li) bringIntoView(li, false);
  };

  /** Desktop prev/next (the bar above the columns): move by about one screen, aligned to a column. Phone / tablet use `pick(sel ± 1)` instead. */
  const step = (dir: 1 | -1) => {
    const s = scrollerRef.current;
    const list = listRef.current;
    if (!s || !list) return;
    const targets = [...list.querySelectorAll<HTMLElement>(".mind")];
    const sr = s.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(s).scrollPaddingLeft) || 0;
    const xs = targets.map((el) => {
      const r = visibleBox(el);
      return { l: r.left - sr.left + s.scrollLeft - pad, r: r.right - sr.left + s.scrollLeft };
    });
    const viewR = s.scrollLeft + s.clientWidth;
    let to: number;
    if (dir > 0) to = (xs.find((x) => x.r > viewR + 1) ?? xs[xs.length - 1]).l;
    else {
      const want = s.scrollLeft - (s.clientWidth - pad);
      to = (xs.find((x) => x.l >= want - 1) ?? xs[0]).l;
      if (to >= s.scrollLeft - 1) to = Math.max(0, s.scrollLeft - s.clientWidth * 0.8);
    }
    s.scrollTo({ left: Math.max(0, to), behavior: reducedMotion() ? "auto" : "smooth" });
  };

  if (n === 0) return <div id="minds" className="minds-empty" />; // nothing to show: keep the #minds anchor, take no space

  const scrollerId = `${uid}-track`;
  const total = String(n).padStart(2, "0");
  return (
    <section
      ref={rootRef}
      id="minds"
      aria-labelledby={`${uid}-h`}
      className="minds-root"
      data-overflow={scroll.overflow ? "" : undefined}
      data-wide={n > REF ? "" : undefined}
    >
      {/* Visually hidden: the section keeps an accessible name without any visible caption block. */}
      <h2 id={`${uid}-h`} className="sr-only">
        {content.label}
      </h2>

      {/* Discreet side controls in the flat red space above the columns: only when the track overflows (JS measures it; without JS the
          track is still natively scrollable and every column is reachable by Tab). */}
      <div className="minds-bar" hidden={!scroll.overflow}>
        <span className="minds-hint t-meta" data-state={hint} aria-hidden="true">
          More <span className="minds-hint-arrow">→</span>
        </span>
        <button type="button" className="minds-nav" aria-controls={scrollerId} aria-label="Show previous minds" aria-disabled={scroll.start} onClick={() => !scroll.start && step(-1)}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
        </button>
        <button type="button" className="minds-nav" aria-controls={scrollerId} aria-label="Show more minds" aria-disabled={scroll.end} onClick={() => !scroll.end && step(1)}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
        </button>
      </div>

      <div className="minds-stage">
        <div ref={scrollerRef} id={scrollerId} className="minds-scroller" onFocus={onFocus}>
          <div ref={listRef} role="list" className="minds-list" style={{ "--n": n, "--nf": Math.max(1, n - 1) } as CSSProperties} onPointerMove={onHover} onPointerLeave={onHoverEnd}>
            {items.map((item, i) => {
              const open = i === sel;
              // Geometry (desktop columns and phone / tablet fins alike): left = columns before × (closed + gap) + the open column's extra width if it precedes.
              const left = `calc(${i} * (var(--shut) + var(--gap))${sel >= 0 && i > sel ? " + (var(--open) - var(--shut))" : ""})`; // sel −1: all closed (phone demo)
              const style = { "--l": left, "--w": open ? "var(--open)" : "var(--shut)", "--i": i } as CSSProperties;
              const plateId = `${uid}-p${i}`;
              return (
                <div role="listitem" key={item.id} className={`mind ${open ? "mind-open" : ""}`} style={style}>
                  <span className="mind-box" aria-hidden="true" />
                  <button type="button" className="mind-cover" aria-expanded={open} aria-controls={plateId} onClick={() => pick(i)}>
                    <span className="mind-num t-meta" aria-hidden="true">
                      {item.number}
                    </span>
                    <span className="mind-title">{item.name}</span>
                  </button>

                  <div id={plateId} role="region" aria-label={item.name} className="mind-plate">
                    <div className="mind-plate-in">
                      <div className="mind-img">
                        {item.image ? (
                          // eslint-disable-next-line @next/next/no-img-element -- fixed-ratio cropped portrait
                          <img
                            src={item.image.src}
                            alt={item.image.alt}
                            {...responsiveImg(item.image.src, "(max-width: 1023px) 100vw, 40vw", item.image.width)}
                            loading="lazy"
                            decoding="async"
                            style={{ objectPosition: item.imagePosition }}
                            onError={(e) => (e.currentTarget.style.visibility = "hidden")} // broken file: the neutral plate shows instead
                          />
                        ) : item.copyStatus === "placeholder" ? (
                          <div className="mind-ph t-meta text-[10px]">
                            Temporary placeholder · {item.number} {item.name} · portrait 520×380
                          </div>
                        ) : (
                          // No portrait yet: desktop shows the neutral plate; phone / tablet show the large italic number instead (minds.css).
                          <div className="mind-ph" aria-hidden="true">
                            <span className="mind-ph-num">{item.number}.</span>
                          </div>
                        )}
                      </div>
                      <div className="mind-body">
                        <p className="mind-kicker t-meta">
                          {item.number} · {item.role}
                        </p>
                        <p className="mind-h">{item.name}</p>
                        <p className="mind-d">{item.bio}</p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Phone / tablet only (hidden on desktop by CSS): which mind is open, and the previous / next mind; the opened fin settles at the left gutter. */}
      <div className="minds-mnav">
        <span className="minds-mnav-text t-meta" aria-hidden="true">
          <span className="minds-mnav-count">
            {items[sel]?.number ?? "—"} / {total}
          </span>
          <span className="minds-mnav-hint">Tap a fin · swipe for more</span>
        </span>
        <span className="minds-mnav-btns">
          <button type="button" className="minds-mbtn" aria-controls={scrollerId} aria-label="Previous mind" aria-disabled={sel <= 0} onClick={() => pick(sel - 1)}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
          </button>
          <button type="button" className="minds-mbtn minds-mbtn-next" aria-controls={scrollerId} aria-label="Next mind" aria-disabled={sel >= n - 1} onClick={() => pick(sel + 1)}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
          </button>
        </span>
      </div>
    </section>
  );
}
