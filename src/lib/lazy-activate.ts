/**
 * When the homepage's lazy sections (components/home/lazy) must all start at once instead of on approach.
 *
 * They start 1.5 screens ahead of a NORMAL scroll. A jump — a section link, a URL with a #fragment, the browser restoring a scroll position on reload /
 * back-forward, the End key — lands somewhere whose position depends on every section above it having its real (hydrated) height, so before such a jump
 * is measured, all of them start. Once requested this stays on for the page's lifetime.
 */
export const LAZY_ALL_EVENT = "rmz:lazy-all";
let all = false;

/** True once all sections have been asked to start (or the page was entered in a way that needs them: a #fragment, a restored scroll position). */
export function lazyAllRequested(): boolean {
  if (all) return true;
  if (typeof window === "undefined") return false;
  if (window.location.hash.length > 1 || window.scrollY > 0) all = true;
  return all;
}

/** Start every lazy section now (idempotent). */
export function requestAllLazy(): void {
  if (all || typeof window === "undefined") {
    all = true;
    return;
  }
  all = true;
  window.dispatchEvent(new Event(LAZY_ALL_EVENT));
}
