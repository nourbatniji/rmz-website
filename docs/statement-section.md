# StatementRotator — change log

Authorised change to the previously frozen component (`src/components/home/statement/`).

## 2000 ms rotation, no progress bar
1. **Progress bar removed**: the track, the animated fill, its keyframes and CSS are gone. The "NN / NN" counter stays (same position, same style, `aria-hidden`).
2. **Rotation interval = 2000 ms**, measured from one transition **start** (letters begin to exit) to the next, scheduled drift-free against `performance.now()` (each target is the previous target + 2000, not "now + 2000"). A cycle: exit starts at T → the next word swaps in at T + 620 ms → entrance runs → next exit at T + 2000 ms. The first transition comes 1.8 s later (the sentence's intro), as before (≈ 3.8 s after the section starts running).
3. **No overlapping animations**: exit (≈ 0.56 s) always finishes before the swap, and the entrance (≈ 1.07 s for the longest word) finishes before the next exit starts. To fit 2 s the per-letter staggers were tightened (exit 26 → 16 ms, rotating entrance 55 → 30 ms; the intro keeps the source's 55 ms). Transition style, durations, easing curves, blur/skew/slide and the springy entrance are unchanged.
4. **Unchanged**: typography, colours, layout, word order (broken → rewritten → exceeded → challenged), the one-grid-cell slot (no layout shift), ≥ 45% visibility start / leave-and-reset behaviour, hidden-tab pause (resuming restarts the hold, no burst), reduced-motion static state (no counter, no rotation), the sr-only sentence.
5. **Statement does not move**: the footer is absolutely positioned, so removing the bar changes nothing about the statement; verified against geometry recorded before the change (section, text block, both lines, every fixed word, font size and the counter position at 1440×900, 1280×720 and 390×844 — identical).

Tests: `docs/review/milestone-11/tests/statement-tests.mjs` (uses a before-change geometry baseline) and the updated statement block of `docs/review/milestone-3/tests/sections.mjs`.

## Scroll hold: one scroll = one word (Dec 2026)
Fast scrolling went past the section before the words had changed, so the section now holds the screen and the visitor's scrolls change the word.
1. **One screen tall**: `.stm-root` is `100svh` (was 560 / 720 / 900 px). Text fitting, type, colours and the counter are unchanged.
2. **Hold** (`use-statement-hold.ts`): on the way **down**, when the visitor's own scrolling (wheel, trackpad, touch, keys) brings the section within 45 % of a screen of its place, the page glides it into place and stops scrolling (`html.stm-held`: `overflow: hidden`, scrollbar room kept). The next scroll changes the word (**one** change: `STEPS = 1`), with the same exit / entrance as before (`use-statement-hold.ts`). One swipe = one word: trackpad coasting is told apart from a new swipe, as in the Collaborations hold. Changes are at least 950 ms apart, and the first one waits 1.1 s after the intro starts. The scroll after that glides to the next section (About). Scrolling up goes back a word; from the word it arrived on it glides back up the page. Home / End / ⌘-arrows let go and jump as usual. A menu link, the scrollbar or a resize lets go. Scrolling up into the section never holds it.
3. **Timer** (2000 ms rotation) only runs when the section is not held and is settled on screen (≥ 80 % visible), so it still rotates when the section is reached by a menu link. While the section is only partly visible coming up from below, the first word waits, so the hold always starts from word 1.
4. **Unchanged**: reduced motion (static sentence, no hold, no counter), the sr-only sentence, hidden-tab pause, leave-and-reset.
