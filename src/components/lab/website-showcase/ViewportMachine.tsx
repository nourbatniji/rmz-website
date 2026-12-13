"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PROJECT, VIEWPORT, sectionName, type Breakpoint, type SectionId } from "./project";
import { COMMON_GAPS, LabNotes, Shot, Visit, scrollTrackTo, useInspect, useNarrow, useReducedMotion, useTrackProgress } from "./primitives";

/**
 * B — THE VIEWPORT MACHINE (lab only).
 * One section of the website, run through three real viewports. Scrolling drives a measuring machine:
 *   desktop → the 16:10 composition turns a quarter (landscape becomes portrait) and a red scan line re-renders it
 *             as the actual tablet layout;
 *   tablet  → calipers close in on the frame and the scan re-renders the actual phone layout;
 *   phone   → the three layouts are set side by side at their true relative widths (1440 : 834 : 390).
 * Each state holds still for a long stretch of scroll. The screen sizes on the ruler are the capture widths.
 * No device shells: the frame is the viewport itself.
 */

const PICK: { id: SectionId; notes: Record<Breakpoint, string> }[] = [
  {
    id: "about",
    notes: {
      desktop: "Step index on the left, portrait in the middle, title and copy on the right.",
      tablet: "The step index drops away; portrait and title share one row and arrows take over navigation.",
      phone: "Portrait runs full width, the title moves underneath, arrows sit bottom-right.",
    },
  },
  {
    id: "services",
    notes: {
      desktop: "Title top-left, the lens dial centred, the service description bottom-right with its own arrows.",
      tablet: "The title spans the top, the dial shrinks and centres, the description moves under it.",
      phone: "Same stack as tablet, tighter: the title wraps and the dial fills the width.",
    },
  },
  {
    id: "work",
    notes: {
      desktop: "Large title with an intro to its right, filter chips, and a wide stage that shows the neighbouring projects.",
      tablet: "One project card centred; the filter chips run off the edge.",
      phone: "The card fills the width with its name underneath; chips scroll sideways.",
    },
  },
  {
    id: "contact",
    notes: {
      desktop: "Form centred in a narrow column; name and email side by side.",
      tablet: "Name and email stay side by side; the footer already shows below the form.",
      phone: "Every field gets its own row; the send button stays full-strength yellow.",
    },
  },
  {
    id: "hero",
    notes: {
      desktop: "Full-bleed world with the headline lower-left and the world counter on the bottom rail.",
      tablet: "Same world, re-cropped for portrait; the headline keeps its place.",
      phone: "Portrait crop centres the figure; the headline takes more of the width.",
    },
  },
];

const STATES = [
  { id: "desktop", label: "Desktop" },
  { id: "tablet", label: "Tablet" },
  { id: "phone", label: "Phone" },
  { id: "lineup", label: "Side by side" },
] as const;

const STEP_SVH = 110;
const HOLD = 0.3; // each state holds still for ±0.3 of a step
const useIso = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function ViewportMachine() {
  const reduced = useReducedMotion();
  const narrow = useNarrow();
  const inspect = useInspect();
  const [sec, setSec] = useState<SectionId>("about");
  const track = useRef<HTMLDivElement>(null);
  const bench = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const layerD = useRef<HTMLDivElement>(null);
  const layerT = useRef<HTMLDivElement>(null);
  const layerP = useRef<HTMLDivElement>(null);
  const scan = useRef<HTMLElement>(null);
  const px = useRef<HTMLSpanElement>(null);
  const cal = useRef<HTMLDivElement>(null);
  const lineup = useRef<(HTMLElement | null)[]>([]);
  const box = useRef({ W: 0, H: 0 });
  const last = useRef(0);
  const [state, setState] = useState(0);
  const [held, setHeld] = useState(true);
  const notes = PICK.find((p) => p.id === sec)!.notes;

  useIso(() => {
    const el = bench.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      box.current = { W: el.clientWidth, H: el.clientHeight };
      layout(last.current);
    });
    ro.observe(el);
    box.current = { W: el.clientWidth, H: el.clientHeight };
    layout(last.current);
    return () => ro.disconnect();
  }, [narrow, reduced]);

  function fit(ratio: number, W: number, H: number, mw: number, mh: number) {
    let w = W * mw;
    let h = w / ratio;
    if (h > H * mh) {
      h = H * mh;
      w = h * ratio;
    }
    return { w, h };
  }

  function lineupSlots(W: number, H: number) {
    // True relative widths (1440 : 834 : 390). Wide: one row. Narrow: desktop above, tablet + phone below.
    const v = [VIEWPORT.desktop, VIEWPORT.tablet, VIEWPORT.phone];
    const gap = narrow ? 12 : 28;
    if (!narrow) {
      const s = Math.min((W * 0.94 - gap * 2) / (v[0].w + v[1].w + v[2].w), (H * 0.78) / v[1].h);
      const total = (v[0].w + v[1].w + v[2].w) * s + gap * 2;
      let x = (W - total) / 2;
      const base = H / 2 + (v[1].h * s) / 2; // bottoms aligned
      return v.map((vp) => {
        const r = { x, y: base - vp.h * s, w: vp.w * s, h: vp.h * s };
        x += vp.w * s + gap;
        return r;
      });
    }
    const sTop = (W * 0.94) / v[0].w;
    const sBot = Math.min((W * 0.94 - gap) / (v[1].w + v[2].w), (H * 0.94 - v[0].h * sTop - gap) / v[1].h);
    const top = v[0].h * sTop;
    const bottom = v[1].h * sBot;
    const y0 = (H - (top + gap + bottom)) / 2;
    const xb = (W - (v[1].w + v[2].w) * sBot - gap) / 2;
    return [
      { x: (W - v[0].w * sTop) / 2, y: y0, w: v[0].w * sTop, h: top },
      { x: xb, y: y0 + top + gap, w: v[1].w * sBot, h: bottom },
      { x: xb + v[1].w * sBot + gap, y: y0 + top + gap + bottom - v[2].h * sBot, w: v[2].w * sBot, h: v[2].h * sBot },
    ];
  }

  function layout(p: number) {
    last.current = p;
    const { W, H } = box.current;
    const f = frame.current;
    const d = layerD.current;
    const t = layerT.current;
    const ph = layerP.current;
    const sc = scan.current;
    if (!W || !H || !f || !d || !t || !ph || !sc) return;
    const mw = narrow ? 0.94 : 0.9;
    const D = fit(1440 / 900, W, H, mw, 0.84);
    const T = fit(834 / 1194, W, H, mw, 0.9);
    const P = fit(390 / 844, W, H, mw, 0.9);

    const seg = Math.min(2, Math.floor(p));
    let local = clamp((p - seg - HOLD) / (1 - 2 * HOLD));
    if (reduced) local = local < 0.5 ? 0 : 1; // discrete states, no in-between motion
    const k = ease(local);

    let fw = D.w;
    let fh = D.h;
    let fx = W / 2;
    let fy = H / 2;
    let rot = 0;
    let dW = D.w;
    let scanT = 0; // 0 = old layout, 1 = new layout fully drawn
    let showOld: "d" | "t" = "d";
    let showNew: "t" | "p" | null = null;
    let overflow = "hidden";
    let lineupT = 0;
    let width = 1440;

    if (seg === 2) {
      // phone → side by side
      const slots = lineupSlots(W, H);
      fw = lerp(P.w, slots[2].w, k);
      fh = lerp(P.h, slots[2].h, k);
      fx = lerp(W / 2, slots[2].x + slots[2].w / 2, k);
      fy = lerp(H / 2, slots[2].y + slots[2].h / 2, k);
      showOld = "t";
      showNew = "p";
      scanT = 1;
      lineupT = k;
      width = 390;
    } else if (seg === 1) {
      // tablet → phone: calipers close, then the scan redraws the phone layout
      const squeeze = ease(clamp(local / 0.55));
      fw = lerp(T.w, P.w, reduced ? k : squeeze);
      fh = lerp(T.h, P.h, reduced ? k : squeeze);
      scanT = reduced ? k : ease(clamp((local - 0.35) / 0.65));
      showOld = "t";
      showNew = "p";
      width = Math.round(lerp(834, 390, reduced ? k : squeeze));
    } else {
      // desktop → tablet: a quarter turn (landscape becomes portrait), then the scan reflows it into the tablet layout
      const turn = reduced ? k : ease(clamp(local / 0.5));
      const reflow = reduced ? k : ease(clamp((local - 0.5) / 0.5));
      if (local < 0.5 && !reduced) {
        rot = -90 * turn;
        dW = lerp(D.w, T.h, turn);
        fw = dW;
        fh = dW / 1.6;
        overflow = "visible";
        width = 1440;
      } else {
        rot = -90;
        dW = T.h;
        fw = lerp(T.h / 1.6, T.w, reflow);
        fh = T.h;
        scanT = reflow;
        showNew = "t";
        width = Math.round(lerp(1440, 834, reflow));
      }
      if (reduced) {
        rot = k >= 1 ? -90 : 0;
        if (k >= 1) {
          fw = T.w;
          fh = T.h;
          scanT = 1;
          showNew = "t";
          width = 834;
        } else {
          dW = D.w;
          fw = D.w;
          fh = D.h;
        }
      }
    }

    f.style.width = `${fw}px`;
    f.style.height = `${fh}px`;
    f.style.transform = `translate(${(fx - fw / 2).toFixed(1)}px, ${(fy - fh / 2).toFixed(1)}px)`;
    f.style.overflow = overflow;
    f.style.opacity = lineupT > 0.98 ? "0" : "1";

    // Desktop layer: sized by its own width, turned around the frame centre.
    const dh = dW / 1.6;
    d.style.width = `${dW}px`;
    d.style.height = `${dh}px`;
    d.style.transform = `translate(${(fw / 2 - dW / 2).toFixed(1)}px, ${(fh / 2 - dh / 2).toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`;
    d.style.visibility = showOld === "d" && scanT < 1 ? "visible" : "hidden";

    // Tablet / phone layers: drawn at their final size, centred, so the narrowing frame crops them like a viewport.
    const place = (el: HTMLDivElement, b: { w: number; h: number }) => {
      el.style.width = `${b.w}px`;
      el.style.height = `${b.h}px`;
      el.style.transform = `translate(${(fw / 2 - b.w / 2).toFixed(1)}px, ${(fh / 2 - b.h / 2).toFixed(1)}px)`;
    };
    place(t, T); // always the real tablet proportions; the narrowing frame crops it
    place(ph, p > 2 ? { w: fw, h: fh } : P);
    const reveal = `inset(0 0 ${((1 - scanT) * 100).toFixed(2)}% 0)`;
    if (showNew === "t") {
      t.style.visibility = "visible";
      t.style.clipPath = reveal;
      ph.style.visibility = "hidden";
    } else if (showNew === "p") {
      t.style.visibility = showOld === "t" && scanT < 1 ? "visible" : "hidden";
      t.style.clipPath = "none";
      ph.style.visibility = "visible";
      ph.style.clipPath = reveal;
    } else {
      t.style.visibility = "hidden";
      ph.style.visibility = "hidden";
    }
    sc.style.transform = `translateY(${(scanT * fh).toFixed(1)}px)`;
    sc.style.opacity = scanT > 0.005 && scanT < 0.995 ? "1" : "0";

    if (px.current) px.current.textContent = String(width);
    if (cal.current) {
      cal.current.style.width = `${(rot !== 0 && overflow === "visible" ? Math.abs(fw * Math.cos((rot * Math.PI) / 180)) + Math.abs(fh * Math.sin((rot * Math.PI) / 180)) : fw).toFixed(1)}px`;
      cal.current.style.opacity = lineupT > 0 ? String(1 - lineupT) : "1";
    }

    const slots = lineupSlots(W, H);
    lineup.current.forEach((el, i) => {
      if (!el) return;
      const s = slots[i];
      el.style.width = `${s.w}px`;
      el.style.height = `${s.h}px`;
      const rise = i === 2 ? 0 : (1 - lineupT) * 40;
      el.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y + rise).toFixed(1)}px)`;
      el.style.opacity = i === 2 ? (lineupT > 0.98 ? "1" : "0") : String(lineupT);
      el.style.visibility = lineupT > 0 ? "visible" : "hidden";
    });

    const near = Math.round(p);
    const isHeld = Math.abs(p - near) <= HOLD + 0.001;
    setState((s) => (s === near ? s : near));
    setHeld((h) => (h === isHeld ? h : isHeld));
  }

  useTrackProgress(track, (prog) => layout(prog * 3));
  useEffect(() => layout(last.current));

  const go = (i: number) => scrollTrackTo(track.current, i / 3, reduced);
  const bp: Breakpoint = state === 0 ? "desktop" : state === 1 ? "tablet" : "phone";

  return (
    <main className="wsb" data-dir="b">
      <header className="wsb-head">
        <div>
          <p className="t-meta ws-red">{PROJECT.discipline} · {PROJECT.year}</p>
          <h1 className="t-display wsb-h1">
            Rebel Mind <span className="t-italic ws-red">Zone</span>
          </h1>
        </div>
        <div className="wsb-headr">
          <p className="t-body">{PROJECT.intro}</p>
          <div className="wsb-headrow">
            <Visit />
            <p className="t-meta ws-standin">{PROJECT.standIn}</p>
          </div>
        </div>
      </header>

      <div ref={track} className="wsb-track" style={{ height: `calc(100svh + ${3 * STEP_SVH}svh)` }}>
        <div className="wsb-stage">
          <div className="wsb-bar">
            <div className="wsb-pick" role="group" aria-label="Section to run through the viewports">
              {PICK.map((s) => (
                <button key={s.id} type="button" className="ws-chip" aria-pressed={sec === s.id} onClick={() => setSec(s.id)}>
                  {sectionName(s.id)}
                </button>
              ))}
            </div>
            <div className="wsb-states" role="group" aria-label="Viewport">
              {STATES.map((s, i) => (
                <button key={s.id} type="button" aria-current={state === i ? "step" : undefined} onClick={() => go(i)}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div ref={bench} className="wsb-bench">
            <div className="wsb-ruler" aria-hidden="true">
              <div ref={cal} className="wsb-cal">
                <span className="wsb-num">
                  <span ref={px}>1440</span> px
                </span>
              </div>
            </div>
            <div ref={frame} className="wsb-frame" key={sec}>
              <div ref={layerD} className="wsb-layer">
                <Shot bp="desktop" id={sec} eager sizes="(max-width: 767px) 94vw, 80vw" />
              </div>
              <div ref={layerT} className="wsb-layer">
                <Shot bp="tablet" id={sec} sizes="(max-width: 767px) 94vw, 40vw" />
              </div>
              <div ref={layerP} className="wsb-layer">
                <Shot bp="phone" id={sec} sizes="(max-width: 767px) 80vw, 24vw" />
              </div>
              <i ref={scan} className="wsb-scan" aria-hidden="true" />
            </div>
            {(["desktop", "tablet", "phone"] as Breakpoint[]).map((b, i) => (
              <figure key={b + sec} ref={(el) => void (lineup.current[i] = el)} className="wsb-slot">
                <Shot bp={b} id={sec} sizes="(max-width: 767px) 50vw, 40vw" />
                <figcaption className="t-meta">{VIEWPORT[b].label}</figcaption>
              </figure>
            ))}
          </div>

          <div className={`wsb-cap ${held ? "on" : ""}`} aria-live="polite">
            {state < 3 ? (
              <>
                <p className="t-meta">
                  <span className="ws-red">{VIEWPORT[bp].label}</span> · {VIEWPORT[bp].w} × {VIEWPORT[bp].h}
                </p>
                <p className="wsb-note">{notes[bp]}</p>
                <button type="button" className="ws-btn" onClick={() => inspect.show(bp, sec)}>
                  Inspect at actual size
                </button>
              </>
            ) : (
              <>
                <p className="t-meta">
                  <span className="ws-red">Side by side</span> · true relative widths
                </p>
                <p className="wsb-note">The same {sectionName(sec).toLowerCase()} at 1440, 834 and 390 pixels wide.</p>
                <div className="wsb-insp">
                  {(["desktop", "tablet", "phone"] as Breakpoint[]).map((b) => (
                    <button key={b} type="button" className="ws-btn" onClick={() => inspect.show(b, sec)}>
                      Inspect {VIEWPORT[b].label.split(" ")[0].toLowerCase()}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      {inspect.node}
      <div className="wsb-notes">
        <LabNotes
          title="B · The Viewport Machine"
          signature="A measuring machine, not a device shell. The desktop composition turns a quarter, landscape to portrait, and a red scan line redraws it as the real tablet layout. Calipers close to 390 and the scan redraws the phone layout. Then the three sit side by side at their true relative widths. The ruler reads the real capture width throughout."
          assets={["The same section captured at desktop 1440×900, tablet 834×1194 and phone 390×844 (@2x), from the same content state", "3–5 sections whose layout genuinely changes between widths"]}
          gaps={[...COMMON_GAPS, "Tablet captures are at 834 px; the tablet layout of the site is not yet design-approved separately from mobile."]}
        />
      </div>
    </main>
  );
}
