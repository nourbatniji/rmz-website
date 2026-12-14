"use client";

import { startTransition, useEffect, useRef, useState, type ReactNode } from "react";
import { preloadSection, type LazyName } from "./lazy-sections";
import { LAZY_ALL_EVENT, lazyAllRequested, requestAllLazy } from "@/lib/lazy-activate";

/** True once the first page render has hydrated; sections mounted later never had server markup. */
let pageHydrated = false;

/** One page-wide watcher: a scroll that moves more than 1.5 screens in a single step is a jump (End key, scroll restoration, scrollbar drag), not a scroll,
 *  and every section starts so the landing place is measured against the real layout. A jump to the very end (End key) stays at the end while the
 *  sections grow, until the visitor scrolls or presses a key again; elsewhere the browser's scroll anchoring keeps the view in place. */
let jumpWatch = false;
function watchJumps() {
  if (jumpWatch) return;
  jumpWatch = true;
  let last = window.scrollY;
  const atEnd = () => window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 2;
  const onScroll = () => {
    const y = window.scrollY;
    if (Math.abs(y - last) > window.innerHeight * 1.5) {
      window.removeEventListener("scroll", onScroll);
      if (atEnd()) holdEnd();
      requestAllLazy();
    }
    last = y;
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  // End (and ⌘↓ on a Mac) is animated in small steps, so it never looks like one jump: catch the key itself
  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (e.defaultPrevented || t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? "")) return;
    if (e.key === "End" || (e.metaKey && e.key === "ArrowDown")) {
      window.removeEventListener("keydown", onKey);
      requestAllLazy();
      window.setTimeout(holdEnd, 0); // after this keydown, so it does not end the hold at once
    }
  };
  window.addEventListener("keydown", onKey);
}
function holdEnd() {
  const pin = () => window.scrollTo(0, document.documentElement.scrollHeight);
  const ro = new ResizeObserver(pin);
  ro.observe(document.body);
  window.addEventListener("scrollend", pin);
  const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
  const stop = () => {
    ro.disconnect();
    window.removeEventListener("scrollend", pin);
    window.clearTimeout(t);
    events.forEach((e) => window.removeEventListener(e, stop));
  };
  const t = window.setTimeout(stop, 4000);
  events.forEach((e) => window.addEventListener(e, stop, { passive: true }));
}

/**
 * Hydrate on approach. The section's full server HTML is sent and shown as usual (content, links, anchors, SEO), but React does not hydrate it — and its
 * JavaScript chunk is not even loaded — until it is about to be reached (1.5 screens ahead), or the visitor interacts inside it. Below-the-fold sections then
 * cost nothing at load: no hydration work, no listeners, no animation loops.
 *
 * How: on the client the wrapper first renders an element whose content React leaves alone (dangerouslySetInnerHTML with hydration warnings suppressed),
 * so the server markup stays exactly as it is; when activated it renders the real (code-split) component in its place. The chunks are also fetched at
 * idle time right after hydration, so activation does not wait for the network.
 * `rmz:layout` is announced after activation, so the anchor navigator and the header's section marker re-measure.
 * A jump (section link, #fragment entry, restored scroll position, End key) starts ALL sections first — see lib/lazy-activate.ts.
 */
export function LazySection({ name, children, margin = "150% 0px" }: { name: LazyName; children: ReactNode; margin?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // Mounted after the page has hydrated (a client-side navigation to the homepage): there is no server markup to keep, so the section renders at once.
  const [active, setActive] = useState(() => pageHydrated);
  useEffect(() => {
    pageHydrated = true;
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || active) return;
    // In a transition: while the section's chunk is still loading, React keeps showing the server markup (a plain state update would suspend up to
    // the page's Suspense boundary and blank the whole page for a moment).
    // The section's code is loaded FIRST: switching over before it has arrived would replace the server markup with nothing for a moment.
    let gone = false;
    const go = () => {
      if (gone) return;
      gone = true;
      void preloadSection(name).then(() => startTransition(() => setActive(true)));
    };
    if (lazyAllRequested()) {
      go();
      return;
    }
    watchJumps();
    window.addEventListener(LAZY_ALL_EVENT, go, { once: true });
    const io = new IntersectionObserver(([e]) => e.isIntersecting && go(), { rootMargin: margin });
    io.observe(el);
    // The corridor starts exactly at the fold. Start on scroll intent so its canvases can paint on entry.
    const intent = (e: Event) => {
      if (e instanceof WheelEvent && e.deltaY <= 0) return;
      if (e instanceof KeyboardEvent && !["ArrowDown", "PageDown", " ", "End"].includes(e.key)) return;
      go();
    };
    const signals = name === "corridor" ? ["wheel", "touchmove", "keydown"] : [];
    signals.forEach((event) => window.addEventListener(event, intent, { passive: true }));
    const evs = ["pointerdown", "focusin", "keydown", "touchstart"] as const;
    evs.forEach((e) => el.addEventListener(e, go, { passive: true }));
    // The section's code (a few KB) is fetched in the background as soon as the page is idle after hydration, not after the page's `load` event:
    // `load` waits for every image, so on a slow connection the code would arrive later than the visitor.
    const idle = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(() => preloadSection(name), { timeout: 2000 }) : window.setTimeout(() => preloadSection(name), 1000);
    return () => {
      window.removeEventListener(LAZY_ALL_EVENT, go);
      io.disconnect();
      signals.forEach((event) => window.removeEventListener(event, intent));
      evs.forEach((e) => el.removeEventListener(e, go));
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
      window.clearTimeout(idle);
    };
  }, [active, margin, name]);

  useEffect(() => {
    if (!active) return;
    const id = requestAnimationFrame(() => window.dispatchEvent(new Event("rmz:layout")));
    return () => cancelAnimationFrame(id);
  }, [active]);

  if (typeof window === "undefined" || active) {
    return (
      <div ref={ref} data-lazy={name}>
        {children}
      </div>
    );
  }
  // first client render (hydration): keep the server HTML untouched and unhydrated
  return <div ref={ref} data-lazy={name} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: "" }} />;
}
