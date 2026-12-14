"use client";

import { useEffect, type RefObject } from "react";

/** What the hold needs from the animated sentence (provided by StatementRotator's stage while it runs). */
export type StatementSteps = {
  /** ms before the shown word may change (Infinity until the intro has started). */
  wait: () => number;
  /** Whether a step that way stays inside the sentence (false at the first word going up and at the last word going down). */
  canStep: (dir: 1 | -1) => boolean;
  /** Change the word one step that way (the same exit / entrance as the rotation). */
  step: (dir: 1 | -1) => void;
};

const STEPS = 1; // word changes while held: the scroll after that change moves on to the next section
const NEAR = 0.45; // the hold engages when the visitor's own downward scroll brings the section within this share of a screen of its place
const REARM = 0.6; // after letting go, no new hold until the page has been this far (share of a screen) from the place
const QUEUE = 350; // a scroll arriving this close (ms) to the moment the next word is allowed waits for it; earlier ones are ignored
const OWN_INPUT = 900; // ms after the visitor's wheel / touch / key during which a scroll counts as theirs

/**
 * The statement's hold: when the visitor's own scrolling brings the section into place on the way DOWN, it holds the screen. The next
 * scroll changes the word (one swipe = one word, never faster than the word can be read); the scroll after that moves on to the next
 * section. Scrolling up while held goes back a word, and from the word it arrived on back up the page. Only the visitor's own scrolling brings the hold
 * (never a menu link jumping past), and it lets go if anything else moves the page. Same gesture handling as the Collaborations hold on phones.
 */
export function useStatementHold(
  sectionRef: RefObject<HTMLElement | null>,
  stepsRef: RefObject<StatementSteps | null>,
  enabled: boolean,
  onHeld: (held: boolean) => void,
) {
  useEffect(() => {
    const sec = sectionRef.current;
    if (!sec || !enabled) return;
    const root = document.documentElement;
    const S = {
      lock: false, auto: false, armed: true, userAt: -Infinity, lastY: window.scrollY, lastW: window.innerWidth,
      glideRaf: 0, safety: 0, queued: 0, eatUntil: 0, steps: 0,
      lastWheel: 0, acc: 0, fired: false, coasting: false, peak: 0, trough: 0,
      tx: 0, ty: 0, tdone: false,
    };
    /** The page position where the section holds: filling the screen (centred when it is not exactly one screen tall). */
    const placeY = () => {
      const r = sec.getBoundingClientRect();
      return r.top + window.scrollY + (r.height - window.innerHeight) / 2;
    };
    const setLock = (on: boolean) => {
      if (S.lock === on) return;
      S.lock = on;
      root.classList.toggle("stm-held", on); // held: the page itself does not scroll; scrolls only change the word
      if (!on) {
        window.clearTimeout(S.queued);
        S.queued = 0;
      }
      onHeld(on);
    };
    const scrollTo = (y: number) => window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
    const glide = (to: number, after?: () => void) => {
      S.auto = true;
      const from = window.scrollY;
      const dist = to - from;
      const t0 = performance.now();
      const dur = Math.min(900, Math.max(260, 260 + Math.abs(dist) * 0.35));
      const done = () => {
        S.auto = false;
        S.lastY = window.scrollY;
        after?.();
      };
      cancelAnimationFrame(S.glideRaf);
      window.clearTimeout(S.safety);
      const move = (now: number) => {
        const p = Math.min(1, (now - t0) / dur);
        scrollTo(from + dist * (1 - Math.pow(1 - p, 3)));
        if (p < 1) S.glideRaf = requestAnimationFrame(move);
        else done();
      };
      S.glideRaf = requestAnimationFrame(move);
      // frames can be slowed (a background tab): finish the move anyway
      S.safety = window.setTimeout(() => {
        if (!S.auto) return;
        cancelAnimationFrame(S.glideRaf);
        scrollTo(to);
        done();
      }, dur + 200);
    };
    const hold = (y: number) => {
      S.steps = 0;
      setLock(true);
      glide(y);
    };
    const leave = (dir: 1 | -1) => {
      setLock(false);
      S.armed = false; // no new hold until the visitor has scrolled away from the section
      // down: the next section's top; up: back into the end of the section above. The rest of the same swipe is swallowed for a moment,
      // so the landing is clean and the next section only moves on the visitor's next scroll.
      const to = dir > 0 ? sec.getBoundingClientRect().bottom + window.scrollY : Math.max(0, placeY() - window.innerHeight * 0.7);
      glide(to, () => {
        S.eatUntil = performance.now() + 350;
      });
    };
    const gesture = (dir: 1 | -1) => {
      if (S.auto || !S.lock) return;
      const steps = stepsRef.current;
      if (!steps) return;
      const wait = steps.wait();
      if (wait > QUEUE) return; // too soon after the last word change (or still in the intro): the same swipe never counts twice
      window.clearTimeout(S.queued);
      S.queued = 0;
      if (wait > 0) {
        S.queued = window.setTimeout(() => {
          S.queued = 0;
          gesture(dir);
        }, Math.ceil(wait));
        return;
      }
      const room = dir > 0 ? S.steps < STEPS : S.steps > 0; // only the change(s) made in this hold, and back over them
      if (room && steps.canStep(dir)) {
        S.steps += dir;
        steps.step(dir);
      } else leave(dir);
    };
    const input = () => {
      S.userAt = performance.now();
    };
    const onScroll = () => {
      const y = window.scrollY;
      const prev = S.lastY;
      S.lastY = y;
      if (S.auto) return;
      const p = placeY();
      const vh = window.innerHeight;
      if (S.lock) {
        if (Math.abs(y - p) > 40) {
          setLock(false); // something else moved the page (a menu link, focus): let go
          S.armed = false;
        }
        return;
      }
      if (!S.armed) {
        if (Math.abs(y - p) > vh * REARM) S.armed = true;
        return;
      }
      if (y <= prev || performance.now() - S.userAt > OWN_INPUT) return; // only on the way down, and only the visitor's own scrolling
      const near = y > p - vh * NEAR && y < p + vh * NEAR;
      const jumped = prev < p && y >= p && y < p + vh * 0.9; // one big step straight past the place (a fast wheel)
      if (near || jumped) hold(p);
    };
    // mouse wheel / trackpad: one swipe = one step. A new swipe is told apart from the coasting of the last one by a pause,
    // or, while it coasts (a trackpad keeps sending ever smaller movements after the finger lifts), by the movement climbing again.
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // trackpad pinch = zoom
      input();
      const now = performance.now();
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
      const ad = Math.abs(d);
      let fresh = now - S.lastWheel > 300;
      if (!fresh) {
        if (!S.coasting) {
          S.peak = Math.max(S.peak, ad);
          if (ad < S.peak * 0.6) {
            S.coasting = true;
            S.trough = ad;
          }
        } else {
          S.trough = Math.min(S.trough, ad);
          if (ad > S.trough * 2 + 6) fresh = true;
        }
      }
      if (fresh) {
        S.acc = 0;
        S.fired = false;
        S.coasting = false;
        S.peak = ad;
      }
      S.lastWheel = now;
      if ((S.lock || S.auto || now < S.eatUntil) && e.cancelable) e.preventDefault();
      if (!S.lock || Math.abs(e.deltaX) > ad) return; // sideways swipes never count
      S.acc += d;
      if (!S.fired && Math.abs(S.acc) > 12) {
        S.fired = true;
        gesture(S.acc > 0 ? 1 : -1);
      }
    };
    // a finger: one vertical swipe = one step
    const onTouchStart = (e: TouchEvent) => {
      input();
      const t = e.touches[0];
      S.tx = t?.clientX ?? 0;
      S.ty = t?.clientY ?? 0;
      S.tdone = false;
    };
    const onTouchMove = (e: TouchEvent) => {
      input();
      if ((!S.lock && !S.auto) || e.touches.length > 1) return; // two fingers = pinch zoom
      if (e.cancelable) e.preventDefault();
      const t = e.touches[0];
      if (!S.lock || !t || S.tdone) return;
      const dy = S.ty - t.clientY;
      const dx = S.tx - t.clientX;
      if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx)) {
        S.tdone = true;
        gesture(dy > 0 ? 1 : -1);
      }
    };
    // keyboard: the scrolling keys take the same steps; Home / End (and ⌘ / Ctrl + arrows) let go and jump as usual
    const onKey = (e: KeyboardEvent) => {
      input();
      if (!S.lock) return;
      const tg = e.target instanceof Element ? e.target : null;
      if (tg?.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === " " && tg?.closest("button, a")) return;
      if (e.key === "Home" || e.key === "End" || ((e.metaKey || e.ctrlKey) && (e.key === "ArrowDown" || e.key === "ArrowUp"))) {
        setLock(false);
        S.armed = false;
        return;
      }
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) {
        e.preventDefault();
        gesture(1);
      } else if (e.key === "ArrowUp" || e.key === "PageUp" || (e.key === " " && e.shiftKey)) {
        e.preventDefault();
        gesture(-1);
      }
    };
    // a phone's address bar showing / hiding resizes the window on every scroll: only a real resize (width) lets go
    const onResize = () => {
      if (window.innerWidth === S.lastW) return;
      S.lastW = window.innerWidth;
      if (S.lock) {
        setLock(false);
        S.armed = false;
      }
    };
    // The listeners that can cancel scrolling (wheel, touchmove) are attached only while the section is within a screen of the viewport:
    // a non-passive listener on the window makes the browser wait for the main thread on every scroll of the whole page. Farther away the
    // hold cannot engage, and the passive ones below keep the time of the visitor's last input as before.
    let near = false;
    const listen = (on: boolean) => {
      if (on === near) return;
      near = on;
      if (on) {
        window.addEventListener("wheel", onWheel, { passive: false });
        window.addEventListener("touchmove", onTouchMove, { passive: false });
      } else {
        window.removeEventListener("wheel", onWheel);
        window.removeEventListener("touchmove", onTouchMove);
      }
    };
    const gate = new IntersectionObserver(([e]) => listen(e.isIntersecting || S.lock || S.auto), { rootMargin: "100% 0px" });
    gate.observe(sec);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", input, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", input, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      gate.disconnect();
      listen(false);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", input);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", input);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(S.glideRaf);
      window.clearTimeout(S.safety);
      setLock(false);
    };
  }, [sectionRef, stepsRef, enabled, onHeld]);
}
