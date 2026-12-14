"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import {
  DEVICE_LABEL,
  motionGeometry,
  planSequence,
  resolveSettings,
  stageKey,
  VIEW_RATIO,
  type Device,
  type PlannedSection,
  type Step,
  type WebsitePresentation,
  type WebsiteSettings,
  type WebsiteShot,
} from "@/content/website-presentation";
import { responsiveImg } from "@/lib/media/responsive";
import "./website-viewport.css";

/**
 * "Website — Viewport Machine" (approved prototype B), data-driven.
 * Every visible section runs through the viewports that have a screenshot:
 *   desktop → the composition turns a quarter (landscape becomes portrait) and a red scan line redraws it as the real tablet layout;
 *   tablet (or desktop) → calipers close in and the scan redraws the real mobile layout;
 *   then the screenshots sit side by side at their true relative widths (on phones, as in B: the desktop on top, the others below).
 * Moving to the next section re-renders the frame with the same scan line.
 * Natural scrolling only: a tall track with a sticky stage, read with passive listeners. Each stage holds still for inspection.
 * With reduced motion (and in the dashboard's still preview) the same content is drawn as a complete static presentation.
 * A screenshot is never resized out of proportion: it fills its viewport frame (cover, with a crop position) or is shown whole (contain).
 * The sequence is planned from the saved data only. A screenshot that fails to load keeps its stage and its frame
 * (the geometry never changes mid-scroll); the frame shows a quiet "screenshot unavailable" plate instead.
 */

const useIso = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const pad2 = (n: number) => String(n).padStart(2, "0");

const RM = "(prefers-reduced-motion: reduce)";
const subRM = (cb: () => void) => {
  const m = window.matchMedia(RM);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const useReducedMotion = () => useSyncExternalStore(subRM, () => window.matchMedia(RM).matches, () => false);
const subResize = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};
/** Phones and small tablets (the site's own mobile breakpoint for this page). */
const useNarrow = () => useSyncExternalStore(subResize, () => window.innerWidth < 768, () => false);

const shotStyle = (s: WebsiteShot): CSSProperties => ({ objectFit: s.fit === "contain" ? "contain" : "cover", objectPosition: `${s.x ?? 50}% ${s.y ?? 0}%` });

/**
 * One screenshot inside a frame that is already sized by its viewport (the image never sizes anything).
 * If it fails to load (also when that happened before hydration), a fallback plate fills the same frame.
 */
function ShotImg({ shot, device, width, eager, sizes }: { shot: WebsiteShot; device: Device; width: number; eager?: boolean; sizes: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0 && img.currentSrc) setFailed(shot.src);
  }, [shot.src]);
  if (failed === shot.src) return <ShotMissing device={device} width={width} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- screenshot inside a fixed-shape viewport frame (object-fit keeps its proportions)
    <img ref={ref} src={shot.src} alt={shot.alt} width={shot.width} height={shot.height} sizes={sizes} {...responsiveImg(shot.src, sizes, shot.width)} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} style={shotStyle(shot)} onError={() => setFailed(shot.src)} />
  );
}

function ShotMissing({ device, width }: { device: Device; width: number }) {
  return (
    <span className="wsv-missing" role="img" aria-label={`${DEVICE_LABEL[device]} screenshot unavailable`}>
      <span className="t-meta">
        {DEVICE_LABEL[device]} · {width}
        <br />
        Screenshot unavailable
      </span>
    </span>
  );
}

export function WebsiteViewport({ website, projectName, editing = false, still = false, focus = null }: { website: WebsitePresentation; projectName: string; editing?: boolean; /** The block's Motion is "Still": the static presentation for everyone. */ still?: boolean; focus?: string | null }) {
  const reduced = useReducedMotion();
  const settings = useMemo(() => resolveSettings(website.settings), [website.settings]);
  const plan = useMemo(() => planSequence(website, settings), [website, settings]);
  if (!plan.steps.length) return null;
  const label = `${projectName} website — viewports`;
  // The machine is keyed by its sequence (it only changes when the data changes, e.g. while editing), so a new sequence starts from a clean state.
  const sig = plan.steps.map((s) => (s.kind === "device" ? `${s.sec}${s.device[0]}` : `${s.sec}c`)).join(".");
  return editing || still || reduced || plan.steps.length === 1 ? (
    <WebsiteStatic plan={plan.sections} settings={settings} label={label} focus={focus} editing={editing} />
  ) : (
    <WebsiteMachine key={sig} plan={plan.sections} steps={plan.steps} settings={settings} label={label} focus={focus} />
  );
}

// ── Inspect: the whole screenshot at its logical width (the configured viewport width), scrollable ──
function useInspect() {
  const [open, setOpen] = useState<{ shot: WebsiteShot; device: Device; title: string; width: number } | null>(null);
  const show = useCallback((shot: WebsiteShot, device: Device, title: string, width: number) => setOpen({ shot, device, title, width }), []);
  const node = open ? <InspectDialog {...open} onClose={() => setOpen(null)} /> : null;
  return { show, node };
}

function InspectDialog({ shot, device, title, width, onClose }: { shot: WebsiteShot; device: Device; title: string; width: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    d.addEventListener("close", onClose);
    return () => d.removeEventListener("close", onClose);
  }, [onClose]);
  return (
    <dialog ref={ref} className="wsv-inspect" aria-label={`${title}, ${DEVICE_LABEL[device]} screenshot at actual size`} onClick={(e) => e.target === e.currentTarget && ref.current?.close()}>
      <div className="wsv-inspect-bar">
        <p className="t-meta">
          {title} · {DEVICE_LABEL[device]} · {width} px · actual size
        </p>
        <button type="button" className="wsv-btn" onClick={() => ref.current?.close()} autoFocus>
          Close ✕
        </button>
      </div>
      <div className="wsv-inspect-body">
        <InspectImg shot={shot} device={device} width={width} />
      </div>
    </dialog>
  );
}

function InspectImg({ shot, device, width }: { shot: WebsiteShot; device: Device; width: number }) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return (
      <div className="wsv-shot" style={{ width: Math.min(width, 900), aspectRatio: `1 / ${VIEW_RATIO[device]}` }}>
        <ShotMissing device={device} width={width} />
      </div>
    );
  // eslint-disable-next-line @next/next/no-img-element -- the whole screenshot at its logical width
  return <img src={shot.src} alt={shot.alt} style={{ width }} loading="lazy" decoding="async" onError={() => setFailed(true)} />;
}

// ── Static presentation: reduced motion, a single stage, and the dashboard preview (every stage as an inspectable plate) ──
function WebsiteStatic({ plan, settings, label, focus, editing }: { plan: PlannedSection[]; settings: WebsiteSettings; label: string; focus: string | null; editing: boolean }) {
  const inspect = useInspect();
  return (
    <div className="wsv wsv-static" role="group" aria-label={label}>
      {plan.map(({ section, devices }, si) => (
        <section key={section.id} className="wsv-sec">
          <header className="wsv-sechead">
            <p className="t-meta">
              <span className="wsv-red">{pad2(si + 1)}</span> · {section.name}
            </p>
            {section.note && <p className="wsv-note">{section.note}</p>}
          </header>
          <div className="wsv-plates" data-n={devices.length}>
            {devices.map((d) => {
              const shot = section.shots[d] as WebsiteShot;
              const key = stageKey(section.id, d);
              return (
                <figure key={d} className={`wsv-plate is-${d} ${focus === key ? "is-focus" : ""}`} data-stage={key}>
                  <div className="wsv-shot" style={{ aspectRatio: `1 / ${VIEW_RATIO[d]}` }}>
                    <ShotImg shot={shot} device={d} width={settings.widths[d]} sizes={d === "desktop" ? "(max-width: 767px) 100vw, 70vw" : "(max-width: 767px) 80vw, 30vw"} />
                  </div>
                  <figcaption className="t-meta">
                    {editing && <span className="wsv-stagetag">Stage · </span>}
                    {DEVICE_LABEL[d]} · {settings.widths[d]}
                    {!editing && (
                      <button type="button" className="wsv-link" onClick={() => inspect.show(shot, d, section.name, settings.widths[d])}>
                        Inspect at actual size
                      </button>
                    )}
                  </figcaption>
                </figure>
              );
            })}
          </div>
          {settings.comparison && devices.length >= 2 && (
            <div className={`wsv-staticcmp ${focus === stageKey(section.id, "compare") ? "is-focus" : ""}`} data-stage={stageKey(section.id, "compare")}>
              <p className="t-meta">{editing ? "Stage · " : ""}Side by side · true relative widths</p>
              <CompareRow section={section} devices={devices} settings={settings} />
            </div>
          )}
        </section>
      ))}
      {inspect.node}
    </div>
  );
}

/** In-flow comparison row (static presentation): flex shares are the configured widths, so relative widths stay true; frames keep their viewport shape. */
function CompareRow({ section, devices, settings }: { section: PlannedSection["section"]; devices: Device[]; settings: WebsiteSettings }) {
  return (
    <div className="wsv-cmprow">
      {devices.map((d) => (
        <figure key={d} className="wsv-cmpfig" style={{ flexGrow: settings.widths[d], ["--wsv-swipe-w" as string]: `calc(var(--wsv-swipe-h) / ${VIEW_RATIO[d]})` }}>
          <div className="wsv-shot" style={{ aspectRatio: `1 / ${VIEW_RATIO[d]}` }}>
            <ShotImg shot={section.shots[d] as WebsiteShot} device={d} width={settings.widths[d]} sizes="(max-width: 767px) 70vw, 40vw" />
          </div>
          <figcaption className="t-meta">
            {DEVICE_LABEL[d]} · {settings.widths[d]}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

// ── The machine ─────────────────────────────────────────────────────────
type Box = { w: number; h: number };
type Rect = { x: number; y: number; w: number; h: number }; // x/y = centre, in bench coordinates

function WebsiteMachine({ plan, steps, settings, label, focus }: { plan: PlannedSection[]; steps: Step[]; settings: WebsiteSettings; label: string; focus: string | null }) {
  const narrow = useNarrow();
  const inspect = useInspect();
  const N = steps.length;
  const { stepSvh, holdShare: HOLD } = motionGeometry(settings.motion);
  const track = useRef<HTMLDivElement>(null);
  const bench = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const scan = useRef<HTMLElement>(null);
  const px = useRef<HTMLSpanElement>(null);
  const cal = useRef<HTMLDivElement>(null);
  const layers = useRef<(HTMLDivElement | null)[]>([]);
  const lineups = useRef<(HTMLDivElement | null)[]>([]);
  const figs = useRef<Record<string, HTMLElement | null>>({});
  const size = useRef({ W: 0, H: 0 });
  const shown = useRef(0); // the progress currently drawn (may trail the scroll when smoothing is on)
  const target = useRef(0);
  const raf = useRef(0);
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(true);
  const [reach, setReach] = useState(2);

  const box = useCallback(
    (d: Device): Box => {
      const { W, H } = size.current;
      const ratio = 1 / VIEW_RATIO[d];
      const mw = narrow ? 0.94 : 0.9;
      const mh = d === "desktop" ? 0.84 : 0.9;
      let w = W * mw;
      let h = w / ratio;
      if (h > H * mh) {
        h = H * mh;
        w = h * ratio;
      }
      return { w, h };
    },
    [narrow],
  );

  /**
   * Lineup figure sizes, as prototype B: true relative widths (the configured widths, each frame in its viewport shape).
   * Wide: one row, bottoms aligned, up to 78 % of the bench height. Phones: the desktop across the top, the other viewports below it.
   */
  const sizeLineups = useCallback(() => {
    const { W, H } = size.current;
    const w = settings.widths;
    const hOf = (d: Device) => w[d] * VIEW_RATIO[d];
    plan.forEach(({ section, devices }, si) => {
      if (!lineups.current[si]) return;
      const sizes = new Map<Device, Box>();
      const stack = narrow && devices.includes("desktop") && devices.length > 1;
      if (!stack) {
        const gap = narrow ? 12 : 28;
        const s = Math.min((W * 0.94 - gap * (devices.length - 1)) / devices.reduce((a, d) => a + w[d], 0), (H * 0.78) / Math.max(...devices.map(hOf)));
        for (const d of devices) sizes.set(d, { w: w[d] * s, h: hOf(d) * s });
      } else {
        const gap = 12;
        const rest = devices.filter((d) => d !== "desktop");
        const sTop = (W * 0.94) / w.desktop;
        const topH = hOf("desktop") * sTop;
        const sBot = Math.min((W * 0.94 - gap * (rest.length - 1)) / rest.reduce((a, d) => a + w[d], 0), (H * 0.94 - topH - gap) / Math.max(...rest.map(hOf)));
        sizes.set("desktop", { w: w.desktop * sTop, h: topH });
        for (const d of rest) sizes.set(d, { w: w[d] * sBot, h: hOf(d) * sBot });
      }
      for (const d of devices) {
        const f = figs.current[`${section.id}:${d}`];
        const b = sizes.get(d);
        if (!f || !b) continue;
        f.style.width = `${b.w}px`;
        f.style.height = `${b.h}px`;
      }
    });
  }, [plan, narrow, settings.widths]);

  const slotRect = (sectionId: string, d: Device): Rect | null => {
    const f = figs.current[`${sectionId}:${d}`];
    const b = bench.current;
    if (!f || !b) return null;
    const r = f.getBoundingClientRect();
    const br = b.getBoundingClientRect();
    return { x: r.left - br.left + r.width / 2, y: r.top - br.top + r.height / 2, w: r.width, h: r.height };
  };

  const deviceStepIndex = (sec: number, d: Device) => steps.findIndex((s) => s.kind === "device" && s.sec === sec && s.device === d);
  const lastDevice = (sec: number) => plan[sec].devices[plan[sec].devices.length - 1];

  function draw(p: number) {
    const { W, H } = size.current;
    const f = frame.current;
    const sc = scan.current;
    if (!W || !H || !f || !sc) return;
    const i = Math.min(N - 2, Math.max(0, Math.floor(p)));
    const local = clamp((p - i - HOLD) / (1 - 2 * HOLD));
    const k = ease(local);
    const from = steps[i];
    const to = steps[i + 1];
    const centre: Rect = { x: W / 2, y: H / 2, w: 0, h: 0 };

    // Defaults: everything hidden; each case below shows what it needs.
    layers.current.forEach((l) => l && (l.style.visibility = "hidden"));
    let lineupSec = -1;
    let lineupOpacity = 0;
    let lineupHideDevice: Device | null = null;
    let frameRect: Rect = centre;
    let frameVisible = true;
    let overflow = "hidden";
    let scanT = 0;
    let width = 0;
    let calOpacity = 1;

    const showLayer = (idx: number, b: Box, opts: { rot?: number; reveal?: number } = {}) => {
      const l = layers.current[idx];
      if (!l) return;
      l.style.visibility = "visible";
      l.style.width = `${b.w}px`;
      l.style.height = `${b.h}px`;
      l.style.transform = `translate(${(frameRect.w / 2 - b.w / 2).toFixed(1)}px, ${(frameRect.h / 2 - b.h / 2).toFixed(1)}px) rotate(${(opts.rot ?? 0).toFixed(2)}deg)`;
      l.style.clipPath = opts.reveal === undefined ? "none" : `inset(0 0 ${((1 - opts.reveal) * 100).toFixed(2)}% 0)`;
      l.style.zIndex = opts.reveal === undefined ? "1" : "2";
    };

    const sameSection = from.sec === to.sec;
    if (from.kind === "device" && to.kind === "device" && sameSection && from.device === "desktop" && to.device === "tablet") {
      // desktop → tablet: a quarter turn, then the scan reflows it into the tablet layout
      const D = box("desktop");
      const T = box("tablet");
      const turn = ease(clamp(local / 0.5));
      const reflow = ease(clamp((local - 0.5) / 0.5));
      if (local < 0.5) {
        const dW = lerp(D.w, T.h, turn);
        const rot = -90 * turn;
        frameRect = { ...centre, w: dW, h: dW * VIEW_RATIO.desktop };
        overflow = "visible";
        showLayer(i, { w: dW, h: dW * VIEW_RATIO.desktop }, { rot });
        const a = (rot * Math.PI) / 180;
        width = settings.widths.desktop;
        if (cal.current) cal.current.style.width = `${(Math.abs(frameRect.w * Math.cos(a)) + Math.abs(frameRect.h * Math.sin(a))).toFixed(1)}px`;
      } else {
        frameRect = { ...centre, w: lerp(T.h * VIEW_RATIO.desktop, T.w, reflow), h: T.h };
        showLayer(i, { w: T.h, h: T.h * VIEW_RATIO.desktop }, { rot: -90 });
        showLayer(i + 1, T, { reveal: reflow });
        scanT = reflow;
        width = Math.round(lerp(settings.widths.desktop, settings.widths.tablet, reflow));
      }
    } else if (from.kind === "device" && to.kind === "compare") {
      // last stage → side by side: the frame flies into its own slot while the others rise in
      const B = box(from.device);
      const slot = slotRect(plan[from.sec].section.id, from.device) ?? { ...centre, ...B };
      frameRect = { x: lerp(centre.x, slot.x, k), y: lerp(centre.y, slot.y, k), w: lerp(B.w, slot.w, k), h: lerp(B.h, slot.h, k) };
      showLayer(i, { w: frameRect.w, h: frameRect.h });
      lineupSec = from.sec;
      lineupOpacity = k;
      lineupHideDevice = k > 0.98 ? null : from.device;
      frameVisible = k <= 0.98;
      width = settings.widths[from.device];
      calOpacity = 1 - k;
    } else {
      // Calipers / re-render: the frame morphs to the next viewport (or the next section) and the scan redraws it.
      const fromDevice = from.kind === "device" ? from.device : lastDevice(from.sec);
      const toDevice = (to as Extract<Step, { kind: "device" }>).device;
      const fromIdx = from.kind === "device" ? i : deviceStepIndex(from.sec, fromDevice);
      const A = box(fromDevice);
      const Bx = box(toDevice);
      const squeeze = ease(clamp(local / 0.55));
      let start: Rect = { ...centre, ...A };
      if (from.kind === "compare") {
        start = slotRect(plan[from.sec].section.id, fromDevice) ?? start;
        lineupSec = from.sec;
        lineupOpacity = 1 - clamp(local / 0.4);
        lineupHideDevice = fromDevice;
      }
      frameRect = { x: lerp(start.x, centre.x, squeeze), y: lerp(start.y, centre.y, squeeze), w: lerp(start.w, Bx.w, squeeze), h: lerp(start.h, Bx.h, squeeze) };
      scanT = ease(clamp((local - 0.35) / 0.65));
      // The outgoing screenshot keeps its own viewport shape (never re-cropped into the next frame's shape); the frame clips it as it changes.
      showLayer(fromIdx, from.kind === "compare" ? { w: frameRect.h / VIEW_RATIO[fromDevice], h: frameRect.h } : A);
      showLayer(i + 1, Bx, { reveal: scanT });
      width = Math.round(lerp(settings.widths[fromDevice], settings.widths[toDevice], from.kind === "compare" ? scanT : squeeze));
      if (from.kind === "compare") calOpacity = clamp(local / 0.4);
    }

    // At rest on a stage (local 0 or 1) the drawing above already equals the plain stage; nothing else to do.
    f.style.width = `${frameRect.w}px`;
    f.style.height = `${frameRect.h}px`;
    f.style.transform = `translate(${(frameRect.x - frameRect.w / 2).toFixed(1)}px, ${(frameRect.y - frameRect.h / 2).toFixed(1)}px)`;
    f.style.overflow = overflow;
    f.style.visibility = frameVisible ? "visible" : "hidden";
    sc.style.transform = `translateY(${(scanT * frameRect.h).toFixed(1)}px)`;
    sc.style.opacity = scanT > 0.005 && scanT < 0.995 ? "1" : "0";
    if (overflow === "hidden" && cal.current) cal.current.style.width = `${frameRect.w.toFixed(1)}px`;
    if (cal.current) cal.current.style.opacity = String(clamp(calOpacity));
    if (px.current && width) px.current.textContent = String(width);

    lineups.current.forEach((l, si) => {
      if (!l) return;
      const on = si === lineupSec && lineupOpacity > 0;
      l.style.visibility = on ? "visible" : "hidden";
      l.style.opacity = on ? String(lineupOpacity) : "0";
      l.style.pointerEvents = on && lineupOpacity > 0.98 ? "auto" : "none";
      l.querySelectorAll<HTMLElement>("[data-device]").forEach((fig) => {
        fig.style.visibility = on && fig.dataset.device === lineupHideDevice ? "hidden" : "";
        fig.style.transform = on && fig.dataset.device !== lineupHideDevice ? `translateY(${((1 - lineupOpacity) * 40).toFixed(1)}px)` : "";
      });
      if (!on && l.scrollLeft) l.scrollLeft = 0;
    });

    const near = Math.round(p);
    const isHeld = Math.abs(p - near) <= HOLD + 0.001;
    setActive((a) => (a === near ? a : near));
    setHeld((h) => (h === isHeld ? h : isHeld));
    setReach((r) => (near + 2 > r ? near + 2 : r));
  }

  const tick = () => {
    raf.current = 0;
    const tau = settings.motion.smoothingMs / 3;
    const diff = target.current - shown.current;
    if (!tau || Math.abs(diff) < 0.0005) shown.current = target.current;
    else shown.current += diff * (1 - Math.exp(-16.7 / tau));
    draw(shown.current);
    if (shown.current !== target.current) raf.current = requestAnimationFrame(tick);
  };

  // Native scroll → progress. Passive listeners; never captures the wheel or locks the page.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      target.current = (span > 0 ? clamp(-r.top / span) : 0) * (N - 1);
      if (!raf.current) raf.current = requestAnimationFrame(tick);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tick/draw read refs; re-bind only when the sequence changes
  }, [N, settings.motion.smoothingMs, HOLD, narrow]);

  useIso(() => {
    const el = bench.current;
    if (!el) return;
    const fit = () => {
      size.current = { W: el.clientWidth, H: el.clientHeight };
      sizeLineups();
      draw(shown.current);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, [sizeLineups]);

  // Newly mounted images/lineups need sizing and a redraw.
  useIso(() => {
    sizeLineups();
    draw(shown.current);
  }, [reach]);

  const go = (idx: number, behavior: ScrollBehavior = "smooth") => {
    const el = track.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (el.offsetHeight - window.innerHeight) * (idx / (N - 1)), behavior });
  };

  // Dashboard animated preview: opening a stage in the editor jumps straight to it (no replay of the sequence before it).
  useEffect(() => {
    if (!focus) return;
    const idx = steps.findIndex((s) => stageKey(plan[s.sec].section.id, s.kind === "device" ? s.device : "compare") === focus);
    if (idx < 0) return;
    const t = window.setTimeout(() => {
      go(idx, "instant");
      target.current = shown.current = idx; // land settled, without catching up through the stages in between
      draw(idx);
    }, 30);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the editor opens another stage
  }, [focus]);

  const cur = steps[Math.min(N - 1, active)];
  const curSec = plan[cur.sec];
  const sectionStart = (sec: number) => steps.findIndex((s) => s.sec === sec);

  return (
    <div className="wsv wsv-machine" role="group" aria-label={label}>
      <div ref={track} className="wsv-track" style={{ height: `calc(100svh + ${(N - 1) * stepSvh}svh)` }}>
        <div className="wsv-stage">
          <div className="wsv-bar">
            {plan.length > 1 && (
              <div className="wsv-chips" role="group" aria-label="Website sections">
                {plan.map(({ section }, si) => (
                  <button key={section.id} type="button" className="wsv-chip" aria-pressed={si === cur.sec} onClick={() => go(sectionStart(si))}>
                    {section.name}
                  </button>
                ))}
              </div>
            )}
            <div className="wsv-states" role="group" aria-label="Viewport">
              {steps.map((s, idx) =>
                s.sec !== cur.sec ? null : (
                  <button key={idx} type="button" aria-current={idx === active ? "step" : undefined} onClick={() => go(idx)}>
                    {s.kind === "device" ? DEVICE_LABEL[s.device] : "Side by side"}
                  </button>
                ),
              )}
            </div>
          </div>

          <div ref={bench} className="wsv-bench">
            <div className="wsv-ruler" aria-hidden="true">
              <div ref={cal} className="wsv-cal">
                <span className="wsv-num">
                  <span ref={px}>{settings.widths[plan[0].devices[0]]}</span> px
                </span>
              </div>
            </div>
            <div ref={frame} className="wsv-frame">
              {steps.map((s, idx) =>
                s.kind !== "device" ? null : (
                  <div key={idx} ref={(el) => void (layers.current[idx] = el)} className="wsv-layer">
                    {idx <= reach && <ShotImg shot={plan[s.sec].section.shots[s.device] as WebsiteShot} device={s.device} width={settings.widths[s.device]} eager={idx === 0} sizes={s.device === "desktop" ? "(max-width: 767px) 94vw, 80vw" : "(max-width: 767px) 94vw, 40vw"} />}
                  </div>
                ),
              )}
              <i ref={scan} className="wsv-scan" aria-hidden="true" />
            </div>
            {plan.map(({ section, devices }, si) =>
              !settings.comparison || devices.length < 2 ? null : (
                <div key={section.id} ref={(el) => void (lineups.current[si] = el)} className="wsv-lineup" aria-hidden={!(cur.kind === "compare" && cur.sec === si)}>
                  <div className="wsv-lrow">
                  {devices.map((d) => (
                    <figure key={d} ref={(el) => void (figs.current[`${section.id}:${d}`] = el)} className="wsv-fig" data-device={d}>
                      <div className="wsv-shot">{sectionStart(si) <= reach && <ShotImg shot={section.shots[d] as WebsiteShot} device={d} width={settings.widths[d]} sizes="(max-width: 767px) 70vw, 40vw" />}</div>
                      <figcaption className="t-meta">
                        {DEVICE_LABEL[d]} · {settings.widths[d]}
                      </figcaption>
                    </figure>
                  ))}
                  </div>
                </div>
              ),
            )}
          </div>

          <div className={`wsv-cap ${held ? "on" : ""}`} aria-live="polite">
            <p className="t-meta wsv-capk">
              <span className="wsv-red">{pad2(cur.sec + 1)}</span> · {curSec.section.name} ·{" "}
              {cur.kind === "device" ? (
                <>
                  {DEVICE_LABEL[cur.device]} {settings.widths[cur.device]}
                </>
              ) : (
                "Side by side"
              )}
            </p>
            {curSec.section.note && <p className="wsv-note">{curSec.section.note}</p>}
            <div className="wsv-capbtns">
              {(cur.kind === "device" ? [cur.device] : curSec.devices).map((d) => (
                <button key={d} type="button" className="wsv-btn" onClick={() => inspect.show(curSec.section.shots[d] as WebsiteShot, d, curSec.section.name, settings.widths[d])}>
                  {cur.kind === "device" ? "Inspect at actual size" : `Inspect ${DEVICE_LABEL[d].toLowerCase()}`}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      {inspect.node}
    </div>
  );
}
