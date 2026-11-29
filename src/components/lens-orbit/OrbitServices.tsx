"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent as RKeyboardEvent, PointerEvent as RPointerEvent } from "react";
import type { LensContent, ServiceTaxonomyItem } from "@/content/types";
import { useMedia } from "@/lib/use-media";
import { LensDial, REST } from "./LensDial";
import { cameraAt, holdCenter, timelineAt, WORLD_TL, type TimelineOpts } from "./orbit-timeline";
import { WorldScene } from "./world/WorldScene";
import { overviewPose, poseAt, poseFromKf } from "./world/world-camera";
import type { WorldConfig } from "./world/world-config";
import { attachStepScroll, easeSine, type StepScroll } from "@/lib/step-scroll";
import { useWheelSteps } from "@/lib/use-wheel-steps";
import "./orbit.css";

/**
 * OrbitServices — preview-only exploration (route /lab/orbital-services). The EXISTING lens (LensDial) stays centred and stationary while the
 * seven existing service names orbit it, each 360/7° apart, labels always upright. The service nearest 12 o'clock is the selection; the lens
 * image, aperture, label highlight and description change together, once per selection boundary.
 *
 *   A  "scroll"      : native scroll through a bounded sticky scene (≈ 1000–1400 px) rotates the orbit one step per 1/6 of the travel.
 *   B  "interactive" : normal flow; click a label, prev/next, or drag around the lens; shortest circular path; release settles to the nearest service.
 *   M  mobile        : curved selector above the lens, swipe + prev/next, description below; also used automatically below 900 px.
 *
 * `kf` is the orbit position in service steps (continuous). Item i sits at angle (i − kf) × 360/N, measured clockwise from 12 o'clock.
 */

export type OrbitVariant = "A" | "B" | "M";
type Item = { id: string; name: string; focal: string; ringMark: string; description: string; details: string[]; scene: LensContent["items"][number]["scene"]; href: string | null };

const R = 285; // orbit radius (design units)
const DW = 1300; // design box
const DH = 610;
const CY = 316; // lens / orbit centre y in the design box
const LD = 330; // lens diameter in design units
// Variant A geometry (design units): the labels are written ALONG circles just outside the lens rim; the selected one rises into a straight bold title above.
const AW = 740, AH = 752, ACX = 370, ACY = 404;
const ALD = 600; // lens diameter (variant B / mobile keep 330): 483 → 600 (+24 %); at 1440×900 the stage scale is 1, so it renders at 600 px
const RA = 328; // baseline radius of labels on the top half (letters extend outward); the lens rim is at 300 → 28 clear
const RB = 342; // baseline radius on the bottom half (letters extend inward, so their inner edge is also at 328)
const TITLE_Y = 30; // baseline of the lifted title (design y)
const FS = 19; // curved label size (weight 400)
const FS_ACT = 28.5; // lifted title: weight 700
const LH = 205; // half length of each label path
const WIDE = 1180; // stage width from which the heading (upper left) and the description (lower right) sit beside the lens
const MOBILE = "(min-width: 900px)";
const REDUCED = "(prefers-reduced-motion: reduce)";
const TAU = 120; // ms — scroll smoothing (variant A): exponential, frame-rate independent
const HYST = 0.38; // a new service is selected only when the orbit is this close (in steps) to it: no flicker at a boundary

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const mod = (a: number, n: number) => ((a % n) + n) % n;
const two = (n: number) => String(n).padStart(2, "0");

/** Share of the phone scroll travel used by the opening overview → first service entrance (prototype `world` only). */
const M_INTRO = 0.1;
/** …and the share at which the last service is reached, leaving the rest of the phone track as its hold before the section is released. */
const M_END = 0.92;

export function OrbitServices({ content, services, variant, id = "services-orbit", world }: { content: LensContent; services: ServiceTaxonomyItem[]; variant: OrbitVariant; id?: string; world?: WorldConfig }) {
  const uid = useId();
  const byId = new Map(content.items.map((c) => [c.serviceId, c]));
  const items: Item[] = services.flatMap((s) => {
    const c = byId.get(s.id);
    return c ? [{ id: s.id, name: s.name, focal: c.focal, ringMark: c.ringMark, description: c.description, details: [...c.details], scene: c.scene, href: c.href }] : [];
  });
  const N = items.length;
  const S = 360 / N;
  const rest = (i: number) => REST[i] ?? 0.8;
  const W = !!world;
  const TL: TimelineOpts | undefined = W ? WORLD_TL : undefined; // prototype: the lens interior is the shared-world image system and the timeline starts with an entrance (overview first)

  const wide = useMedia(MOBILE, true);
  const reduced = useMedia(REDUCED, false);
  const mobile = variant === "M" || !wide;
  const scrollLinked = variant === "A" && !mobile && !reduced; // reduced motion: no pinned scene, immediate selection
  const mobScroll = mobile && !reduced; // phone / tablet: the section pins and the scroll position drives the lens (no drag)
  const mTrackRef = useRef<HTMLDivElement>(null);
  const mPinRef = useRef<HTMLDivElement>(null);
  const [pinH, setPinH] = useState(0);
  const [mRoom, setMRoom] = useState(0); // phone / tablet, pinned: height actually left for the lens once the heading, count and description are laid out

  const rootRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 1440, h: 808 });
  const [kf, setKf] = useState(0); // orbit position (steps)
  const [lift, setLift] = useState<number[]>(() => timelineAt(0, items.length, TL).lift); // variant A: 0 = on the ring, 1 = lifted into the title
  const [widths, setWidths] = useState<number[]>(() => items.map((v) => v.name.length * FS * 0.52)); // label lengths at FS
  const [selK, setSelK] = useState(0); // selected step (unwrapped); service = mod(selK, N)
  const selKRef = useRef(0);
  const kfRef = useRef(0);
  const qCur = useRef(0); // smoothed timeline position (variant A)
  const sel = mod(selK, N);
  const [shown, setShown] = useState(0); // study visible in the glass
  const [op, setOp] = useState(rest(0)); // iris opening
  const [bladeMs, setBladeMs] = useState(380);
  const [seg, setSeg] = useState(() => cameraAt(0, items.length, WORLD_TL)); // world: camera segment on the label timeline (variant A)
  const [introP, setIntroP] = useState(0); // world: opening entrance progress where there is no label timeline (phone scroll / interactive)
  const [picked, setPicked] = useState(false); // world, interactive + reduced motion: a service has been chosen
  const introAnim = useRef(0);
  const live = useRef<HTMLParagraphElement>(null);

  // ── orbit position → selection (with hysteresis) ──
  const apply = useCallback(
    (v: number) => {
      kfRef.current = v;
      setKf(v);
      const near = Math.round(v);
      if (near !== selKRef.current && Math.abs(v - near) < HYST) {
        selKRef.current = near;
        setSelK(near);
      }
    },
    [],
  );

  // ── lens response: image + iris, once per selection ──
  useEffect(() => {
    if (W) return; // world: aperture and image come from the camera pose, not from timed steps
    const ids: number[] = [];
    if (reduced) {
      ids.push(window.setTimeout(() => { setShown(sel); setOp(rest(sel)); }, 0)); // immediate: no travel, no aperture animation
      return () => ids.forEach((t) => window.clearTimeout(t));
    }
    ids.push(window.setTimeout(() => { setBladeMs(170); setOp(Math.min(rest(shown), rest(sel)) * 0.8); }, 0)); // a subtle dip, then swap, then reopen
    ids.push(window.setTimeout(() => setShown(sel), 150));
    ids.push(window.setTimeout(() => { setBladeMs(380); setOp(rest(sel)); }, 190));
    return () => ids.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per selected service
  }, [sel, reduced]);

  useEffect(() => {
    if (live.current) live.current.textContent = `Selected: ${items[sel]?.name}, ${items[sel]?.focal}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel]);

  // ── variant A: measure each name at the label size so long names can be fitted to their arc ──
  useEffect(() => {
    if (!scrollLinked && !mobile) return;
    const measure = () => {
      const fam = rootRef.current ? getComputedStyle(rootRef.current).fontFamily : "sans-serif";
      const ctx = document.createElement("canvas").getContext("2d");
      if (!ctx) return;
      ctx.font = `400 ${FS}px ${fam}`;
      setWidths(items.map((v) => ctx.measureText(v.name).width));
    };
    measure();
    document.fonts?.ready.then(measure);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollLinked, mobile]);

  // ── stage size ──
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const fit = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, [mobile, scrollLinked]);

  // ── B / mobile: tween to a step, drag, settle ──
  const anim = useRef(0);
  const tweenTo = useCallback(
    (target: number) => {
      cancelAnimationFrame(anim.current);
      const from = kfRef.current;
      if (reduced || Math.abs(target - from) < 1e-3) { apply(target); return; }
      const t0 = performance.now();
      const dur = clamp(380 + 170 * Math.abs(target - from), 380, 1000);
      const f = (now: number) => {
        const t = clamp((now - t0) / dur, 0, 1);
        const e = 1 - Math.pow(1 - t, 3);
        apply(t < 1 ? from + (target - from) * e : target);
        if (t < 1) anim.current = requestAnimationFrame(f);
      };
      anim.current = requestAnimationFrame(f);
    },
    [apply, reduced],
  );
  useEffect(() => () => cancelAnimationFrame(anim.current), []);

  // ── A: scroll → orbit ──
  const extraPx = () => Math.max(1, (trackRef.current?.offsetHeight ?? 0) - (stageRef.current?.offsetHeight ?? 0));
  const hh = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 92;
  useEffect(() => {
    if (!scrollLinked) return;
    const track = trackRef.current;
    if (!track) return;
    let raf = 0, last = 0;
    const total = timelineAt(0, N, TL).total;
    const qOf = () => clamp((hh() - track.getBoundingClientRect().top) / extraPx(), 0, 1) * total;
    const show = (q: number) => { const t = timelineAt(q, N, TL); apply(t.kf); setLift(t.lift); if (W) setSeg(cameraAt(q, N, WORLD_TL)); };
    const tick = (now: number) => {
      raf = 0;
      const t = qOf();
      const dt = last ? now - last : 16;
      last = now;
      const cur = qCur.current;
      const d = t - cur;
      const far = Math.abs(d) / total; // fraction of the whole timeline we are behind
      if (far > 0.25 || dt > 100 || Math.abs(d) < 0.004) { qCur.current = t; show(t); last = 0; return; } // fast jump, stalled frame or settled: exact, no catch-up
      const tau = TAU / (1 + 40 * Math.max(0, far - 0.06)); // = TAU for ordinary scrolling (behind by < 6 % of the scene); tightens for a fling so it never drifts long
      qCur.current = cur + d * (1 - Math.exp(-dt / tau));
      show(qCur.current);
      raf = requestAnimationFrame(tick);
    };
    const kick = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };
    selKRef.current = 0;
    qCur.current = qOf();
    show(qCur.current);
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick);
    return () => { window.removeEventListener("scroll", kick); window.removeEventListener("resize", kick); cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollLinked, N]);

  // ── phone / tablet: pinned section, scroll → lens (continuous, like a finger drag) ──
  useEffect(() => {
    if (!mobScroll) return;
    const track = mTrackRef.current, pin = mPinRef.current;
    if (!track || !pin) return;
    let raf = 0;
    const measure = () => {
      setPinH(pin.clientHeight);
      // measured, not assumed: whatever the heading, the counter and the (tallest) description really take on this screen, the lens gets the rest
      const cs = getComputedStyle(pin);
      let used = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      for (const el of Array.from(pin.children) as HTMLElement[]) {
        if (el.classList.contains("orb-mstage")) continue;
        const es = getComputedStyle(el);
        used += Math.max(el.offsetHeight, el.scrollHeight) + parseFloat(es.marginTop) + parseFloat(es.marginBottom); // natural height, never a squeezed one
      }
      setMRoom(Math.max(0, pin.clientHeight - used - 12));
    };
    const paint = () => {
      raf = 0;
      const ex = Math.max(1, track.offsetHeight - pin.offsetHeight);
      const p = clamp((hh() - track.getBoundingClientRect().top) / ex, 0, 1);
      cancelAnimationFrame(anim.current);
      if (W) {
        setIntroP(clamp(p / M_INTRO, 0, 1));
        apply(clamp((p - M_INTRO) / (M_END - M_INTRO), 0, 1) * (N - 1));
      } else apply(p * (N - 1));
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(paint); };
    const onResize = () => { measure(); kick(); };
    measure();
    paint();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", onResize);
    const ro = new ResizeObserver(onResize);
    ro.observe(pin);
    for (const el of Array.from(pin.children)) if (!el.classList.contains("orb-mstage")) ro.observe(el); // heading / description reflow (web fonts, copy edits)
    return () => { window.removeEventListener("scroll", kick); window.removeEventListener("resize", onResize); ro.disconnect(); cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mobScroll, N]);

  // ── world prototype: first choice where nothing is scroll-linked (interactive variant, reduced motion) ──
  const pickedRef = useRef(false);
  const pick = () => {
    if (pickedRef.current) return;
    pickedRef.current = true;
    setPicked(true);
    if (reduced) { setIntroP(1); return; } // reduced motion: straight to the service image, no camera travel
    let t0 = -1;
    const f = (now: number) => {
      if (t0 < 0) t0 = now;
      const t = clamp((now - t0) / 700, 0, 1);
      setIntroP(t);
      if (t < 1) introAnim.current = requestAnimationFrame(f);
    };
    introAnim.current = requestAnimationFrame(f);
  };
  useEffect(() => () => cancelAnimationFrame(introAnim.current), []);

  // ── one gesture = one service (wheel or touch swipe), as in the About section: the scroll never stops half way between two services.
  // The scene stays scroll-linked (the page position still drives the lens); a gesture inside the pinned scene glides the page to the next service's
  // resting position, and a scroll that ends between two (scrollbar, keys, a fling) settles on the nearest. Before the first / after the last
  // service the scroll stays native, so the section is never a trap. Desktop (variant A) and phone / tablet use the same mechanism.
  // The glide is slow and soft (1.4 s, sine) so the lens interior moves at the unhurried pace it had when the scroll was free; a quicker glide
  // squeezes the whole zoom / ring turn between two services into a blink.
  const SVC_GLIDE = 1400;
  const svcStepRef = useRef<StepScroll | null>(null);
  useEffect(() => {
    if ((!scrollLinked && !mobScroll) || N < 2) return;
    const track = mobScroll ? mTrackRef.current : trackRef.current;
    const pin = mobScroll ? mPinRef.current : stageRef.current;
    if (!track || !pin) return;
    const total = timelineAt(0, N, TL).total;
    const ex = () => Math.max(1, track.offsetHeight - pin.offsetHeight);
    // the LAST service rests at the very end of the pinned range (its hold runs to the release anyway): the next scroll leaves the lens and the
    // Minds section starts at once — resting mid-hold left a dead, pinned stretch that took two or three more scrolls before anything moved
    const frac = (j: number) => (j >= N - 1 ? 1 : mobScroll ? (W ? M_INTRO + (j / (N - 1)) * (M_END - M_INTRO) : j / (N - 1)) : holdCenter(j, N, TL) / total);
    const target = (j: number) => window.scrollY + track.getBoundingClientRect().top - hh() + frac(j) * ex();
    const s = attachStepScroll({
      count: N,
      seated: () => { const r = track.getBoundingClientRect(); return r.top <= hh() + 2 && r.bottom - hh() >= pin.offsetHeight - 2; },
      // -1 = still in the opening (before the first service), N = past the last: the next gesture lands on service 0 / N-1
      index: () => {
        const y = window.scrollY;
        if (y < target(0) - 4) return -1;
        if (y > target(N - 1) + 4) return N;
        let best = 0, bd = Infinity;
        for (let j = 0; j < N; j++) { const d = Math.abs(target(j) - y); if (d < bd) { bd = d; best = j; } }
        return best;
      },
      target,
      duration: SVC_GLIDE,
      easing: easeSine,
    });
    svcStepRef.current = s;
    return () => { s.destroy(); svcStepRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- geometry is read live inside; re-attach only when the mode or the count changes
  }, [scrollLinked, mobScroll, N, W]);
  useWheelSteps({
    active: (scrollLinked || mobScroll) && N > 1,
    over: () => !!svcStepRef.current?.seated(),
    settle: true,
    canStep: (dir) => !!svcStepRef.current?.canStep(dir),
    step: (dir) => svcStepRef.current?.step(dir),
    busy: SVC_GLIDE,
    release: () => svcStepRef.current?.release(),
  });

  // ── selection commands ──
  const goService = (j: number) => {
    j = clamp(j, 0, N - 1);
    if (mobScroll && mTrackRef.current && mPinRef.current) {
      const ex = Math.max(1, mTrackRef.current.offsetHeight - mPinRef.current.offsetHeight);
      window.scrollTo({ top: window.scrollY + mTrackRef.current.getBoundingClientRect().top - hh() + (W ? M_INTRO + (j / (N - 1)) * (M_END - M_INTRO) : j / (N - 1)) * ex, behavior: "smooth" });
      return;
    }
    if (W && !scrollLinked && !mobScroll) pick();
    if (scrollLinked) {
      const track = trackRef.current;
      if (!track) return;
      const top = window.scrollY + track.getBoundingClientRect().top - hh() + (holdCenter(j, N, TL) / timelineAt(0, N, TL).total) * extraPx(); // lands in the middle of that service's selected hold
      window.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
      return;
    }
    // shortest circular path
    const k0 = Math.round(kfRef.current);
    let d = mod(j - mod(k0, N), N);
    if (d > N / 2) d -= N;
    tweenTo(k0 + d);
  };
  const step = (dir: number) => {
    if (scrollLinked || mobScroll) goService(clamp(sel + dir, 0, N - 1));
    else { if (W) pick(); tweenTo(Math.round(kfRef.current) + dir); }
  };

  // Admin preview only (the page is framed by the editor): the editor says which service is open and the lens travels to it like a click.
  const goRef = useRef(goService);
  useEffect(() => { goRef.current = goService; });
  useEffect(() => {
    let framed = false;
    try { framed = window.parent !== window && window.parent.location.origin === window.location.origin; } catch { framed = false; }
    if (!framed) return;
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const d = e.data as { type?: string; id?: unknown } | null;
      if (d?.type !== "rmz-open-service" || typeof d.id !== "string") return;
      const j = items.findIndex((it) => it.id === d.id);
      if (j >= 0) goRef.current(j);
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [N]);

  // ── drag (B and mobile): angular around the lens (desktop) / horizontal swipe (mobile) ──
  const drag = useRef<{ on: boolean; id: number; cx: number; cy: number; last: number; x0: number; k0: number; acc: number; moved: boolean } | null>(null);
  const moved = useRef(false);
  const pAng = (e: RPointerEvent) => (Math.atan2(e.clientY - (drag.current?.cy ?? 0), e.clientX - (drag.current?.cx ?? 0)) * 180) / Math.PI;
  const dragStart = (e: RPointerEvent<HTMLDivElement>) => {
    if (scrollLinked || mobScroll || e.button > 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const lens = e.currentTarget.querySelector("[data-orb-lens]")?.getBoundingClientRect();
    drag.current = { on: true, id: e.pointerId, cx: lens ? lens.left + lens.width / 2 : r.left + r.width / 2, cy: lens ? lens.top + lens.height / 2 : r.top + r.height / 2, last: 0, x0: e.clientX, k0: kfRef.current, acc: 0, moved: false };
    drag.current.last = pAng(e);
    moved.current = false;
  };
  const dragMove = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || !d.on || e.pointerId !== d.id) return;
    if (mobile) {
      const dx = e.clientX - d.x0;
      if (!d.moved && Math.abs(dx) > 6) { d.moved = true; moved.current = true; cancelAnimationFrame(anim.current); try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} }
      if (d.moved) apply(d.k0 - dx / 90);
      return;
    }
    const a = pAng(e);
    let da = a - d.last;
    while (da > 180) da -= 360;
    while (da < -180) da += 360;
    d.last = a;
    d.acc += da;
    if (!d.moved && Math.abs(d.acc) > 4) { d.moved = true; moved.current = true; cancelAnimationFrame(anim.current); try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} }
    if (d.moved) { if (W) pick(); apply(kfRef.current - da / S); }
  };
  const dragEnd = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (d.moved) { tweenTo(Math.round(kfRef.current)); window.setTimeout(() => (moved.current = false), 0); }
  };
  const click = (j: number) => { if (moved.current) return; goService(j); };

  const onKey = (e: RKeyboardEvent<HTMLElement>) => {
    let n: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") n = sel + 1;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = sel - 1;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = N - 1;
    if (n === null) return;
    e.preventDefault();
    const nn = scrollLinked || mobile ? clamp(n, 0, N - 1) : mod(n, N);
    goService(nn);
    const root = e.currentTarget;
    window.setTimeout(() => root.querySelectorAll<HTMLButtonElement>("button[data-orb-label]")[nn]?.focus({ preventScroll: true }), 0);
  };

  // ── geometry ──
  const descH = mobile ? 0 : box.h < 640 ? 150 : 176;
  const area = box.h - descH - 28;
  const s = clamp(Math.min(box.w / DW, area / DH), 0.38, 1.2);
  const lf = Math.max(28, 17 / s);
  const ox = (box.w - DW * s) / 2;
  const labels = items.map((v, i) => {
    const a = ((i - kf) * S * Math.PI) / 180;
    const sn = Math.sin(a), cs = Math.cos(a);
    const f = 0.5 - 0.5 * clamp(sn * 1.6, -1, 1); // text anchor: left-aligned on the right half, right-aligned on the left, centred on top / bottom
    return { v, i, x: DW / 2 + R * sn, y: CY - R * cs, f, on: i === sel };
  });
  const cap = (v: Item) => `${v.focal} · ${v.name}`;

  const desc = (
    <div className="orb-desc" style={{ minHeight: mobile ? undefined : descH }}>
      {items.map((v, i) => (
        <div key={v.id} className="orb-d" data-on={i === sel ? "1" : "0"} aria-hidden={i === sel ? undefined : true}>
          <p className="orb-cap">{cap(v)}</p>
          <p className="orb-body">{v.description}</p>
          <p className="orb-det">{v.details.join(" · ")}</p>
          <p className="orb-link">{v.href ? <a href={v.href}>Explore service →</a> : <span aria-hidden="true">&nbsp;</span>}</p>
        </div>
      ))}
    </div>
  );
  const arrow = (dir: number, label: string) => (
    <button type="button" className="lens-ctl orb-ctl" aria-label={label} onClick={() => step(dir)} disabled={(scrollLinked || mobile) && (dir < 0 ? sel <= 0 : sel >= N - 1)}>
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#F3E8CC" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
        <path d={dir < 0 ? "M 12 4 L 6 10 L 12 16" : "M 8 4 L 14 10 L 8 16"} />
      </svg>
    </button>
  );
  // world prototype: ONE pose for the lens interior and its aperture, derived from the same position as the labels
  let pose = world ? overviewPose(world) : null;
  let idle = false;
  if (world) {
    if (scrollLinked) { pose = poseAt(world, rest, seg.from, seg.to, seg.p); idle = pose.idle; }
    else if (mobScroll) { pose = introP < 1 ? poseAt(world, rest, -1, 0, introP) : poseFromKf(world, rest, kf); idle = introP <= 0; }
    else if (!picked) idle = true;
    else if (reduced) pose = poseAt(world, rest, sel, sel, 1);
    else pose = introP < 1 ? poseAt(world, rest, -1, 0, introP) : poseFromKf(world, rest, kf);
  }
  const urgent = [scrollLinked ? seg.from : sel, scrollLinked ? seg.to : sel + 1, sel - 1].filter((i) => i >= 0 && i < N);
  const dial = (
    <LensDial
      items={items}
      images={content.images}
      shown={shown}
      sel={sel}
      op={pose ? pose.op : op}
      reduced={reduced}
      bladeMs={world ? 0 : bladeMs}
      interior={world && pose ? <WorldScene cfg={world} pose={pose} urgent={urgent} /> : undefined}
    />
  );

  const head = (
    <div className="orb-head">
      <p className="orb-k">{content.kicker}</p>
      <h2 className="orb-h">
        {content.heading.lead} <i>{content.heading.emphasis}</i>
      </h2>
    </div>
  );

  const fitLen = 0.84 * ((360 / N) * Math.PI / 180) * RA; // longest name allowed on its arc
  const lerp = (a: number, c: number, t: number) => a + (c - a) * t;
  const ease3 = (t: number) => t * t * (3 - 2 * t);
  const rad = (d: number) => (d * Math.PI) / 180;
  const pathD = (px: number, py: number, alpha: number, kappa: number) => {
    const al = rad(alpha);
    const pt = (sv: number) => (Math.abs(kappa) < 1e-4 ? [px + sv * Math.cos(al), py + sv * Math.sin(al)] : [px + (Math.sin(al + kappa * sv) - Math.sin(al)) / kappa, py + (Math.cos(al) - Math.cos(al + kappa * sv)) / kappa]);
    const [x1, y1] = pt(-LH), [x2, y2] = pt(LH);
    return Math.abs(kappa) < 1e-4 ? `M${x1.toFixed(2)} ${y1.toFixed(2)} L${x2.toFixed(2)} ${y2.toFixed(2)}` : `M${x1.toFixed(2)} ${y1.toFixed(2)} A${(1 / Math.abs(kappa)).toFixed(2)} ${(1 / Math.abs(kappa)).toFixed(2)} 0 0 ${kappa > 0 ? 1 : 0} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };
  const makePoses = (fsK: number, useLift: boolean) => items.map((v, i) => {
    const th = ((((i - kf) * S) % 360) + 540) % 360 - 180; // (-180, 180], 0 = 12 o'clock
    const L = useLift ? clamp(lift[i] ?? 0, 0, 1) : 0; // phone / tablet: names stay on the ring (never lifted)
    const w0 = widths[i] ?? v.name.length * FS * 0.52;
    const fsI = FS * fsK * Math.min(1, fitLen / (w0 * fsK));
    const fs = lerp(fsI, FS_ACT, L);
    const wght = Math.round(400 + 300 * L); // genuine Figtree weights: 400 on the ring → 700 when lifted
    const wT = L > 0 ? 1 : ease3(clamp((Math.cos(rad(th)) + 0.14) / 0.28, 0, 1));
    const sn = Math.sin(rad(th)), cs = Math.cos(rad(th));
    // top-half pose (clockwise, letters outward) — flattens and rises with `lift`
    const tx = lerp(ACX + RA * sn, ACX, L), ty = lerp(ACY - RA * cs, TITLE_Y, L);
    const tAlpha = th * (1 - L), tKappa = (1 / RA) * (1 - L);
    // bottom-half pose (counter-clockwise, letters inward) so the word reads left to right
    const bx = ACX + RB * sn, by = ACY - RB * cs;
    const bAlpha = th + 180;
    const top = wT >= 0.5;
        const fill = `rgba(243,232,204,${lerp(0.78, 1, L).toFixed(3)})`; // cream: quieter on the ring, full strength when lifted
    return { v, i, fs, wght, wT, fill, tPath: pathD(tx, ty, tAlpha, tKappa), bPath: pathD(bx, by, bAlpha, -1 / RB), bx: top ? tx : bx, by: top ? ty : by, ba: top ? tAlpha : bAlpha, w: w0 * (fs / FS) * (1 + 0.1 * L) };
  });

  // ── mobile: curved selector above the lens ──
  if (mobile) {
    const room = mobScroll && pinH ? (mRoom || pinH - 330) : Infinity; // pinned: height left by the heading, count and description (measured)
    // names never lift on phones, so the band above the ring kept for the lifted title is empty: it is cropped (MCROP design units) to give the lens that height
    const MCROP = 44;
    const mS = clamp(Math.min((box.w || 390) / AW, room / (AH - MCROP)), 0.24, 1); // ring layout scale (same geometry as the desktop lens); 0.24 only on the smallest phones (320 × 568)
    const mFsK = clamp(12.5 / (FS * mS), 1, 1.8); // curved names at least ~12.5 px on small phones (long names still shrink to fit their arc)
    const mPoses = makePoses(mFsK, false);
    const inner = (
      <>
        {head}
        <div className="orb-mstage" ref={stageRef} style={{ height: (AH - MCROP) * mS }}>
          <div className="orb-box" style={{ width: AW, height: AH, left: (box.w - AW * mS) / 2, top: -MCROP * mS, transform: `scale(${mS})` } as CSSProperties}>
            <svg className="orb-arcs" width={AW} height={AH} viewBox={`0 0 ${AW} ${AH}`} aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none" }}>
              <defs>
                {mPoses.map((q) => (
                  <g key={q.v.id}>
                    <path id={`${uid}-t${q.i}`} d={q.tPath} />
                    <path id={`${uid}-b${q.i}`} d={q.bPath} />
                  </g>
                ))}
              </defs>
              {mPoses.map((q) => (
                <g key={q.v.id}>
                  <text className="orb-arc" fontSize={q.fs} fill={q.fill} opacity={q.wT} style={{ fontWeight: q.wght }}>
                    <textPath href={`#${uid}-t${q.i}`} startOffset="50%" textAnchor="middle">{q.v.name}</textPath>
                  </text>
                  {q.wT < 1 && (
                    <text className="orb-arc" fontSize={q.fs} fill={q.fill} opacity={1 - q.wT} style={{ fontWeight: q.wght }}>
                      <textPath href={`#${uid}-b${q.i}`} startOffset="50%" textAnchor="middle">{q.v.name}</textPath>
                    </text>
                  )}
                </g>
              ))}
              <path d={`M${ACX - 6} ${ACY - RA + 1} L${ACX + 6} ${ACY - RA + 1} L${ACX} ${ACY - RA + 10} Z`} fill="#F3E8CC" opacity={0.9} />
            </svg>
            <div role="group" aria-label="Services" onKeyDown={onKey} style={{ position: "absolute", inset: 0 }}>
              {mPoses.map((q) => (
                <button
                  key={q.v.id}
                  type="button"
                  data-orb-label=""
                  aria-pressed={q.i === sel}
                  className="orb-hit"
                  onClick={() => click(q.i)}
                  style={{ left: q.bx, top: q.by, width: q.w + 20, height: Math.max(30, q.fs * 1.7), transform: `translate(-50%,-72%) rotate(${q.ba}deg)` } as CSSProperties}
                >
                  {q.v.name}
                </button>
              ))}
            </div>
            <div data-orb-lens="" style={{ position: "absolute", left: ACX - 400, top: ACY - 400, width: 800, height: 800, transform: `scale(${ALD / 800})`, transformOrigin: "50% 50%", pointerEvents: "none" }}>{dial}</div>
          </div>
        </div>
        <div className="orb-mctl">{arrow(-1, "Previous service")}<span className="orb-count">{two(sel + 1)} / {two(N)}</span>{arrow(1, "Next service")}</div>
        {desc}
      </>
    );
    return (
      <section ref={rootRef} data-world-idle={idle ? "1" : undefined} id={id} aria-label="Services" className="orb-root orb-m" data-variant="M" data-pin={mobScroll ? "1" : undefined} data-mobile-design="pending-approval">
        <p ref={live} className="lens-sr" aria-live="polite" />
        {mobScroll ? (
          <div ref={mTrackRef} className="orb-mtrack">
            <div ref={mPinRef} className="orb-mpin">{inner}</div>
          </div>
        ) : inner}
      </section>
    );
  }

  // ── variant A body: names written along circles outside the lens rim; the selected one rises into a straight title ──
  const sideBy = box.w >= WIDE; // description left, heading right
  const short = !sideBy && box.h < 640;
  // tall tablets (iPad Pro portrait, 1024–1032 × 1366–1376): far more height than the lens needs — it grows (up to 1.15×, with larger type, see
  // data-tall in orbit.css) and sits centred between the heading and the description instead of hugging the top over an empty red band
  const tall = !sideBy && !short && box.h >= 1000;
  const aDescH = short ? 112 : tall ? 200 : 176;
  const headH = short ? 44 : tall ? 78 : 60;
  const sA = sideBy
    ? clamp(Math.min(1, (box.h - 24) / AH, (box.w - 676) / AW), 0.4, 1)
    : clamp(Math.min((tall ? box.w - 96 : box.w) / AW, (box.h - aDescH - headH - 14) / AH), 0.3, tall ? 1.15 : 1);
  const boxLeft = (box.w - AW * sA) / 2;
  const boxTop = sideBy ? (box.h - AH * sA) / 2 : headH + 4 + Math.max(0, (box.h - headH - 4 - aDescH - 14 - AH * sA) / 2);
  const sideW = Math.max(0, box.w / 2 - (RB + 18) * sA - 64 - 16); // free width between the gutter and the orbit's outermost label
  const fsK = sideBy ? 1 : clamp(11.5 / (FS * sA), 1, 1.25); // keep curved names legible on short screens
  const poses = makePoses(fsK, true);
  const bodyA = (
    <div ref={trackRef} className="orb-track" data-long={W ? "1" : undefined}>
      <div className="orb-stage" ref={stageRef} data-pinned="1" data-short={short ? "1" : "0"} data-tall={tall ? "1" : "0"} data-wide={sideBy ? "1" : "0"}>
        {!sideBy && head}
        <div className="orb-meta">
          <a className="orb-skip" href={`#${uid}-after`} onClick={(e) => { e.preventDefault(); const t = document.getElementById(`${uid}-after`); if (t) window.scrollTo({ top: window.scrollY + t.getBoundingClientRect().top - hh() - 8, behavior: reduced ? "auto" : "smooth" }); }}>Skip services ↓</a>
          <span className="orb-count" aria-hidden="true">{two(sel + 1)} / {two(N)}</span>
        </div>
        <div className="orb-box" style={{ width: AW, height: AH, left: boxLeft, top: boxTop, transform: `scale(${sA})` } as CSSProperties}>
          <svg className="orb-arcs" width={AW} height={AH} viewBox={`0 0 ${AW} ${AH}`} aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none" }}>
            <defs>
              {poses.map((q) => (
                <g key={q.v.id}>
                  <path id={`${uid}-t${q.i}`} d={q.tPath} />
                  <path id={`${uid}-b${q.i}`} d={q.bPath} />
                </g>
              ))}
            </defs>
            {poses.map((q) => (
              <g key={q.v.id}>
                <text className="orb-arc" fontSize={q.fs} fill={q.fill} opacity={q.wT} style={{ fontWeight: q.wght }}>
                  <textPath href={`#${uid}-t${q.i}`} startOffset="50%" textAnchor="middle">{q.v.name}</textPath>
                </text>
                {q.wT < 1 && (
                  <text className="orb-arc" fontSize={q.fs} fill={q.fill} opacity={1 - q.wT} style={{ fontWeight: q.wght }}>
                    <textPath href={`#${uid}-b${q.i}`} startOffset="50%" textAnchor="middle">{q.v.name}</textPath>
                  </text>
                )}
              </g>
            ))}
            <path d={`M${ACX - 6} ${ACY - RA + 1} L${ACX + 6} ${ACY - RA + 1} L${ACX} ${ACY - RA + 10} Z`} fill="#F3E8CC" opacity={0.9} />
          </svg>
          <div role="group" aria-label="Services" onKeyDown={onKey} style={{ position: "absolute", inset: 0 }}>
            {poses.map((q) => (
              <button
                key={q.v.id}
                type="button"
                data-orb-label=""
                aria-pressed={q.i === sel}
                className="orb-hit"
                onClick={() => click(q.i)}
                style={{ left: q.bx, top: q.by, width: q.w + 20, height: Math.max(30, q.fs * 1.7), transform: `translate(-50%,-72%) rotate(${q.ba}deg)` } as CSSProperties}
              >
                {q.v.name}
              </button>
            ))}
          </div>
          <div data-orb-lens="" style={{ position: "absolute", left: ACX - 400, top: ACY - 400, width: 800, height: 800, transform: `scale(${ALD / 800})`, transformOrigin: "50% 50%", pointerEvents: "none" }}>{dial}</div>
        </div>
        {sideBy ? (
          <>
            <div className="orb-side orb-headblk" style={{ width: Math.min(sideW, 400) }}>{head}</div>
            <div className="orb-side orb-descblk" style={{ width: Math.min(sideW, 380) }}>
              <div className="orb-dc orb-dl">{desc}</div>
              <div className="orb-ctls">{arrow(-1, "Previous service")}{arrow(1, "Next service")}</div>
            </div>
          </>
        ) : (
          <div className="orb-dwrap" style={{ height: aDescH }}>
            {arrow(-1, "Previous service")}
            <div className="orb-dc">{desc}</div>
            {arrow(1, "Next service")}
          </div>
        )}
      </div>
    </div>
  );

  const body = (
    <div className="orb-stage" ref={stageRef} data-pinned={scrollLinked ? "1" : "0"} onPointerDown={dragStart} onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={dragEnd}>
      {head}
      <div className="orb-meta">
        {scrollLinked && <a className="orb-skip" href={`#${uid}-after`} onClick={(e) => { e.preventDefault(); const t = document.getElementById(`${uid}-after`); if (t) window.scrollTo({ top: window.scrollY + t.getBoundingClientRect().top - hh() - 8, behavior: reduced ? "auto" : "smooth" }); }}>Skip services ↓</a>}
        <span className="orb-count" aria-hidden="true">{two(sel + 1)} / {two(N)}</span>
      </div>
      <div className="orb-box" style={{ width: DW, height: DH, left: ox, top: 8, transform: `scale(${s})`, "--lf": `${lf}px` } as CSSProperties}>
        <div role="group" aria-label="Services" onKeyDown={onKey} style={{ position: "absolute", inset: 0 }}>
          {labels.map(({ v, i, x, y, f, on }) => (
            <button
              key={v.id}
              type="button"
              data-orb-label=""
              aria-pressed={on}
              className="orb-lbl"
              onClick={() => click(i)}
              style={{ left: x, top: y, transform: `translate(${(-f * 100).toFixed(2)}%, -50%)`, fontSize: lf, color: on ? "#F3E8CC" : "rgba(243,232,204,.7)" } as CSSProperties}
            >
              {v.name}
            </button>
          ))}
        </div>
        <svg className="orb-mark" width="18" height="13" viewBox="0 0 16 12" aria-hidden="true" style={{ left: DW / 2 - 9, top: CY - R + lf * 0.62 }}><path d="M0 0H16L8 12Z" fill="#F3E8CC" /></svg>
        <div data-orb-lens="" style={{ position: "absolute", left: DW / 2 - 400, top: CY - 400, width: 800, height: 800, transform: `scale(${LD / 800})`, transformOrigin: "50% 50%", pointerEvents: "none" }}>{dial}</div>
      </div>
      <div className="orb-dwrap" style={{ height: descH }}>
        {arrow(-1, "Previous service")}
        <div className="orb-dc">{desc}</div>
        {arrow(1, "Next service")}
      </div>
    </div>
  );

  return (
    <section ref={rootRef} data-world-idle={idle ? "1" : undefined} id={id} aria-label="Services" className="orb-root" data-variant={variant}>
      <p ref={live} className="lens-sr" aria-live="polite" />
      {scrollLinked ? (
        <>
          {bodyA}
          <span id={`${uid}-after`} className="orb-after" />
        </>
      ) : (
        body
      )}
      {/* JavaScript off: every service in plain text (CSS in <noscript> swaps it in) */}
      <div className="orb-static">
        <h2 className="orb-h">{content.heading.lead} <i>{content.heading.emphasis}</i></h2>
        <ul>
          {items.map((v) => (
            <li key={v.id}>
              <h3>{v.name}</h3>
              <p>{v.focal} · {v.description}</p>
              <p>{v.details.join(" · ")}</p>
              {v.href && <a href={v.href}>Explore service →</a>}
            </li>
          ))}
        </ul>
      </div>
      <noscript>
        <style>{`.orb-stage,.orb-track{display:none!important}.orb-static{display:block!important}`}</style>
      </noscript>
    </section>
  );
}
