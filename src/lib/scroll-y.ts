/**
 * window.scrollY, read at most once per frame.
 *
 * Reading the scroll position makes the browser finish any pending layout first. Several homepage effects read it in the same frame (the hero's
 * frame-on-scroll, the showreel camera), and when another effect has written styles in between, each read forces its own layout. Here the first
 * read in a frame stores the value and the others reuse it: the position cannot change within a frame except by a scroll, and every scroll event
 * clears the stored value before any other scroll listener runs. A code path that scrolls the page itself and then reads again calls
 * `scrollMoved()`.
 *
 * Only for readers that do not scroll the page; code that scrolls keeps reading window.scrollY directly.
 */
let y = 0;
let fresh = false;
let hooked = false;

function clear() {
  fresh = false;
}

function hook() {
  if (hooked) return;
  hooked = true;
  // capture phase on window: runs before every other window scroll listener
  window.addEventListener("scroll", clear, { capture: true, passive: true });
  window.addEventListener("resize", clear, { passive: true });
}

export function frameScrollY(): number {
  if (typeof window === "undefined") return 0;
  hook();
  if (!fresh) {
    y = window.scrollY;
    fresh = true;
    // shared by everything that runs in this frame's rendering step (scroll handlers, animation frames); the next task reads again
    window.setTimeout(clear, 0);
  }
  return y;
}

/** The page was scrolled programmatically: the next read takes a fresh value. */
export function scrollMoved() {
  fresh = false;
}
