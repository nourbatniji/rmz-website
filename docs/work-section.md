# Work section (archive + project pages)

**Routes:** Selected work = homepage section `#work` (a curated choice, placed after Minds) · `/work` = All Work, every published project (see the last section) · `/work/[slug]` (project, opened from either) · **Components:** `src/components/work/` (`red-line/` = Selected work, `ProjectCase.tsx`, `art.ts`, `work.css`) · **Content:** `src/content/work-types.ts`, `src/content/dev/work.ts`, read only through `src/lib/content/work.ts`.

## Source of truth
- Archive: canvas **B3 · The Spatial Collection** (WorkB3, centred caption, no index, no footer), desktop 1440 + mobile 390.
- Project page: canvas **A · Project page, Alpha (brand case study)** (WorkA editorial layout), desktop 1440 + mobile 390.

## What is built
- **Archive:** perspective stage (1700px; mobile 900px), focal project centred, neighbours recede (−240px Z / ±32° per step; mobile −120px / ±26°) with reflection and floor line; centred caption (number · discipline · year, 96px name, client line, "Open project →", `i / n`); Scroll-driven, same model as the featured-work focus (1440×900 / mobile 390×672 artboard scaled uniformly into a sticky stage of viewport − header height; track = stage + (n−1) × max(360px, 50svh)): the whole section (label, headline, intro, chips, stage) is pinned and native page scroll moves the stage continuously (damped, no scroll capture); the pin releases after the last project (no loop) and the next section follows; filters rebuild the scroll length; controls (arrows, counter, Open project) act on the same position. Unpinned under reduced motion / no JS. On mobile the intro paragraph is hidden and chips scroll horizontally so the pinned frame fits. Previous/Next buttons, ← → keys on the stage and swipe > 50px scroll to that project. Header row with intro paragraph and category filter chips (counts); no index. Opening the focal project walks it forward (620px Z, .55s), fades the rest, then routes after 520ms (immediately under reduced motion). Links are real `href`s, so it works without JS.
- **Project page:** head + meta row, 21:9 hero, 01 Brief, 02 Idea, 03 Execution (+ per-category module: brand logo + swatches, campaign film + reels, digital browser/phone, content film), 04 Outcome, 05 Credits, previous/back/CTA row and a "Next project" card. Scroll reveals use CSS view timelines (off under reduced motion). Mobile stacks the 12-column grid.
- Breakpoint 1024px (repo convention). Header, footer, home sections and `types.ts` are untouched.

## Content status (all demo)
Ten demo projects (Alpha–Kappa), copy per category and gradient placeholder art are the canvas's demo content, labelled "Demo · image pending". Client names, credits, images, films and results are **pending**; nothing here is real company information.

## Pending / decisions
1. Real project data, images, films, client names, credits.
2. Header nav "Work" still points to `#work` (the showreel corridor); decide whether it should target `#work-archive`. On project pages the header links are homepage anchors.
3. On `/work` pages the fixed header keeps its transparent gradient (its solid-bar switch keys off the homepage hero).
4. Return-from-project restores the first project, not the one just opened.

## Update — one scroll = one project
Inside the pinned range a wheel gesture (≥ 40 px, one per 200 ms-silence gesture) or a vertical swipe (≥ 50 px) moves exactly one project: the page glides to the next project's scroll position (≈ 0.8 s) and stops. Scrolling up at the first project / down at the last passes through natively (no trap). A scroll that ends between projects (scrollbar, keys, momentum) settles on the nearest one after 160 ms. Cards use the About section's per-step cubic in-out ease with 240 ms damping; 3 cards visible. Reduced motion: unpinned, no capture. Not browser-tested.

## Update — scroll only over the cards (also the pinned Selected work wall)
On desktop with a mouse / trackpad, cards take the scroll only while the pointer is on them (union of the visible cards + controls, +24 px). A wheel gesture elsewhere inside the pinned range glides (0.8 s) to the next section (or back to the previous one when scrolling up); first/last item edges pass natively. Shared hook: `src/lib/use-pinned-skip.ts`, used by `WorkArchive` and `FeaturedWorkFocus`. Touch / < 1024 px / reduced motion unchanged.

## Scroll model (current)
The active project is its own state (`pos`), not derived from page scroll, and the section reserves no scroll distance. With the pointer over the
cards (and ≥60 % of the stage on screen) one wheel gesture steps one project (`src/lib/use-wheel-steps.ts`); elsewhere, and at the first / last
project, the wheel is never intercepted and the page scrolls normally. Touch uses the arrows / horizontal swipe and ordinary vertical scrolling.
The earlier pinned-track description above is superseded by this.

## Update — activation only when the stage is aligned (Selected work archive)
The wheel used to take over as soon as 60 % of the stage was on screen, so cards started moving while Minds was still above and the card was cut off below. Now:
- **Aligned = measured, not estimated.** The cards take the wheel only when, at that instant: the stage's top is on the fixed header's bottom edge (±2 px) and its bottom is inside the viewport, and the heading, the focused card *with its caption* and the controls are all fully inside the usable viewport (`aligned()` in `WorkArchive.tsx`). Header height = max(`--header-h`, the header's measured bottom); re-measured on resize, header resize and web-font load (`--wk-hh` on the section drives the stage height and sticky offset).
- **Before that the page just scrolls** (no `preventDefault`, no snap, no jump). A wheel gesture that began while not aligned (approach scroll, trackpad momentum) stays native until it ends (200 ms of silence) — `settle` option of `useWheelSteps`; the tail of the scroll that brought the section into place never steps a card. Only the archive uses `settle`; the featured-work hook call is unchanged.
- **Short dwell, not a track.** On mouse/trackpad desktop the stage is `position: sticky` inside a track that is only `min(26svh, 240px)` taller than the stage, so the aligned state lasts long enough to use. No pinned scroll distance per project; leaving needs no more than scrolling past (pointer off the cards, or past the first / last project). Touch, < 1024 px and reduced motion keep the previous unpinned layout.
- **Fit:** the artboard is still scaled uniformly (never stretched or cropped) to `100svh − header`, so the composition fits short viewports by shrinking proportionally.
- Tests: `docs/review/milestone-17/tests/work-activation-tests.mjs` (scripted Chrome, real CDP wheel input, 1440×900, 1920×1080, 1366×640, 1280×600, 1024×768, resize, mobile) — 100/100; with `settle` disabled the momentum cases fail, so they do test the behaviour. **Scripted only: no physical trackpad, Magic Mouse, iOS/Android or Safari/Firefox testing yet.**

## Update — Colours block (project pages)
New page block `colours` (after the category showcase in the default order): a compact strip, one panel per colour with its name (Playfair italic), HEX and RGB; text is ink or cream, whichever has the higher contrast. Desktop: one row, 8 columns wide, 200px tall, beside a "Colours" label; < 1024px: two panels per row. Filled in the dashboard (Page content → Colours: name + colour, up to 8; heading wording editable); with no colours the block is left off the page. Stored as `colours: { name, hex }[]` on the project body, separate from `palette` (which still drives placeholder art and the brand panel). A block added to the site after a project's layout was saved now appears right after the block that precedes it in the default order (it used to go to the end).

## Update — Moodboard block

- New page block **Moodboard** (after the Picture gallery): reference pictures under a numbered "Moodboard" heading (like "02 — Moodboard"), each in its own shape. They sit side by side, four to a row; a shorter last row is centred. It is only shown when pictures are added. The heading wording can be changed in the dashboard (`moodboard.heading`).
- Saved on the project as `moodboard` (up to 30 pictures, same shape as `gallery`). The dashboard editor is the gallery editor with `field="moodboard"`.

## Update — the whole project page is blocks

`ProjectCase` now draws `pageOf(project).blocks` (`src/lib/work-page.ts`) with `PageBlockView` (`CustomBlock.tsx`). A project without a saved
`page` is drawn through `legacyPage`, which rebuilds the older layout as blocks with the same sizes and spacing (checked against the 31 projects'
measured layouts at 1440 and 390 before the change). Desktop rows sit on the 12 columns; below 1024px cells stack at their own shape (`--cr`),
swipe sideways, or the block is hidden. Space above: 0 / 24 / 40 / 64 / 120 px (0 / 24 / 40 / 40 / 64 on phones).

## Update — All Work page (`/work`) and a curated Selected work

**All Work (`/work`)** — approved proposal **"C — Natural Rows"** (canvas "RMZ — All Work page · Proposals A / B / C"). It replaces the old redirect to `/#work`.
- Every **published** project, in the Projects order; drafts never appear (also not in the dashboard preview). Shared header (its Work link is marked current here) and the shared open footer (`FooterUnfold solo`).
- Heading "ALL *work.*" with the project count, an optional introduction, rounded filter pills. The filters are derived from the published projects: "All", then each category that has at least one, with the labels of the Selected work filters (`src/lib/work-filters.ts`); Digital is hidden while it has none.
- Categories (Dec 2026): `brand`, `camp`, `dig`, `photo` (Photography) and `cont` (Video Production). `photo` was split out of the former "Content & Production" (`cont`); a project page is drawn the same for both. A project's category is set in Projects → the project → Category; the names shown on the site are set in Website → Selected work → Filters. Filters saved before `photo` existed get it automatically, just before `cont` (`withAllCategories` in `src/lib/work-filters.ts`). No migration: `Project.category` is a plain string.
- ≥ 768 px: rows of equal height in which every cover keeps its own shape — each card's flex-grow and flex-basis are its cover's width:height, so a full row is justified and every cover in it has the same height; the last row keeps the target height (`--aw-h: clamp(150px, 15.5vw, 300px)`). Nothing is cropped.
- < 768 px: one column; covers taller than 4:5 are cropped to 4:5 around the project's **cover focal point** (Project → Cover focal point; centre when not set).
- Name under the cover, category under it in the italic accent. Hover / keyboard focus: the cover eases in 3 %, the category line changes to "View project ↗" (red underline). Both lines share one grid cell, so nothing moves, and the category only fades (opacity), so it stays in the link's accessible name. Each whole card is one link to `/work/[slug]`.
- Covers reserve their space with `aspect-ratio` (and width/height attributes); the first 6 load straight away, the rest lazily. A project without a cover, or whose cover fails to load, gets a plain 4:3 frame (no generated art).
- Words: dashboard → Website → **All Work page** (`allWork` section: heading, optional introduction), with the usual draft / preview (`/admin/preview/work`) / publish.
- Code: `src/app/(site)/work/page.tsx`, `src/components/work/all/` (`AllWorkPage.tsx` server, `AllWork.tsx` client, `all-work.css`), `src/app/admin/preview/work/page.tsx`.

**Selected work (`/#work`)** keeps its approved design and motion, but shows a chosen set instead of every project:
- Dashboard → Website → **Selected work** → "Projects on the homepage": choose published projects and drag / arrow them into order. Saved in the `workIntro` section as `selection` (project ids, so renaming or reordering projects never breaks it) and published with the section.
- Not chosen yet (`selection` missing or null) = the first 6 published projects. An explicitly empty list stays empty (the section's empty state). A chosen project that is later unpublished or deleted is skipped on the site and marked in the editor (`src/lib/work-selection.ts`). The draft preview resolves the draft choice against the published projects, so it shows what publishing would show.
- Cards are numbered 01, 02… within the selection. "View all work ↗" links to `/work` (under the intro on desktop; beside the small label on phones, so the heading keeps its single line).
- Project pages: "← All work" and "Back to all work" now go to `/work`. Saved header / footer links are not rewritten (the header's Work link still targets `/#work`).

## Update — Selected work is now The Red Line

The homepage Selected work (`#work`) no longer uses the B3 perspective carousel: concept **F — The Red Line** replaces it (`src/components/work/red-line/`, see docs/selected-work-red-line.md). The archive notes above ("Archive", "one scroll = one project", "scroll only over the cards", "Scroll model (current)", "activation only when the stage is aligned") describe the retired `WorkArchive` and no longer apply. Still true: the curated `selection`, "View all work ↗" to `/work`, links to `/work/[slug]`, the projects numbered 01, 02… within the selection. The filters are no longer shown on the homepage; they still name and order All Work's filters.
