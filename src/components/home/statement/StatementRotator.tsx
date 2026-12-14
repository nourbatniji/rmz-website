"use client";

// styles: home-sections.css (bundled for the homepage; see that file)
import { useEffect, useId, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { StatementContent } from "@/content/types";
import { useMedia, useTabHidden } from "@/lib/use-media";
import { useStatementHold, type StatementSteps } from "./use-statement-hold";

/**
 * StatementRotator — a fixed sentence whose final word rotates (approved canvas: "HOME - TEXT SECTION").
 *
 * The whole sentence animates in once (intro), then only the last word rotates: every 2000 ms (measured from one
 * transition START to the next, drift-free) its letters exit, the next word swaps in 620 ms later and its letters
 * enter. Exit (≈ 0.56 s) and entrance (≈ 1.1 s) always finish before the next exit starts, so animations never
 * overlap. The first transition is 1.8 s later because of the intro, as in the source. (The original source ran a
 * 3 s cycle; the per-letter staggers were tightened — exit 26→16 ms, entrance 55→30 ms — to fit 2 s. The style —
 * slide / skew / blur, springy entrance — is unchanged.) The "NN / NN" counter stays; there is no progress bar.
 *
 * - HOLD (use-statement-hold.ts): the section is one screen tall. When the visitor's own scrolling brings it into place on the way down it
 *   holds the screen and the rotation timer stops: the next scroll changes the word (one swipe = one word, at most one change
 *   every 950 ms so each word is read), and the scroll after that moves on to the next section. Scrolling up while held goes back a word,
 *   and from the word it arrived on back up the page. The "NN / NN" counter shows where the visitor is. Reached any other way (a menu link, the
 *   scrollbar, scrolling up into it) it is not held, and the timer rotates the word as before once the section is settled on screen
 *   (≥80 % visible); while it is only partly visible the first word waits, so a visitor who pauses above it still gets every word in the hold.
 * - Runs only while the section is ≥30 % visible AND the tab is active. Before it is reached (and after leaving) the section is plain black —
 *   the sentence is never shown early or flashed; reaching it plays the intro. Only reduced motion shows the static sentence. A hidden tab pauses in place.
 * - All candidate words occupy one grid cell, so the slot is as wide as the longest word: no layout jumps.
 * - Reduced motion: static, readable statement; no rotation, bar or counter.
 * - Screen readers get ONE static sentence listing every word; the animated copy is aria-hidden, so changing
 *   words are never repeatedly announced.
 * - Mobile (<768px) is a first-pass adaptation, PENDING DESIGN REVIEW: larger type, first line may wrap.
 */

const BASE = 80; // first fixed word delay (ms)
const STEP = 70; // delay between fixed words (ms)
const FIRST_EXTRA = 500; // intro lengthens the first cycle (timer rotation, when the section is not held)
const CYCLE = 2000; // transition start → next transition start (ms)
const EXIT_TO_SWAP = 620; // exit letters finish (≤ 0.42 s + 9 × 16 ms ≈ 0.56 s), then the next word swaps in
const HOLD = CYCLE - EXIT_TO_SWAP; // swap → next exit start
const ENTER_STEP = 30; // per-letter entrance stagger while rotating (the intro keeps the source's 55 ms)
const EXIT_STEP = 16; // per-letter exit stagger
const INTRO_READY = 1100; // held: ms after the intro starts before a scroll may change the first word (it has landed by then)
const STEP_GAP = 950; // held: ms between two scroll-driven changes (the word leaves in 620 ms, the next one has mostly landed)

const joinWords = (w: string[]) => (w.length < 2 ? w.join("") : `${w.slice(0, -1).join(", ")} or ${w[w.length - 1]}`);

function Letters({ word, enter, exit, step }: { word: string; enter: number; exit: number; step: number }) {
  return (
    <>
      {word.split("").map((c, j) => (
        <span key={j} className="stm-lt" style={{ "--d": `${enter + j * step}ms`, "--x": `${exit + j * EXIT_STEP}ms` } as CSSProperties}>
          {c}
        </span>
      ))}
    </>
  );
}

type Phase = "idle" | "in" | "out";

function Stage({
  statement,
  active,
  tabActive,
  showCounter,
  wait = false,
  paused = false,
  stepsRef,
}: {
  statement: StatementContent;
  active: boolean;
  tabActive: boolean;
  showCounter: boolean;
  /** Before the section is reached: the black, hidden starting state (nothing of the sentence is visible, nothing runs). */
  wait?: boolean;
  /** The rotation timer stops: the section holds the screen (the visitor's scrolls change the word, through `stepsRef`) or is only partly on screen. */
  paused?: boolean;
  stepsRef?: RefObject<StatementSteps | null>;
}) {
  const { lead, connector, words } = statement;
  const n = words.length;
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>(active || wait ? "idle" : "in");
  const [entered, setEntered] = useState(!active && !wait);
  const [looped, setLooped] = useState(false); // false during the first (intro) cycle
  const phaseRef = useRef<Phase>(active || wait ? "idle" : "in");
  const nextExit = useRef(0); // performance.now() time at which the next exit must START (advanced by exactly CYCLE: no drift)
  const target = useRef(0); // the word shown, or about to be (runs ahead of `idx` while a word is leaving)
  const readyAt = useRef(Number.POSITIVE_INFINITY); // held: performance.now() from which a scroll may change the word
  const manualSwap = useRef(0); // held: the pending swap of a scroll-driven change

  // Intro: start from the hidden state, then add `.in` two frames later so the transitions play.
  useEffect(() => {
    if (!active) return;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => {
        readyAt.current = performance.now() + INTRO_READY;
        phaseRef.current = "in";
        setPhase("in");
        setEntered(true);
      });
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [active]);

  // Word cycle. Re-runs on every word change; pausing (hidden tab, or the hold) clears the timers, resuming reschedules.
  useEffect(() => {
    if (!active || !tabActive || !entered || paused) return;
    let t1 = 0;
    let t2 = 0;
    const swap = (followUp: number) => {
      nextExit.current = followUp;
      target.current += 1;
      phaseRef.current = "in";
      setPhase("in");
      setLooped(true);
      setIdx(target.current);
    };
    const now = performance.now();
    if (phaseRef.current === "in") {
      if (nextExit.current === 0) nextExit.current = now + (looped ? HOLD : FIRST_EXTRA + HOLD);
      else if (nextExit.current < now) nextExit.current = now + HOLD; // resumed after a pause: restart the hold
      const target = nextExit.current;
      const delay = Math.max(0, target - now);
      t1 = window.setTimeout(() => {
        phaseRef.current = "out";
        setPhase("out");
      }, delay);
      t2 = window.setTimeout(() => swap(target + CYCLE), delay + EXIT_TO_SWAP);
    } else if (phaseRef.current === "out" && !manualSwap.current) {
      t2 = window.setTimeout(() => swap(performance.now() + HOLD), 200); // resumed mid-exit: finish the swap
    }
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [active, tabActive, entered, idx, looped, paused]);

  // The timer stopped while it was taking a word out: finish that change (the timer that would have swapped it has stopped).
  useEffect(() => {
    if (!paused || phaseRef.current !== "out" || manualSwap.current) return;
    readyAt.current = Math.max(readyAt.current, performance.now() + 200 + STEP_GAP - EXIT_TO_SWAP);
    const t = window.setTimeout(() => {
      target.current += 1;
      phaseRef.current = "in";
      setPhase("in");
      setLooped(true);
      setIdx(target.current);
    }, 200);
    return () => window.clearTimeout(t);
  }, [paused]);

  // Held: the visitor's scrolls change the word, one step at a time (same exit / entrance as the timer).
  useEffect(() => {
    if (!stepsRef || !active) return;
    stepsRef.current = {
      wait: () => Math.max(0, readyAt.current - performance.now()),
      canStep: (dir) => {
        const c = ((target.current % n) + n) % n;
        return dir > 0 ? c < n - 1 : c > 0;
      },
      step: (dir) => {
        const next = target.current + dir;
        target.current = next;
        readyAt.current = performance.now() + STEP_GAP;
        phaseRef.current = "out";
        setPhase("out");
        window.clearTimeout(manualSwap.current);
        manualSwap.current = window.setTimeout(() => {
          manualSwap.current = 0;
          phaseRef.current = "in";
          setPhase("in");
          setLooped(true);
          setIdx(next);
        }, EXIT_TO_SWAP);
      },
    };
    return () => {
      stepsRef.current = null;
      window.clearTimeout(manualSwap.current);
      manualSwap.current = 0;
    };
  }, [stepsRef, active, n]);

  const cur = ((idx % n) + n) % n;
  const fixedCount = lead.length + connector.length;
  const letterBase = looped ? 0 : BASE + fixedCount * STEP + 40;
  let k = 0;
  const fixed = (w: string) => (
    <span key={`${w}-${k}`} className="stm-w" style={{ "--d": `${BASE + k++ * STEP}ms` } as CSSProperties}>
      {w}
    </span>
  );

  return (
    <div className={`stm-stage ${active ? "stm-on" : wait ? "" : "stm-st"}`}>
      <div className={`stm-txt ${active || wait ? "intro" : "static"} ${entered ? "in" : ""}`}>
        <div className="stm-ln">
          <span className="stm-lni">{lead.map((w, i) => (i ? [" ", fixed(w)] : fixed(w)))}</span>
        </div>
        <div className="stm-ln">
          <span className="stm-lni">
            {connector.map((w) => [fixed(w), " "])}
            <span className="stm-slot">
              {words.map((w, i) => (
                <span key={w} className={`stm-w stm-lw ${i === cur ? (phase === "in" ? "in" : phase === "out" ? "out" : "") : ""}`}>
                  <Letters word={w} enter={letterBase} exit={0} step={looped ? ENTER_STEP : 34} />
                </span>
              ))}
            </span>
          </span>
        </div>
      </div>
      {showCounter && (
        <div className="stm-lab stm-foot">
          <p className="stm-count t-meta" aria-hidden="true">
            {String(cur + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
          </p>
        </div>
      )}
    </div>
  );
}

export function StatementRotator({ statement }: { statement: StatementContent }) {
  const { lead, connector, words } = statement;
  const reduced = useMedia("(prefers-reduced-motion: reduce)", false);
  const tabHidden = useTabHidden();
  const [inView, setInView] = useState(false);
  const [settled, setSettled] = useState(false); // (nearly) all of it on screen
  const [fs, setFs] = useState<number | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const [held, setHeld] = useState(false);
  const stepsRef = useRef<StatementSteps | null>(null);
  useStatementHold(rootRef, stepsRef, !reduced, setHeld);

  // Section visibility (≥30 % in view starts it; fully leaving stops it, as in the source). The timer only rotates once it is settled on
  // screen (≥80 % of what can show): while it is still coming up from below, the first word waits for the hold.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.intersectionRatio >= 0.3) setInView(true);
          else if (!e.isIntersecting) setInView(false);
          const fits = Math.min(e.boundingClientRect.height, e.rootBounds?.height ?? window.innerHeight);
          setSettled(e.isIntersecting && e.intersectionRect.height >= fits * 0.8);
        }
      },
      { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Fit: largest size ≤ the source's 116px (scaled below 1440) at which the widest line fits.
  // Measured on a hidden 100px copy that includes the LONGEST rotating word, so it never needs re-fitting.
  useEffect(() => {
    const root = rootRef.current;
    const m = measureRef.current;
    if (!root || !m) return;
    const fit = (width: number) => {
      const W = Math.min(width, 1440);
      const gutter = W >= 768 ? 64 : 20;
      const avail = Math.max(240, W - gutter * 2);
      const wrap = W < 768;
      const lineA = m.querySelector<HTMLElement>("[data-a]")!.offsetWidth;
      const lineB = m.querySelector<HTMLElement>("[data-b]")!.offsetWidth;
      const widestLeadWord = Math.max(...[...m.querySelectorAll<HTMLElement>("[data-lw]")].map((e) => e.offsetWidth));
      const need = Math.max(wrap ? widestLeadWord : lineA, lineB); // px at 100px font-size
      let size = wrap ? Math.min(72, (avail * 100) / need) : 116 * Math.min(1, W / 1440);
      if (!wrap && (need * size) / 100 > avail) size = (size * avail) / ((need * size) / 100);
      setFs(Math.floor(size * 10) / 10);
      root.classList.toggle("stm-wrap", wrap);
    };
    const ro = new ResizeObserver(([entry]) => fit(Math.round(entry.borderBoxSize[0]?.inlineSize ?? entry.contentRect.width)));
    ro.observe(root);
    document.fonts?.ready.then(() => fit(root.clientWidth));
    return () => ro.disconnect();
  }, [statement]);

  const active = inView && !reduced;
  const sentence = `${[...lead, ...connector].join(" ")} ${joinWords(words)}.`;

  return (
    <section
      ref={rootRef}
      id="statement"
      aria-labelledby={headingId}
      className="stm-root"
      style={fs ? ({ "--stm-fs": `${fs}px` } as CSSProperties) : undefined}
    >
      {/* One static sentence for assistive tech; the animated copy below is hidden from it. */}
      <h2 id={headingId} className="sr-only">
        {sentence}
      </h2>

      <div aria-hidden="true" ref={measureRef} className="stm-measure">
        <span data-a="" className="inline-block">
          {lead.map((w, i) => (
            <span key={i} data-lw="" className="inline-block">
              {w}
              {i < lead.length - 1 ? " " : ""}
            </span>
          ))}
        </span>
        <span data-b="" className="inline-block">
          {connector.join(" ")}{" "}
          <span className="stm-slot">
            {words.map((w) => (
              <span key={w} className="stm-lw" style={{ gridArea: "1 / 1" }}>
                {w}
              </span>
            ))}
          </span>
        </span>
      </div>

      <div aria-hidden="true" className="contents">
        <Stage
          key={active ? "run" : reduced ? "static" : "wait"}
          statement={statement}
          active={active}
          wait={!active && !reduced}
          tabActive={!tabHidden}
          showCounter={!reduced}
          paused={held || !settled}
          stepsRef={stepsRef}
        />
      </div>
    </section>
  );
}
