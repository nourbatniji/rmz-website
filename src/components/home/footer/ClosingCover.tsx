"use client";

import { motionHint } from "@/lib/motion-hint";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

/**
 * The "cover" of the closing sequence (desktop ≥ 1024 px): the logos stay pinned at the bottom of the viewport while the cream contact panel rises over them
 * (the logos ease up, shrink slightly and dim as it arrives); the whole block is then the curtain over the folded footer — see FooterUnfold.
 * `--hl` / `--hf` = heights of the logos / form, `--p` = how far the form has risen over the logos (0 → 1).
 * The form rises at HALF the scroll speed (SLOW): the cover is lengthened by `--ce` (= the rise itself) and the form is pushed down by `--cx` (0 → `--ce`)
 * while it rises, so the logos stay in view twice as long instead of vanishing under a panel that moves with the page. At the end the form sits flush on
 * the cover's bottom edge, exactly where FooterUnfold expects it.
 * Phones / tablets get the same cover (footer-unfold.css, < 1024 px); with reduced motion nothing is pinned: logos and form simply stack.
 */
const SLOW = 1; // extra scroll per pixel of rise: 1 → the form moves at half the scroll speed
export function ClosingCover({ logos, form }: { logos: ReactNode; form: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const lg = useRef<HTMLDivElement>(null);
  const fm = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    const a = lg.current;
    const b = fm.current;
    if (!el || !a || !b) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let logosHeight = 0;
    let rise = 0; // px the form travels to cover the logos (≤ one screen)
    let extra = 0; // px of scroll added to that travel (the slowing)
    let lastW = -1;
    let top = 0;
    const calc = () => {
      raf = 0;
      if (mq.matches) {
        el.style.setProperty("--p", "0");
        el.style.setProperty("--cx", "0px");
        return;
      }
      const vh = window.innerHeight;
      // where the form's top WOULD be without the push-down (it starts right below the logos): its scroll since entering the screen
      const flowTop = top + logosHeight;
      const q = Math.min(1, Math.max(0, (vh - flowTop) / Math.max(1, rise + extra)));
      const e = q * q * (3 - 2 * q); // smoothstep
      motionHint(a, e, "transform, opacity");
      if (extra) motionHint(b, q);
      el.style.setProperty("--p", e.toFixed(3));
      el.style.setProperty("--cx", `${(extra * q).toFixed(1)}px`);
    };
    // Snapshot position during the event. The animation frame only writes.
    const req = () => {
      top = el.getBoundingClientRect().top;
      if (!raf) raf = requestAnimationFrame(calc);
    };
    const set = () => {
      // read every size first, then write: alternating reads and writes forced a fresh layout for each read
      top = el.getBoundingClientRect().top;
      const aH = a.offsetHeight;
      const bH = b.offsetHeight;
      logosHeight = aH;
      rise = Math.min(bH, window.innerHeight);
      extra = mq.matches ? 0 : Math.round(rise * SLOW);
      lastW = window.innerWidth;
      el.style.setProperty("--hl", `${aH}px`);
      el.style.setProperty("--ce", `${extra}px`);
      // lets FooterUnfold seat the #contact anchor outside the moving cover: where the form has fully risen
      el.closest<HTMLElement>(".fu-wrap")?.style.setProperty("--cc-hl", `${aH + extra}px`);
      el.style.setProperty("--hf", `${bH}px`);
      window.dispatchEvent(new Event("rmz:layout")); // the #contact anchor sits at --cc-hl: tell the anchor navigator it moved
      if (!raf) raf = requestAnimationFrame(calc);
    };
    // a phone's address bar showing / hiding changes the height on every scroll: only a real resize (width) re-measures the cover
    const onResize = () => (window.innerWidth !== lastW ? set() : req());
    set();
    const ro = new ResizeObserver(set);
    ro.observe(a);
    ro.observe(b);
    // Subscribe only while the closing block can move. Re-sample when it enters or leaves.
    const view = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) window.addEventListener("scroll", req, { passive: true });
      else window.removeEventListener("scroll", req);
      req();
    });
    view.observe(el);
    window.addEventListener("resize", onResize);
    mq.addEventListener("change", set);
    return () => {
      ro.disconnect();
      view.disconnect();
      window.removeEventListener("scroll", req);
      window.removeEventListener("resize", onResize);
      mq.removeEventListener("change", set);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={root} className="cc">
      <div className="cc-t1">
        <div ref={lg} className="cc-lg">{logos}</div>
      </div>
      <div ref={fm} className="cc-fm">{form}</div>
    </div>
  );
}
