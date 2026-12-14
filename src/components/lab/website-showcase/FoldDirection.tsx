"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { PROJECT, SECTIONS, pad2, type Breakpoint } from "./project";
import { COMMON_GAPS, LabNotes, Shot, Visit, scrollTrackTo, useInspect, useNarrow, useReducedMotion, useTrackProgress } from "./primitives";

/**
 * A — THE FOLD (lab only).
 * The website is one continuous strip, its sections laid end to end in page order, folded like a leporello with
 * fixed alternating creases. Native scrolling moves the strip through a fixed focus line: the section at the focus
 * opens flat and front-facing (no tilt, no depth, no scale — so the capture stays sharp and readable), its
 * neighbours fold away above and below, and between two sections the crease itself passes through the centre.
 * Each section holds flat for a stretch of scroll (the inspection moment) before the next one unfolds.
 */

const N = SECTIONS.length;
const STEP_SVH = 90; // scroll per section
const PLATEAU = 0.24; // |distance| from the focus that stays perfectly flat
const useIso = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const smooth = (t: number) => t * t * (3 - 2 * t);

export function FoldDirection() {
  const reduced = useReducedMotion();
  const narrow = useNarrow();
  const bp: Breakpoint = narrow ? "phone" : "desktop";
  const inspect = useInspect();
  const rail = (
    <header className="wsa-rail">
      <p className="t-meta ws-red">{PROJECT.discipline} · {PROJECT.year}</p>
      <h1 className="t-display wsa-h1">
        Rebel Mind <span className="t-italic ws-red">Zone</span>
      </h1>
      <p className="t-body wsa-intro">{PROJECT.intro}</p>
      <Visit />
      <p className="t-meta ws-standin">{PROJECT.standIn}</p>
    </header>
  );
  return (
    <main className="wsa" data-dir="a">
      {reduced ? <FoldStatic bp={bp} rail={rail} onInspect={inspect.show} /> : <FoldScene key={bp} bp={bp} rail={rail} onInspect={inspect.show} />}
      {inspect.node}
      <div className="wsa-notes">
        <LabNotes
          title="A · The Fold"
          signature="The site as one strip folded like a leporello. Scrolling carries each crease through the centre: a section unfolds flat and front-facing, holds for inspection, then folds away as the next one opens. Fold lines are the real section boundaries, so the stack above and below is the page itself, in order."
          assets={["One capture per homepage section at desktop width (1440×900 @2x)", "The same sections at phone width (390×844 @2x) for the mobile composition", "Optional: a tall full-page capture per section if a section is taller than one screen"]}
          gaps={[...COMMON_GAPS, "Sections that scroll-animate are shown at one settled frame each."]}
        />
      </div>
    </main>
  );
}

function FoldScene({ bp, rail, onInspect }: { bp: Breakpoint; rail: ReactNode; onInspect: (bp: Breakpoint, id: (typeof SECTIONS)[number]["id"]) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const shades = useRef<(HTMLElement | null)[]>([]);
  const size = useRef({ w: 0, h: 0, sh: 0 });
  const [active, setActive] = useState(0);
  const [settled, setSettled] = useState(true);
  const [reach, setReach] = useState(2); // images are requested only for panels near the focus
  const phone = bp === "phone";
  const ratio = phone ? 390 / 844 : 1440 / 900;
  const maxAngle = phone ? 70 : 74;
  const last = useRef(0);

  // Panel size from the scene box; the capture's proportions are never changed.
  useIso(() => {
    const el = scene.current;
    if (!el) return;
    const fit = () => {
      const sw = el.clientWidth;
      const sh = el.clientHeight;
      let h = phone ? sh * 0.8 : Math.min(sh * 0.76, (sw * 0.94) / ratio);
      let w = h * ratio;
      if (w > sw * 0.92) {
        w = sw * 0.92;
        h = w / ratio;
      }
      size.current = { w: Math.round(w), h: Math.round(h), sh };
      el.style.setProperty("--pw", `${Math.round(w)}px`);
      el.style.setProperty("--ph", `${Math.round(h)}px`);
      el.style.setProperty("--persp", `${Math.round(h * (phone ? 3.6 : 5))}px`);
      layout(last.current);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, [phone, ratio]);

  function layout(p: number) {
    last.current = p;
    const { h: H, sh } = size.current;
    if (!H) return;
    const rad = (maxAngle * Math.PI) / 180;
    // Chain of panels in page order. Fixed creases: even panels tilt one way, odd panels the other.
    const ang: number[] = [];
    const start: [number, number][] = [];
    let y = 0;
    let z = 0;
    for (let i = 0; i < N; i++) {
      const d = Math.abs(i - p);
      const t = d <= PLATEAU ? 0 : smooth(Math.min(1, (d - PLATEAU) / (1 - PLATEAU)));
      const a = (i % 2 === 0 ? 1 : -1) * rad * t;
      ang.push(a);
      start.push([y, z]);
      y += H * Math.cos(a);
      z += H * Math.sin(a);
    }
    // The focus point travels along the strip; it is pinned to the centre of the scene at depth 0.
    const f = Math.min(N - 1e-6, Math.max(0, p + 0.5));
    const j = Math.floor(f);
    const u = f - j;
    const fy = start[j][0] + u * H * Math.cos(ang[j]);
    const fz = start[j][1] + u * H * Math.sin(ang[j]);
    const oy = sh / 2 - fy;
    for (let i = 0; i < N; i++) {
      const el = panels.current[i];
      if (!el) continue;
      const d = Math.abs(i - p);
      if (d > 4.5) {
        el.style.visibility = "hidden";
        continue;
      }
      el.style.visibility = "visible";
      const ty = start[i][0] + oy;
      const tz = start[i][1] - fz;
      const flat = Math.abs(ang[i]) < 1e-4 && Math.abs(tz) < 0.5;
      // Settled: a plain 2D translate, nothing that could soften the capture.
      el.style.transform = flat ? `translate3d(-50%, ${ty.toFixed(1)}px, 0)` : `translate3d(-50%, ${ty.toFixed(2)}px, ${tz.toFixed(2)}px) rotateX(${ang[i].toFixed(4)}rad)`;
      const s = shades.current[i];
      if (s) {
        const k = Math.abs(Math.sin(ang[i]));
        // Paper shading only: the fold facing down darkens more than the fold facing up.
        s.style.opacity = String(ang[i] > 0 ? k * 0.72 : k * 0.4);
      }
    }
    const k = Math.round(p);
    const isSettled = Math.abs(p - k) <= PLATEAU;
    setActive((a) => (a === k ? a : k));
    setSettled((s) => (s === isSettled ? s : isSettled));
    setReach((r) => (k + 2 > r ? k + 2 : r));
  }

  useTrackProgress(track, (prog) => layout(prog * (N - 1)));

  const go = (i: number) => scrollTrackTo(track.current, i / (N - 1), false);
  const sec = SECTIONS[active];

  return (
    <>
      <div className="wsa-side">
        {rail}
        <nav className="wsa-index" aria-label="Sections of the website">
          <ol>
            {SECTIONS.map((s, i) => (
              <li key={s.id}>
                <button type="button" onClick={() => go(i)} aria-current={i === active ? "step" : undefined}>
                  <span>{pad2(i + 1)}</span> {s.name}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>
      <div ref={track} className="wsa-track" style={{ height: `calc(100svh + ${(N - 1) * STEP_SVH}svh)` }}>
        <div className="wsa-stage">
          <div ref={scene} className="wsa-scene" data-bp={bp}>
            <div className="wsa-strip">
              {SECTIONS.map((s, i) => (
                <div key={s.id} ref={(el) => void (panels.current[i] = el)} className="wsa-panel" aria-hidden={i !== active}>
                  {i <= reach && <Shot bp={bp} id={s.id} eager={i === 0} sizes={phone ? "80vw" : "min(72vw, 1180px)"} />}
                  <i ref={(el) => void (shades.current[i] = el)} className={`wsa-shade ${i % 2 === 0 ? "dn" : "up"}`} />
                </div>
              ))}
            </div>
          </div>
          <div className={`wsa-cap ${settled ? "on" : ""}`} aria-live="polite">
            <p className="t-meta">
              <span className="ws-red">{pad2(active + 1)}</span> / {pad2(N)} · {sec.name}
            </p>
            <p className="wsa-note">{sec.note}</p>
            <button type="button" className="ws-btn" onClick={() => onInspect(bp, sec.id)}>
              Inspect at actual size
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

/** Reduced motion: the same strip, already unfolded — every section flat, in order, with its note. */
function FoldStatic({ bp, rail, onInspect }: { bp: Breakpoint; rail: ReactNode; onInspect: (bp: Breakpoint, id: (typeof SECTIONS)[number]["id"]) => void }) {
  return (
    <>
      <div className="wsa-side">{rail}</div>
      <ol className="wsa-static" aria-label="Sections of the website">
        {SECTIONS.map((s, i) => (
          <li key={s.id}>
            <Shot bp={bp} id={s.id} eager={i === 0} sizes={bp === "phone" ? "86vw" : "min(72vw, 1180px)"} />
            <div className="wsa-cap on">
              <p className="t-meta">
                <span className="ws-red">{pad2(i + 1)}</span> / {pad2(N)} · {s.name}
              </p>
              <p className="wsa-note">{s.note}</p>
              <button type="button" className="ws-btn" onClick={() => onInspect(bp, s.id)}>
                Inspect at actual size
              </button>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
