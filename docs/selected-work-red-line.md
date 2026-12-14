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

## Scroll model — one scroll = one stop (changed 14 Dec 2026)
- A tall track and a sticky stage under the fixed header (as the showreel corridor). Stops = the opening, each project, the closing. While the stage is pinned, the line moves on the visitor's **scrolls**, not on how far the page has travelled:
  - **Wheel / trackpad:** one scroll moves exactly one stop, however hard it is. A scroll lasts until the wheel has been silent for 200 ms; a trackpad's momentum belongs to the scroll that started it. A clear new push during the momentum tail is a new scroll. A mouse wheel that is kept turning notch after notch counts as the next scroll once the line has arrived and rested (about one project every 3 s). Less than 30 px of travel does nothing.
  - **Touch:** one swipe (40 px or more) = one stop, however fast; the fling does nothing more. A sideways swipe is left alone.
  - **Keys:** the arrows, Page Up / Down and Space step one stop. Home / End jump like a link.
- **The move plays at its own pace:** 2.1 s from one stop at rest to the next (2.4 s until 14 Dec), and it always finishes. Scrolling the other way plays it backwards, also from the middle of a move.
- **At most one scroll waits:** a second scroll made while the line is on its way is kept (the project in between then stays 0.6 s before the line moves on); further ones do nothing. For 0.6 s after a step nothing counts as a new scroll.
- **Coming in:** a scroll that reaches the section from outside (also a hard one from far above, a fling, a key) stops on the first stop on that side — the opening from above, the closing from below — and the rest of that scroll does nothing.
- **Going out:** the page leaves only from the opening (the next scroll up) or the closing (the next scroll down), once the line rests there. So nobody passes the section without every project; there is no waiting at the edges any more (the old gate held the page there while the line played on by itself).
- **The page's own scroll position** follows the line: stops are `--rl-u` apart (desktop `clamp(360px, 54svh, 520px)`, below 1024px `clamp(400px, 55svh, 520px)`), the opening at the section's top edge, the closing at its bottom edge (track = stage + (projects + 1) × `--rl-u`). After each step the page glides to the stop's place in 0.7 s; nothing moves on screen (the stage is pinned), the scrollbar stays true. While the visitor scrolls, the page never drifts off the stop.
- **Free passage:** same-page section links (header Work / Capabilities / Studio / Contact, AnchorNavigator, a typed #hash), focus moves and the scrollbar are not held. The line follows (straight to the stop when it is more than one away) and the page settles on the nearest stop.
- Wheel, touch and key listeners are attached only while the section is near the screen (a wheel listener that can cancel scrolling costs the whole page otherwise), and not under reduced motion (no pin there).
- The frame loop runs only while the section is near the screen and a move is playing. Arriving from far away (an anchor jump) starts at the right stop instead of replaying the projects on the way.
- Keyboard: Tab goes through the projects' names (one stop each); focusing a project that is not on screen brings it there.
- History: 10 Dec 2026 — first scrubbed by scroll position, then timed moves picked by scroll position, holds on each project and a gate at the edges. 14 Dec 2026 — review: a hard scroll took the page several stops ahead and the line then played through those projects by itself, and the page was held at the section's edge meanwhile. Replaced by one scroll = one stop.

## Layout (solved in JS from the stage's real size)
Made larger on 14 Dec 2026 ("the page feels empty, fill it"): less empty room above and below, larger frames where the screen allows, larger type. Room kept on desktop: 3 % of the stage height above (18–40 px), 56 px below for the rail.
- **Desktop ≥ 1024px, wide work (≥ 1.5:1):** frame up to 72 % of the width (at most 1 360 px), positioned with a gentle left/right rhythm; the name under its lower edge, the details right-aligned under its right end (under the name when the frame is too narrow for both). On a wide laptop screen (e.g. 1710 × 870) the frame is limited by the screen's height, so it grew little there; on 1440 × 900 and 1920 × 1080 it grew 15–30 %. A long name is made smaller until it takes at most two lines, so it never pushes the frame down.
- **Desktop, upright / square / 4:3 work:** the frame takes the stage height (at most 46 % of the width); the name (at most three lines) and details stand beside it, in a column up to 680 px wide.
- **Phones and tablets:** frame centred (at most 56 % of the stage height, 66 % for upright work), name (at most three lines) and details under it, left-aligned.
- **Opening and closing:** the heading is as large as the CSS size allows; if the whole block (label, heading, rule, text, link) would not fit the stage's height, the heading gets smaller.
- Names keep their CSS size unless their longest word would not fit; then they shrink (a name never breaks inside a word).
- Type (desktop / phones): heading `clamp(72px, 11vw, 196px)` / `clamp(44px, 15.6vw, 80px)`; project name `clamp(52px, 6.8vw, 116px)` (beside upright work `clamp(64px, 8.6vw, 148px)`) / `clamp(34px, 13.2vw, 64px)`; category `clamp(28px, 2.25vw, 38px)` / 26px; paragraph 20px / 15px; small label 14px / 11px; number 13px; small line 14px; links 13px; rail 12px.
- Checked on 1280 × 720, 1440 × 900, 1710 × 870, 1920 × 1080, 2560 × 1440, 1024 × 768, 768 × 1024 and 390 × 844, with the pictures loaded and before they load: nothing runs into the rail or off the stage.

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
Type check and lint pass. The first version (10 Dec) was checked in Chrome on the local dev server (layout at every stop, phone frame, plain column, keyboard focus).
The scroll model of 14 Dec was checked with the real component in headless Chrome (a test page with six placeholder projects, real wheel / touch / key input): hard trackpad flicks (up to 3.7 s of momentum, 7 600 px), hard mouse-wheel bursts and a single 3 000 px wheel event each move exactly one project; two separate scrolls move two; a wheel kept turning moves one project after another, none skipped; coming in from above / below stops on the opening / the closing with the stage never off its place; leaving works only from the opening / the closing; arrows and Page keys step; phone swipes (slow, hard, from outside, sideways); header links, a jump into the middle and focus; a window resize; reduced motion. Not yet checked: on the site itself with its real content, and on real devices (iOS Safari, Android Chrome, a real trackpad and mouse — in particular a browser's animated wheel scrolling and iOS momentum, which the test browser does not reproduce).
