"use client";

import { useEffect } from "react";
import { ANCHOR_ALIASES } from "@/lib/anchors";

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
 */
export const LAYOUT_EVENT = "rmz:layout";
let mounts = 0;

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
    const arrive = (el: HTMLElement) => {
      seat(el);
      clean();
    };

    const seat = (el: HTMLElement) => {
      release?.();
      const align = () => el.scrollIntoView();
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

    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const restored = first && !!nav && (nav.type === "reload" || nav.type === "back_forward");
    if (!restored) {
      const el = resolve(hashOf(window.location.hash));
      if (el) arrive(el);
    }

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
      arrive(el);
    };
    document.addEventListener("click", onClickCapture, true);
    document.addEventListener("click", onClick);
    window.addEventListener("hashchange", onHash);
    return () => {
      document.removeEventListener("click", onClickCapture, true);
      document.removeEventListener("click", onClick);
      window.removeEventListener("hashchange", onHash);
      release?.();
    };
  }, []);
  return null;
}
