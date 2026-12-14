"use client";

import { useEffect } from "react";
import { ANCHOR_ALIASES } from "@/lib/anchors";
import { requestAllLazy } from "@/lib/lazy-activate";

/**
 * The single owner of homepage hash arrival (mounted once by HomePage). Two jobs:
 *
 *  1. Old / alternative ids (see lib/anchors.ts) → the current section. A real element with the requested id always wins. Whatever the way in (typed URL, link from another
 *     page, same-page click, legacy alias), the fragment is removed from the address bar once the target is resolved and being positioned; same-page clicks never add one.
 *  2. Arriving WITH a hash (typed URL, a link from another page, a client-side navigation): the browser scrolls to the fragment once, while the document is still short — the
 *     pinned sections only get their real height after hydration — and it stops retrying as soon as `load` fires, so the target ends up wherever the early layout put it
 *     (or at the top). Here the target is re-seated each time the document's height changes, until the visitor takes over (wheel, touch, pointer or key). It is driven by
 *     layout changes, not by timers. Reload and back/forward on the first document keep the browser's own scroll restoration.
 *
 * The same applies to a link or hash change on the page itself: the browser's jump is made once, against whatever the layout is at that instant, and the closing cover
 * (sticky and translated) and late-arriving content move the target afterwards. Back/forward between hash entries therefore returns to that section's landing position.
 * Anything that moves an anchor without changing the document's size (the closing cover measuring its logos) announces it with the `rmz:layout` event.
 * Every arrival first starts all of the homepage's lazy sections (their real heights decide where the target lands), and the target is looked up again by id at
 * each re-seat: a section that starts replaces its server markup, so the element found at arrival may no longer be in the document.
 */
export const LAYOUT_EVENT = "rmz:layout";
let mounts = 0;
/** The homepage's last scroll position in this tab (see the reload / back-forward handling below). */
const SCROLL_KEY = "rmz-home-scroll";

export function AnchorNavigator() {
  useEffect(() => {
    const first = mounts++ === 0;
    let release: (() => void) | null = null;

    /** The element for an id or legacy alias; a real element with that id always wins. */
    const resolve = (raw: string): HTMLElement | null => {
      if (!raw) return null;
      return document.getElementById(raw) ?? (ANCHOR_ALIASES[raw] ? document.getElementById(ANCHOR_ALIASES[raw]) : null);
    };
    const hashOf = (hash: string) => {
      try { return decodeURIComponent(hash.slice(1)); } catch { return ""; }
    };
    /** The address bar stays clean: once a target is resolved and being positioned, its fragment is dropped (query and history state untouched). */
    const clean = () => {
      if (window.location.hash) window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
    };
    /** Programmatic focus on the section, so keyboard and screen-reader users continue from where the link took them (as a fragment jump would). */
    const focusTo = (el: HTMLElement) => {
      if (!el.hasAttribute("tabindex") && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.setAttribute("tabindex", "-1");
      el.focus({ preventScroll: true });
    };
    const arrive = (el: HTMLElement, keepFocus = false) => {
      seat(el, keepFocus);
      clean();
    };

    const seat = (el: HTMLElement, keepFocus: boolean) => {
      release?.();
      requestAllLazy();
      const id = el.id;
      const align = () => {
        const live = (id && document.getElementById(id)) || el;
        live.scrollIntoView();
        // a link moved focus to the target; if its section has since started (new markup), focus moves to the live element
        if (keepFocus && live !== el && (document.activeElement === document.body || !document.activeElement?.isConnected)) focusTo(live);
      };
      align();
      const ro = new ResizeObserver(align);
      ro.observe(document.documentElement);
      ro.observe(document.body); // the root element can keep a fixed box while its scrollable content grows
      window.addEventListener(LAYOUT_EVENT, align);
      const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
      const stop = () => {
        ro.disconnect();
        window.removeEventListener(LAYOUT_EVENT, align);
        events.forEach((e) => window.removeEventListener(e, stop));
        release = null;
      };
      events.forEach((e) => window.addEventListener(e, stop, { passive: true }));
      release = stop;
    };

    /** Reload / back-forward: the browser restores the old scroll position while the lazy sections still have their server (pre-hydration) heights, and its
     *  scroll anchoring then carries that wrong spot along as they grow. So the homepage keeps its own position (below) and puts it back, against the full
     *  layout: all sections start, anchoring is off, and the position is re-applied each time the document's size changes, until the visitor takes over. */
    const holdAt = (y: number) => {
      release?.();
      const root = document.documentElement;
      const prevAnchor = root.style.overflowAnchor;
      root.style.overflowAnchor = "none";
      const pin = () => window.scrollTo(0, y);
      pin();
      const ro = new ResizeObserver(pin);
      ro.observe(document.body);
      window.addEventListener(LAYOUT_EVENT, pin);
      const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
      const stop = () => {
        ro.disconnect();
        window.removeEventListener(LAYOUT_EVENT, pin);
        window.clearTimeout(timer);
        events.forEach((e) => window.removeEventListener(e, stop));
        root.style.overflowAnchor = prevAnchor;
        release = null;
      };
      const timer = window.setTimeout(stop, 4000);
      events.forEach((e) => window.addEventListener(e, stop, { passive: true }));
      release = stop;
    };

    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const restored = first && !!nav && (nav.type === "reload" || nav.type === "back_forward");
    if (!restored) {
      const el = resolve(hashOf(window.location.hash));
      if (el) arrive(el);
    } else {
      let y = 0;
      try { y = Number(sessionStorage.getItem(SCROLL_KEY)) || 0; } catch { /* storage unavailable: the browser's own restoration stands */ }
      if (y > 0) {
        requestAllLazy();
        holdAt(y);
      }
    }

    // remember the position for a reload / back-forward (measured in the live layout: every section above the visitor has started by the time they pass it).
    // Saved when the page is left or hidden (reload, back/forward, tab switch, app switch on phones), not while scrolling: reading the scroll position
    // from a timer during scrolling forced a layout each time.
    const save = () => {
      try { sessionStorage.setItem(SCROLL_KEY, String(Math.round(window.scrollY))); } catch { /* storage unavailable */ }
    };
    const onHidden = () => { if (document.visibilityState === "hidden") save(); };
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", onHidden);

    // a hash typed or changed on the page (including entries that still carry one): seat the target, then drop the fragment
    const onHash = () => {
      const el = resolve(hashOf(window.location.hash));
      if (el) arrive(el);
    };

    // Same-page section links: no fragment is ever added to the address bar. The real href stays in the markup (copy link, new tab, no-JS). The decision is made
    // in the capture phase (so a client-side <Link> never pushes the hash); the move itself runs in the bubble phase, after the link's own handlers (the mobile menu
    // closing, which lifts its scroll lock and inert page) have committed.
    const claimed = new WeakSet<Event>();
    const onClickCapture = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      let u: URL;
      try { u = new URL(a.href, window.location.href); } catch { return; }
      if (u.origin !== window.location.origin || u.pathname !== window.location.pathname || u.search !== window.location.search || !u.hash) return;
      const el = resolve(hashOf(u.hash));
      if (!el) return;
      e.preventDefault();
      claimed.add(e);
    };
    const onClick = (e: MouseEvent) => {
      if (!claimed.has(e)) return;
      const a = (e.target as Element).closest("a[href]") as HTMLAnchorElement;
      const el = resolve(hashOf(new URL(a.href, window.location.href).hash));
      if (!el) return;
      focusTo(el);
      arrive(el, true);
    };
    document.addEventListener("click", onClickCapture, true);
    document.addEventListener("click", onClick);
    window.addEventListener("hashchange", onHash);
    return () => {
      document.removeEventListener("click", onClickCapture, true);
      document.removeEventListener("click", onClick);
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", onHidden);
      release?.();
    };
  }, []);
  return null;
}
