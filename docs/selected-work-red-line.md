# Selected work — The Red Line (homepage `#work`)

**Source of truth:** canvas "RMZ — SELECTED WORK / RADICAL EXPLORATIONS", concept **F — The Red Line** (desktop 1440 + mobile 390), chosen Dec 2026. It replaces the B3 "Spatial collection" perspective carousel (`WorkArchive`).
**Code:** `src/components/work/red-line/` — `RedLineWork.tsx` (client), `red-line.css`, `red-line-data.ts` (server mapping + types). Wired in `src/components/home/HomePage.tsx`, after Minds, before the footer curtain (Collaborations).

## What it does
RMZ's Interrupt → Reframe → Resolve, one project at a time, on one red line:
- **Interrupt:** a small red square (the logo's square) draws itself into a line across the dark.
- **Reframe:** the line splits into two edges that open to the artwork's own shape and reveal it. Wide work opens top and bottom; upright work (below 1:1, e.g. a 9:16 reel) opens sideways. Nothing is cropped: the frame is the cover's shape (or the playing film's).
- **Resolve:** the name rises out of the edge; the number, the category (Playfair italic, red), the project's small line and "Open project ↗" fade in with it.
- The aperture closes, the line shrinks back to the square, and the square travels to where the next line starts (each line starts at the end nearest to the previous one's end).
- First stop: the section's heading (small label with the project count, heading, intro, "View all work ↗"). Last stop: the closing line (small label, heading, a line with the published count, "View all work ↗"), then the section lets go and Collaborations follows.
- While a project is on screen, a rail at the bottom shows `01 / 06` and "View all work ↗".

## Scroll model
- Native scroll only: a tall track and a sticky stage under the fixed header (as the showreel corridor). No wheel / touch capture, no snapping, no scroll lock.
- **Scroll picks the stop:** stops are `--rl-u` of scroll apart — about two trackpad swipes (desktop `clamp(360px, 54svh, 520px)`, below 1024px `clamp(400px, 55svh, 520px)`); the stop changes a little past halfway between two (8 % of a step, so it never flickers on the boundary). Track = stage + (projects + 2.5) × `--rl-u`: the closing line has 1.5 steps of its own after its stop, so it stops on screen before Collaborations comes in.
- **The move plays at its own pace:** 2.4 s from one stop at rest to the next (aperture closes, line shrinks to the square, square travels, line draws end to end, aperture opens, words rise), and it always finishes, however fast the page was scrolled — nothing is left half-drawn when scrolling stops. Scrolling up plays it backwards.
- **Each project holds:** once a project is open with its name up, it stays still for 1.5 s before the line moves on, even if the page has scrolled further. The line goes one stop at a time, so every project on the way opens and holds. When the page is more than a stop ahead of the line (a fast scroll), holds drop to 0.7 s and moves speed up (at most 2.2×); scroll already in the closing's own stretch counts double, so the line reaches the closing sooner.
- **The gate — nobody leaves without seeing it all:** the page does not leave the section until the line has played everything on the way out. Going down (into Collaborations) the line must have reached the closing line ("The full archive." / "View all work") and rested there 1.2 s; going up (into Minds) the opening heading ("Selected work"), also 1.2 s. Until then wheel and touch scrolling stop at the section's edge — the stage stays pinned and the line plays on through the remaining projects — and anything else that carries the page past the edge (arrow / page / space / Home / End keys, the scrollbar, a touch fling) is brought back to it. Same-page section links (header Work / Capabilities / Studio / Contact, AnchorNavigator, a typed #hash) and focus moves pass straight through; the line then starts wherever the page lands. The gate's listeners are attached only while the section is near the screen (a wheel listener that can cancel scrolling costs the whole page otherwise), and not under reduced motion (no pin there).
- Measured in Chrome (dev server, 6 projects, swipes of about 200 px on a ~750 px tall window): two swipes and a pause → one project each time, the closing stays for 4 swipes (about 7 s); two swipes every 2 s → every project opens, the closing shows about 1.7 s; a swipe every 0.6 s → every project still opens, the closing only flashes.
- Measured with real mouse-wheel input (Chrome, 10-notch scrolls as fast as possible): going down, the page was held at the section's bottom edge for about 10 s while the line played the five remaining projects and the closing, then went on to Collaborations; going up from the footer, the page was held at the top edge while the line played all six projects backwards and the opening heading, then went on to Minds. The header's Contact and Work links jumped straight past / to the section.
- Changed on 10 Dec 2026 after review: the first version scrubbed the moves with the scroll position, so a normal trackpad swipe ran the whole move in a fraction of a second and stopping mid-swipe left the line half-drawn. Then a hold on each project was added; then two swipes per project instead of three, and a stop on the closing line (it was being skipped straight into Collaborations); then the gate (the visitor sees every project, the opening heading and the closing line before leaving, in both directions).
- The frame loop runs only while the section is near the screen and a move is playing. Arriving from far away (an anchor jump) starts at the right stop instead of replaying the projects on the way.
- Keyboard: Tab goes through the projects' names (one stop each); focusing a project that is not on screen scrolls to it.

## Layout (solved in JS from the stage's real size)
- **Desktop ≥ 1024px, wide work (≥ 1.5:1):** frame up to 62 % of the width, positioned with a gentle left/right rhythm; the name under its lower edge, the details right-aligned under its right end (under the name when the frame is too narrow for both).
- **Desktop, upright / square / 4:3 work:** the frame takes the stage height (at most 42 % of the width); the name and details stand beside it.
- **Phones and tablets:** frame centred (at most 50 % of the stage height, 60 % for upright work), name and details under it, left-aligned.
- Names keep their CSS size unless their longest word would not fit; then they shrink (a name never breaks inside a word).

## Films
A project's showcase film plays in its aperture only when the project's film is set to **Play automatically** (Projects → the film) and is an uploaded file (not a YouTube / Drive / Instagram / Facebook link). It plays muted and looped, only while its aperture is open, the section is on screen, the tab is visible and the page loader is gone. The next film loads its first data when its stop is next. The frame takes the film's shape (its saved size) and carries a small "Reel · 9:16" / "Film · 16:9" label. Other projects show their cover.

## Reduced motion / no JS
No pin and no motion: the same content as a plain column — heading, then each project under its own red rule (cover at its shape, name, details), then the closing line. This is also the server render (the pinned version takes over after hydration, as the previous Selected work did).

## Content (dashboard → Website → Selected work, section `workIntro`)
- Projects on the homepage (unchanged: the curated `selection`).
- Section label, heading (first part + italic part), intro: the first stop. The count after the label ("— 06 projects") is automatic.
- **After the last project** (new, optional fields): small label, heading (first part + italic part), text. `{count}` in the text becomes the number of published projects. Content saved before these fields existed gets the defaults ("End of the selection", "The full" + "archive.", "{count} projects across identity, campaigns, digital and production."); an empty field, saved on purpose, stays empty.
- Filters are no longer shown on the homepage; they still name and order the All Work page's filters.
- Empty-state title / text / contact link: shown when no project is selected.

## Removed with the carousel
`src/components/work/WorkArchive.tsx`, `src/lib/use-pinned-skip.ts` (only the archive used it) and the archive-only rules of `work.css` (pinned artboard, perspective stage, chips row, arrows). The project page's shared rules (`.wk-chip`, `.wk-cta`, `.wk-vh`, …) stay. `useWheelSteps`' `settle` option is no longer used by any section. The scripted tests in `docs/review/milestone-17/tests/work-activation-tests.mjs` cover the retired archive.

## Status
Type check and lint pass. Checked in Chrome on the local dev server (dev database, 6 selected projects): desktop 1710 × 871 at every stop (opening, wide, upright 3:4, 4:3, closing, release into the footer), a 390 × 844 phone frame (opening, wide, upright), the plain column, and keyboard focus scrolling to a project; no console errors. Not yet checked on real devices (iOS Safari, Android Chrome, trackpads) or with a project whose film plays in its frame (none of the six has "Play automatically" on).
