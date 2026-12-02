"use client";

import "./minds.css";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { MindsContent } from "@/content/types";
import { useEntrance } from "@/lib/use-entrance";

/**
 * Minds — columns of minds / team members (formerly "ServiceFins"; canvas "HOME - MINDS SECTION"). NOT a services section:
 * the Services section is the lens (`ServicesLens`).
 *
 * Layout: a flat red space (80 px desktop / 40 px mobile, same red as the lens) sits above the columns, in normal flow; nothing under them.
 * No visible label/caption: the section is exactly as tall as the columns (an sr-only heading names it).
 * Any number of members, one open at a time. Desktop (≥ 1024 px): the approved composition is eight columns filling the FULL viewport
 * width; fewer members share the width the same way, more keep the eight-column sizes and continue to the RIGHT inside a horizontal
 * scroller (native trackpad/touch, prev/next buttons, keyboard focus) — the section never gets taller. Each column is a real <button>.
 * Below 1024 px (MOBILE PASS — pending design review) the columns are the vertical accordion, in pages of eight rows; extra pages sit
 * side by side in the same kind of scroller, so the section is never taller than the eight-row accordion.
 * Horizontal browsing never takes over vertical page scrolling: no wheel capture, no pinning, no scroll mapping.
 *
 * Desktop entrance: the columns grow DOWNWARD from their fixed top edge as the page scrolls (shuffled per-column offsets) — ONCE per mount.
 * Until approved names/roles/biographies/portraits exist, entries are labelled temporary placeholders.
 */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/** Rows per mobile accordion page (the approved accordion height). Extra members start a new page to the side. */
const PAGE = 8;
/** sessionStorage key: the "more to the side" hint has been shown this visit. */
const HINT_KEY = "rmz:minds-hint";
const HINT_MS = 4200;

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
const REDUCED = "(prefers-reduced-motion: reduce)";
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const reducedMotion = () => window.matchMedia(REDUCED).matches;

export function Minds({ content }: { content: MindsContent }) {
  const { items } = content;
  const uid = useId();
  const n = items.length;
  const initial = Math.max(0, items.findIndex((i) => i.id === content.initialOpenId));
  const [selState, setSel] = useState(initial);
  const sel = Math.min(selState, Math.max(0, n - 1));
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
    const target = (): number => {
      const vh = window.innerHeight;
      const hh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 92;
      const start = hh + 0.8 * (vh - hh); // section top at 80 % of the usable viewport (below the header) → reveal begins
      const above = parseFloat(getComputedStyle(root).paddingTop) || 0; // the flat red space above the columns
      const end = vh - list.offsetHeight - 20 - above; // section top at which the complete list is on screen
      const D = clamp(start - end, 380, 760);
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
    const r = el.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(s).scrollPaddingLeft) || 0;
    let dx = 0;
    if (r.left < sr.left + pad) dx = r.left - sr.left - pad;
    else if (r.right > sr.right - pad) dx = Math.min(r.right - sr.right + pad, r.left - sr.left - pad);
    if (Math.abs(dx) > 1) s.scrollBy({ left: dx, behavior: smooth && !reducedMotion() ? "smooth" : "auto" });
  }, []);

  // A newly opened column grows to the plate width; once it has (0.7 s width transition, or at once with reduced motion), make sure all of it is visible.
  const opened = useRef(false);
  useEffect(() => {
    if (!opened.current) {
      opened.current = true; // not on mount: the initial open column is wherever the editor put it
      return;
    }
    const li = listRef.current?.querySelectorAll<HTMLElement>(".mind")[sel];
    if (!li) return;
    const go = () => bringIntoView(li, true);
    if (reducedMotion() || !window.matchMedia(DESKTOP).matches) {
      const r = requestAnimationFrame(go);
      return () => cancelAnimationFrame(r);
    }
    const t = window.setTimeout(go, 720);
    return () => window.clearTimeout(t);
  }, [sel, bringIntoView]);

  // Keyboard focus: the focused column is always brought fully into the track's view.
  const onFocus = (e: React.FocusEvent) => {
    const t = e.target as HTMLElement;
    if (!t.matches(":focus-visible")) return;
    const li = t.closest<HTMLElement>(".mind");
    if (li) bringIntoView(li, false);
  };

  /** Prev/next: move by about one screen, aligned to a column (desktop) or a page (mobile). */
  const step = (dir: 1 | -1) => {
    const s = scrollerRef.current;
    const list = listRef.current;
    if (!s || !list) return;
    const desktop = window.matchMedia(DESKTOP).matches;
    const targets = [...list.querySelectorAll<HTMLElement>(desktop ? ".mind" : ".minds-page")];
    const sr = s.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(s).scrollPaddingLeft) || 0;
    const xs = targets.map((el) => {
      const r = el.getBoundingClientRect();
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

  const pages = Math.ceil(n / PAGE);
  const scrollerId = `${uid}-track`;
  return (
    <section
      ref={rootRef}
      id="minds"
      aria-labelledby={`${uid}-h`}
      className="minds-root"
      data-overflow={scroll.overflow ? "" : undefined}
      data-paged={pages > 1 ? "" : undefined}
      data-wide={n > PAGE ? "" : undefined}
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
          <div ref={listRef} role="list" className="minds-list" style={{ "--n": n, "--nf": Math.max(1, n - 1) } as CSSProperties}>
            {Array.from({ length: pages }, (_, pg) => (
              // A page groups up to eight rows for the mobile accordion; on desktop it has no box of its own (display: contents).
              <div key={pg} role="none" className="minds-page">
                {items.slice(pg * PAGE, pg * PAGE + PAGE).map((item, k) => {
                  const i = pg * PAGE + k;
                  const open = i === sel;
                  // Desktop geometry: left = columns before × (closed + gap) + the open column's extra width if it precedes.
                  const left = `calc(${i} * (var(--shut) + var(--gap))${i > sel ? " + (var(--open) - var(--shut))" : ""})`;
                  const style = { "--l": left, "--w": open ? "var(--open)" : "var(--shut)", "--i": k } as CSSProperties;
                  const plateId = `${uid}-p${i}`;
                  return (
                    <div role="listitem" key={item.id} className={`mind ${open ? "mind-open" : ""}`} style={style}>
                      <button type="button" className="mind-cover" aria-expanded={open} aria-controls={plateId} onClick={() => setSel(i)}>
                        <span className="mind-num t-meta" aria-hidden="true">
                          {item.number}
                        </span>
                        <span className="mind-title">{item.name}</span>
                        <span className="mind-icon" aria-hidden="true" />
                      </button>

                      <div id={plateId} role="region" aria-label={item.name} className="mind-plate">
                        <div className="mind-plate-in">
                          <div className="mind-img">
                            {item.image ? (
                              // eslint-disable-next-line @next/next/no-img-element -- fixed-ratio cropped portrait
                              <img
                                src={item.image.src}
                                alt={item.image.alt}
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
                              <div className="mind-ph" aria-hidden="true" />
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
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
