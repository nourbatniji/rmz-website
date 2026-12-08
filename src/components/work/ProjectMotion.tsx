"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/**
 * Scroll motion for the project page (same language as the SIDRA case study): pictures open with a clip-path mask while
 * their image settles from a slight zoom, real images drift with a light parallax, text rises in, lists and facts stagger.
 * It is alive only while scrolling DOWN: each element plays once as it arrives. As soon as the visitor scrolls back up, everything
 * jumps to its final state and the page is static (no replay, no parallax). No effect (final layout, nothing hidden) with prefers-reduced-motion or without JS.
 * It only animates what is already in the markup; nothing here changes layout or colours.
 */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const REPLAY = "play none none none"; // plays once when the element arrives from below; never resets or replays
const TEXT = ".wk-nm, .wk-stmt, .wk-nl, .wk-nk, .wk-list > div, .wk-meta, .wk-sw, .wk-film, .wk-chip, .wk-cta, .wk-rule";

export function ProjectMotion() {
  // The page this instance belongs to. Next keeps pages already visited mounted but hidden, so `document.querySelector(".wk")` can return
  // another (hidden) project page, or the homepage's Selected work, and then this page never animates. The marker sits inside its own .wk.
  const marker = useRef<HTMLSpanElement>(null);
  useIsoLayoutEffect(() => {
    const root = marker.current?.closest<HTMLElement>(".wk");
    if (!root) return;
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();

    const build = () => {
      const all = <T extends Element = HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));
      const drift: gsap.core.Tween[] = [];
      const tweens: gsap.core.Animation[] = [];
      const track = <A extends gsap.core.Animation>(a: A) => (tweens.push(a), a);
      const st = (trigger: Element, start = "top 90%") => ({ trigger, start, end: "bottom 8%", toggleActions: REPLAY });
      // A block set to "Still" in the dashboard (data-motion="none") keeps its final state: no reveal, no parallax.
      const moving = (el: Element) => !el.closest('[data-motion="none"]');

      // Top of the page (the back link and the title block): plays on load.
      const top = root.querySelector<HTMLElement>(".wk-top");
      const title = root.querySelector<HTMLElement>('.wk-bk[data-type="title"]');
      const tops = [top, title].filter((t): t is HTMLElement => !!t && moving(t));
      const inTop = (el: Element) => [top, title].some((t) => t?.contains(el));
      if (top) {
        const parts = tops.flatMap((t) => Array.from(t.querySelectorAll(".wk-back, .wk-nm, .wk-nl")));
        if (parts.length) track(gsap.fromTo(parts, { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, ease: "power3.out", stagger: 0.08, scrollTrigger: st(top, "top 98%") }));
        const h1 = tops.map((t) => t.querySelector("h1")).find(Boolean);
        if (h1) track(gsap.fromTo(h1, { y: 70, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, ease: "power4.out", scrollTrigger: st(top, "top 98%") }));
      }

      // Text, facts, list rows and cards rise in.
      all(TEXT).filter((el) => !inTop(el) && !el.parentElement?.closest(TEXT) && moving(el)).forEach((el) => {
        track(gsap.fromTo(el, { y: 36, opacity: 0 }, { y: 0, opacity: 1, duration: 0.95, ease: "power3.out", scrollTrigger: st(el) }));
      });

      // Pictures: mask open + image settle, then a light parallax drift on the real ones. On phones a picture fills most of the
      // screen, so a mask opening downwards reads as a black gap under it while it runs: there it fades in quickly instead.
      const phone = window.matchMedia("(max-width: 1023px)").matches;
      all(".wk-ph").filter(moving).forEach((ph) => {
        if (phone) {
          track(gsap.fromTo(ph, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: "power2.out", scrollTrigger: st(ph, "top 95%") }));
          return;
        }
        const img = ph.querySelector("img");
        const t = st(ph, "top 88%");
        track(gsap.fromTo(ph, { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 1.25, ease: "power3.inOut", scrollTrigger: t }));
        if (img) {
          track(gsap.fromTo(img, { scale: 1.16 }, { scale: 1, duration: 1.6, ease: "power3.out", scrollTrigger: t }));
          if (!ph.classList.contains("fit")) drift.push(gsap.fromTo(img, { yPercent: -4 }, { yPercent: 4, ease: "none", scrollTrigger: { trigger: ph, start: "top bottom", end: "bottom top", scrub: true } }));
        }
      });

      // Every reveal now holds its start state, so the page can be shown.
      root.classList.remove("wk-wait");

      // Scrolling back up ends all motion: everything snaps to its final state and the page stays static.
      let maxY = window.scrollY;
      let frozen = false;
      const freeze = () => {
        frozen = true;
        window.removeEventListener("scroll", onScroll);
        tweens.forEach((a) => {
          a.scrollTrigger?.kill();
          a.progress(1).kill();
        });
        drift.forEach((d) => {
          d.scrollTrigger?.kill();
          d.kill();
          gsap.set(d.targets(), { yPercent: 0 });
        });
      };
      function onScroll() {
        const y = window.scrollY;
        if (y > maxY) maxY = y;
        else if (!frozen && maxY - y > 80) freeze();
      }
      window.addEventListener("scroll", onScroll, { passive: true });

      const onLoad = () => ScrollTrigger.refresh();
      window.addEventListener("load", onLoad);
      const t = window.setTimeout(onLoad, 600);
      return () => {
        window.removeEventListener("load", onLoad);
        window.removeEventListener("scroll", onScroll);
        window.clearTimeout(t);
      };
    };

    mm.add("(prefers-reduced-motion: no-preference)", (ctx) => {
      // Arriving from another project (the next-project card, the previous chip), this effect runs while the window is still scrolled to
      // where the visitor left that page; Next moves the new page to the top only after it, in the same commit. Built now, the motion
      // would take that old position as its start: the jump to the top reads as "scrolled back up" and freezes every reveal, and
      // ScrollTrigger plays at once everything above the old position — so the next project shows up already still. The page therefore
      // waits hidden (.wk-wait) and the motion is built on the next animation frame, once the scroll position is final (before that
      // frame is painted). ctx.add keeps what build() creates inside this matchMedia, so mm.revert() still cleans it all up.
      root.classList.add("wk-gsap", "wk-wait");
      const raf = requestAnimationFrame(() => ctx.add(build));
      return () => {
        cancelAnimationFrame(raf);
        root.classList.remove("wk-gsap", "wk-wait");
      };
    });

    return () => mm.revert();
  }, []);

  return <span ref={marker} hidden />;
}
