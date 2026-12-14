"use client";

import { motionHint } from "@/lib/motion-hint";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { FeaturedWorkContent, FeaturedWorkItem } from "@/content/types";
import { LiquidImageFx } from "./liquid-image";
import { responsiveImg } from "@/lib/media/responsive";
import { attachStepScroll, type StepScroll } from "@/lib/step-scroll";
import { useWheelSteps } from "@/lib/use-wheel-steps";
// styles: home-sections.css (bundled for the homepage; see that file)

/**
 * About — the "scrubber" layout from the Homepage Journey V2 prototype (selected-work stage), used to tell the studio's story.
 *
 * Desktop (≥ 1024 px, motion allowed): a sticky stage inside a track of (n × step) extra scroll. Page scroll position drives ONE continuous value
 * `sc` (0 … n−1): each step's image + text crossfade and slide 40 px as scroll crosses the boundary; the step list jumps to any step. Nothing
 * captures the wheel; the stage simply scrolls away after the last step. First and last step are fully shown at the start / end of the track.
 * One image and text block per step. CSS arranges the same content as a pinned stage, a phone stack or a plain list.
 * Desktop liquid hover starts only after scrolling settles.
 *
 * Content reuses the `featured` section data (name = step title, description = text, image). Legacy `category` / `copyStatus` values are kept in storage but not shown.
 */

const DESKTOP = "(min-width: 1024px)";
const REDUCED = "(prefers-reduced-motion: reduce)";
const HOVER = "(hover: hover) and (pointer: fine)";
const IDLE_MS = 160; // scroll at rest before the liquid effect arms

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const two = (n: number) => String(n).padStart(2, "0");

/** Repaint on entry. An edge touching the viewport has no visible pixels. */
function watchStage(section: HTMLElement, paint: () => void) {
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && entry.intersectionRatio > 0) {
      window.addEventListener("scroll", paint, { passive: true });
      paint();
    } else {
      window.removeEventListener("scroll", paint);
    }
  }, { threshold: 0.000001 });
  observer.observe(section);
  return () => {
    observer.disconnect();
    window.removeEventListener("scroll", paint);
  };
}

function StepImage({ item, pending }: { item: FeaturedWorkItem; pending: string }) {
  return item.image ? (
    // eslint-disable-next-line @next/next/no-img-element -- fixed-ratio stage image, sized by CSS
    <img src={item.image.src} alt={item.image.alt} {...responsiveImg(item.image.src, "(max-width: 1023px) 100vw, 50vw", item.image.width)} loading="lazy" decoding="async" style={{ objectPosition: item.imagePosition }} />
  ) : (
    <span className="ab-pend">{pending}</span>
  );
}

export function AboutScrubber({ content }: { content: FeaturedWorkContent }) {
  const { items } = content;
  const n = items.length;
  const uid = useId();
  const rootRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(0);
  const [layout, setLayout] = useState<"static" | "flip" | "mob" | null>(null);
  useLayoutEffect(() => {
    const desktop = window.matchMedia(DESKTOP), reduced = window.matchMedia(REDUCED);
    const sync = () => setLayout(reduced.matches ? "static" : desktop.matches ? "flip" : "mob");
    sync();
    desktop.addEventListener("change", sync);
    reduced.addEventListener("change", sync);
    return () => {
      desktop.removeEventListener("change", sync);
      reduced.removeEventListener("change", sync);
    };
  }, []);
  // Scrubbing writes inline styles. Reset them when switching layouts without remounting images.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.querySelectorAll<HTMLElement>("[data-ab-img], [data-ab-txt]").forEach((el) => {
      for (const prop of ["visibility", "opacity", "transform", "z-index", "pointer-events"]) el.style.removeProperty(prop);
      el.removeAttribute("aria-hidden");
    });
  }, [layout]);
  const stepsRef = useRef<StepScroll[]>([]); // one gesture = one project (touch swipe / wheel), whichever layout is live

  useEffect(() => {
    const root = rootRef.current, track = trackRef.current, stage = stageRef.current;
    if (layout !== "flip" || !root || !track || !stage || n < 1) return;
    const imgs = [...root.querySelectorAll<HTMLElement>("[data-ab-img]")];
    const txts = [...root.querySelectorAll<HTMLElement>("[data-ab-txt]")];
    const idx = [...root.querySelectorAll<HTMLElement>("[data-ab-idx]")];
    const bar = root.querySelector<HTMLElement>("[data-ab-bar]");
    const count = root.querySelector<HTMLElement>("[data-ab-count]");
    const desktop = window.matchMedia(DESKTOP), reduced = window.matchMedia(REDUCED), hover = window.matchMedia(HOVER);
    let fx: LiquidImageFx | null = null;
    let idle = 0, raf = 0, shown = -1;

    const live = () => desktop.matches && !reduced.matches;
    // the header height is a CSS variable that only changes with the screen size: read once, again after a resize (not a style read every frame)
    let hhv = 0;
    const hh = () => hhv || (hhv = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 92);
    const rehh = () => { hhv = 0; };
    const extra = () => Math.max(1, track.offsetHeight - stage.offsetHeight);
    const steps = attachStepScroll({
      count: n,
      seated: () => { if (!live()) return false; const r = track.getBoundingClientRect(); return r.top <= hh() + 2 && r.bottom - hh() >= stage.offsetHeight - 2; },
      index: () => Math.round(clamp(clamp((hh() - track.getBoundingClientRect().top) / extra()) * n - 0.5, 0, n - 1)),
      target: (i) => window.scrollY + track.getBoundingClientRect().top - hh() + ((i + 0.5) / n) * extra(),
      area: root,
    });
    stepsRef.current.push(steps);

    const paint = () => {
      raf = 0;
      if (!live()) { fx?.setEnabled(false); return; }
      const p = clamp((hh() - track.getBoundingClientRect().top) / extra());
      const sc = clamp(p * n - 0.5, 0, n - 1); // first step fully shown at the start of the track, last at its end
      for (let i = 0; i < n; i++) {
        const d = Math.abs(sc - i);
        const op = clamp(1 - (d - 0.25) / 0.5); // full within ±0.25 of its step, true crossfade (0.5 + 0.5) at the boundary
        const y = ((sc - i) * -40).toFixed(1);
        const top = clamp(1 - (d - 0.15) / 0.25); // text turns over faster than the image so two big titles never overlap
        const on = top > 0.5;
        const img = imgs[i], txt = txts[i];
        if (img && op >= 0.01) motionHint(img, y, "opacity, transform");
        if (img) { img.style.opacity = op.toFixed(3); img.style.transform = `translateY(${y}px)`; img.style.pointerEvents = op > 0.5 ? "auto" : "none"; img.style.visibility = op < 0.01 ? "hidden" : "visible"; }
        if (txt) { txt.style.opacity = top.toFixed(3); txt.style.transform = `translateY(${y}px)`; txt.style.pointerEvents = on ? "auto" : "none"; txt.style.visibility = top < 0.01 ? "hidden" : "visible"; if (on) txt.removeAttribute("aria-hidden"); else txt.setAttribute("aria-hidden", "true"); }
        if (idx[i]) idx[i].style.opacity = Math.round(sc) === i ? "1" : "0.5";
      }
      const r = Math.round(sc);
      if (bar) bar.style.width = `${(((sc + 1) / n) * 100).toFixed(2)}%`;
      if (count) count.textContent = `${two(r + 1)} / ${two(n)}`;
      if (r !== shown) { shown = r; setCur(r); }
      // liquid effect: only once the scroll has come to rest
      fx?.setEnabled(false);
      window.clearTimeout(idle);
      idle = window.setTimeout(() => {
        if (!live() || !hover.matches) return;
        fx ??= new LiquidImageFx();
        fx.setEnabled(true);
      }, IDLE_MS);
    };
    // always re-request: an rAF callback that never ran (throttled / backgrounded page) must not block later scroll updates
    const kick = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); };
    const jump = (i: number) => steps.goTo(i);
    const onIdx = (e: Event) => { const b = (e.currentTarget as HTMLElement).dataset.abIdx; if (b != null) jump(Number(b)); };
    idx.forEach((b) => b.addEventListener("click", onIdx));
    paint();
    const stopWatching = watchStage(root, kick);
    window.addEventListener("resize", rehh);
    window.addEventListener("resize", kick);
    desktop.addEventListener("change", kick);
    reduced.addEventListener("change", kick);
    const ro = new ResizeObserver(kick);
    ro.observe(stage);
    return () => {
      stopWatching();
      window.removeEventListener("resize", rehh);
      window.removeEventListener("resize", kick);
      desktop.removeEventListener("change", kick);
      reduced.removeEventListener("change", kick);
      idx.forEach((b) => b.removeEventListener("click", onIdx));
      steps.destroy();
      stepsRef.current = stepsRef.current.filter((x) => x !== steps);
      ro.disconnect();
      cancelAnimationFrame(raf);
      window.clearTimeout(idle);
      fx?.destroy();
    };
  }, [n, layout]);

  // Mobile / tablet (< 1024 px, motion allowed): the same scroll-linked idea, but the image is a stack of cards: as the page scrolls the next one slides in over the
  // current one and covers it; the text under it cross-fades. Arrows jump one step. Reduced motion / no JS keep the plain list.
  useEffect(() => {
    const root = rootRef.current, track = trackRef.current, stage = stageRef.current;
    if (layout !== "mob" || !root || !track || !stage || n < 1) return;
    const rail = root.querySelector<HTMLElement>("[data-ab-mrail]");
    const cards = [...root.querySelectorAll<HTMLElement>("[data-ab-img]")];
    const txts = [...root.querySelectorAll<HTMLElement>("[data-ab-txt]")];
    const bar = root.querySelector<HTMLElement>("[data-ab-bar]");
    const count = root.querySelector<HTMLElement>("[data-ab-count]");
    const prevBtn = root.querySelector<HTMLElement>("[data-ab-mprev]");
    const nextBtn = root.querySelector<HTMLElement>("[data-ab-mnext]");
    const desktop = window.matchMedia(DESKTOP), reduced = window.matchMedia(REDUCED);
    let raf = 0;

    const live = () => !desktop.matches && !reduced.matches;
    // where the stage really pins (about.css --ab-hh); it changes only with the screen size, so it is read once and again after a refit (not every frame)
    let hhv = 0;
    const hh = () => hhv || (hhv = parseFloat(getComputedStyle(stage).top) || parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 84);
    const extra = () => Math.max(1, track.offsetHeight - stage.offsetHeight);
    const scOf = () => clamp(clamp((hh() - track.getBoundingClientRect().top) / extra()) * n - 0.5, 0, n - 1); // first card fully shown at the start, last at the end

    const paint = () => {
      raf = 0;
      if (!live() || !rail) return;
      const sc = scOf();
      // Same motion as desktop: true crossfade (full within ±0.25 of its step) with a gentle vertical drift.
      cards.forEach((c, i) => {
        const d = Math.abs(sc - i);
        const op = clamp(1 - (d - 0.25) / 0.5);
        if (op >= 0.01) motionHint(c, sc, "opacity, transform");
        c.style.zIndex = String(10 + i);
        c.style.opacity = op.toFixed(3);
        c.style.transform = `translateY(${((sc - i) * -40).toFixed(1)}px)`;
        c.style.filter = "";
        c.style.visibility = op < 0.01 ? "hidden" : "visible";
      });
      txts.forEach((t, i) => {
        const top = clamp(1 - (Math.abs(sc - i) - 0.15) / 0.25);
        t.style.opacity = top.toFixed(3);
        t.style.transform = `translateY(${((sc - i) * -40).toFixed(1)}px)`;
        t.style.visibility = top < 0.01 ? "hidden" : "visible";
        t.style.pointerEvents = top > 0.5 ? "auto" : "none";
        if (top > 0.5) t.removeAttribute("aria-hidden"); else t.setAttribute("aria-hidden", "true");
      });
      if (bar) bar.style.width = `${(((sc + 1) / n) * 100).toFixed(2)}%`;
      if (count) count.textContent = `${two(Math.round(sc) + 1)} / ${two(n)}`;
    };
    const kick = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); };
    // Phones: the description shows IN FULL whenever the screen has room for it. It is cut ("…") only where the full text would squeeze the picture
    // below 4:5 (short phones), and then by just as many lines as that takes, never below 2. Measured with the longest description, so every step
    // fits; about.css reads --ab-lines.
    const PHONE = window.matchMedia("(max-width: 639.98px)");
    const MIN_R = 1.25;
    const bodies = [...stage.querySelectorAll<HTMLElement>(".ab-mtxt .ab-body")];
    const pics = stage.querySelector<HTMLElement>(".ab-mcards");
    let fitFrame = 0;
    let disposed = false;
    const measureText = () => {
      fitFrame = 0;
      if (disposed || !pics || !PHONE.matches || !live()) return;
      const lh = parseFloat(getComputedStyle(bodies[0]).lineHeight) || 23;
      const full = Math.max(1, ...bodies.map((b) => Math.round(b.scrollHeight / lh)));
      const deficit = MIN_R * pics.clientWidth - pics.offsetHeight; // picture height with the full text in place vs 4:5
      const lines = deficit <= 0 ? full : Math.max(2, full - Math.ceil(deficit / lh));
      stage.style.setProperty("--ab-lines", String(Math.min(lines, full)));
    };
    const fitText = () => {
      if (disposed || fitFrame) return;
      if (!PHONE.matches || !live() || !pics || !bodies.length) { stage.style.removeProperty("--ab-lines"); return; }
      // Let the full copy lay out before measuring all cards together on the next frame.
      stage.style.setProperty("--ab-lines", "99");
      fitFrame = requestAnimationFrame(measureText);
    };
    const refit = () => { hhv = 0; fitText(); kick(); };
    const jump = (i: number) => steps.goTo(i);
    const steps = attachStepScroll({
      count: n,
      seated: () => { if (!live()) return false; const r = track.getBoundingClientRect(); return r.top <= hh() + 2 && r.bottom - hh() >= stage.offsetHeight - 2; },
      index: () => Math.round(scOf()),
      target: (i) => window.scrollY + track.getBoundingClientRect().top - hh() + ((i + 0.5) / n) * extra(),
      area: root,
    });
    stepsRef.current.push(steps);
    const onPrev = () => jump(clamp(Math.round(scOf()) - 1, 0, n - 1));
    const onNext = () => jump(clamp(Math.round(scOf()) + 1, 0, n - 1));
    prevBtn?.addEventListener("click", onPrev);
    nextBtn?.addEventListener("click", onNext);
    paint();
    fitText();
    document.fonts?.ready.then(refit).catch(() => {});
    const stopWatching = watchStage(root, kick);
    window.addEventListener("resize", refit);
    desktop.addEventListener("change", refit);
    reduced.addEventListener("change", refit);
    PHONE.addEventListener("change", refit);
    const ro = new ResizeObserver(refit);
    ro.observe(stage);
    return () => {
      disposed = true;
      cancelAnimationFrame(fitFrame);
      prevBtn?.removeEventListener("click", onPrev);
      nextBtn?.removeEventListener("click", onNext);
      stopWatching();
      steps.destroy();
      stepsRef.current = stepsRef.current.filter((x) => x !== steps);
      window.removeEventListener("resize", refit);
      desktop.removeEventListener("change", refit);
      reduced.removeEventListener("change", refit);
      PHONE.removeEventListener("change", refit);
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [n, layout]);

  // Framed admin preview only: the editor tells us which step is open and the page scrolls to it.
  useEffect(() => {
    let framed = false;
    try {
      framed = window.parent !== window && window.parent.location.origin === window.location.origin;
    } catch {
      framed = false;
    }
    if (!framed) return;
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const d = e.data as { type?: string; id?: unknown } | null;
      if (d?.type !== "rmz-open-service" || typeof d.id !== "string") return;
      const i = items.findIndex((it) => it.id === d.id);
      const track = trackRef.current;
      const stage = stageRef.current;
      if (i < 0 || !track || !stage) return;
      const hh = parseFloat(getComputedStyle(stage).top) || parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 92;
      const extra = Math.max(1, track.offsetHeight - stage.offsetHeight);
      window.scrollTo({ top: window.scrollY + track.getBoundingClientRect().top - hh + ((i + 0.5) / n) * extra });
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [items, n]);

  // Wheel: one deliberate gesture = exactly one step, on whichever layout is live (desktop stage or phone / tablet stage). Without this the wheel scrolls the
  // page natively part of the way, leaving two half-blended steps on screen until the scroll-end settle pulls it to the nearest one ~160 ms later.
  // (This call was lost in the 723fb5e merge; touch swipes go through attachStepScroll.)
  useWheelSteps({
    active: n > 1 && (layout === "flip" || layout === "mob"),
    area: () => rootRef.current,
    over: () => stepsRef.current.some((x) => x.seated()),
    settle: true,
    canStep: (dir) => !!stepsRef.current.find((x) => x.seated())?.canStep(dir),
    step: (dir) => stepsRef.current.find((x) => x.seated())?.step(dir),
  });

  const pending = "Image pending";

  return (
    <section ref={rootRef} id="about" aria-labelledby={`${uid}-h`} className="ab-root" style={{ "--ab-n": n } as CSSProperties}>
      <h2 id={`${uid}-h`} className="sr-only">
        {content.label}
      </h2>

      <div className="ab-flip ab-mob">
        <div ref={trackRef} className="ab-track ab-mtrack">
          <div ref={stageRef} className="ab-stage ab-mstage">
            <div className="ab-top ab-mtop">
              <div className="ab-mrow">
                <p className="ab-label">{content.label}</p>
                <p className="ab-label" data-ab-count aria-hidden="true">{two(cur + 1)} / {two(n)}</p>
              </div>
              <div className="ab-bar ab-mbar" aria-hidden="true"><i data-ab-bar /></div>
            </div>
            <div className="ab-grid">
              <ol className="ab-index">
                {items.map((item, i) => (
                  <li key={item.id}>
                    <button type="button" data-ab-idx={i} className="ab-idx" aria-label={`Go to ${item.name}`} aria-current={i === cur ? "true" : undefined}>
                      <span>{item.number}</span>
                      <b>{item.name}</b>
                    </button>
                  </li>
                ))}
              </ol>
              <div className="ab-imgcol ab-mcards">
                <div className="ab-mrail" data-ab-mrail>
                  {items.map((item, i) => (
                    <div key={item.id} data-ab-img className="ab-img ab-mcard" data-liquid=""
                      style={{ "--c": item.placeholderColor, "--step": i, "--pair": Math.floor(i / 2) } as CSSProperties}>
                      <StepImage item={item} pending={pending} />
                      <span className="ab-mnum">{item.number}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="ab-txtcol ab-mtxts">
                {items.map((item, i) => (
                  <div key={item.id} data-ab-txt className="ab-txt ab-mtxt"
                    style={{ "--step": i, "--pair": Math.floor(i / 2) } as CSSProperties}>
                    <h3 className="ab-title">{item.name}</h3>
                    <p className="ab-body">{item.description}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="ab-mctl">
              <button type="button" className="ab-marr" data-ab-mprev aria-label="Previous step">←</button>
              <button type="button" className="ab-marr" data-ab-mnext aria-label="Next step">→</button>
            </div>
          </div>
        </div>
      </div>

    </section>
  );
}
