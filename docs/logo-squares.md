# Logo squares — the three squares' journey through the homepage

**Code:** `src/components/brand/logo-squares/` — `LogoSquares.tsx` (client mount), `squares-engine.ts` (motion), `docks.ts` (where they land), `logo-squares.css`.
**Mounted by:** `src/components/home/HomePage.tsx`, full homepage only (not the one-section admin previews).
**Approved:** prototype "RMZ — Three squares, scroll prototype" (13 Dec 2026): wander + land, speed "First version", About in one straight column, header logo untouched, light phone version.

## What it does
The logo's yellow, orange and green squares float above the homepage:
1. **Start:** they wait, invisible, just under the header logo. The logo itself is never changed and keeps its own squares.
2. **First scroll:** they fade in and land on the hero's three banner tabs, on each tab's accent line.
3. **Between sections:** they wander on their own random paths.
4. **Inside each section:** they land on one spot that belongs to it, and ride along with it.
5. **End:** they land on the faint "m" of the unfolded footer (phones: on the footer logo's squares).

## Spots (docks.ts)
Found from markup the sections already render; **no section was changed**. If a spot cannot be found, the squares keep wandering.

| Section | Spot | Active when |
|---|---|---|
| Hero | just above each banner tab, clear of its accent line and label (`.hw-root [aria-label="Banners"] button`) | the hero opening is done (`data-open="done"`) and the tabs are on screen |
| Showreel | on the corridor's own squares (`.cor-sq span`) | `.cor-pin` is pinned under the header |
| Statement | the full stop after the current word: its resting end (the slot's left + the letters' layout widths), word index from the counter | `.stm-stage.stm-on` |
| About | ONE column just past the list's right edge (`.ab-index`), y of the open item (`.ab-idx[aria-current]`) | the stage is (about to be) pinned |
| Services | orbiting in the clear ring between the lens rim and the curved labels (from `.orb-box`: 740 × 752, centre 370/404, radius 314) | `.orb-stage[data-pinned]` pinned |
| Minds | hanging in three closed columns (`.mind`), inside their on-screen part | the desktop reveal is finished (`data-reveal` gone) and ≥ 60% visible |
| Selected work | opening / closing stop: beside its "View all work" once the words are up (`[data-rl-item][data-on][data-read]`); projects: parked by the rail counter | `.rl-pin` pinned |
| Collaborations | circling the red RMZ square (`.cm-magnet`) | the form has not started covering the logos (`--p` < 0.3 on `.cc`) |
| Contact | one beside each label (Name, Email, Message); **while a field has focus** they wait at the form's top-right corner | the form ≥ 80% on screen |
| Footer | on the faint "m" (`.fu-gh` svg 2, mapped with the artwork's `SQUARES`) | the paper is fully open (`.fu-top` opacity ≥ 0.98) |

Phones and tablets (< 1024 px): only the hero tabs, the corridor's squares and the footer logo (`#footer-stack .fc-lg svg`). They wander in the lower part of the screen (62–88% of its height) so they stay off the text being read.

On the cream footer paper a square loses its shadow. There is no border on the red sections (removed 14 Dec 2026).

## Motion (squares-engine.ts)
- Each frame the page position picks one scene: `logo`, `dock` or `wander`.
- **Ride-along:** on the same spot as last frame, each square moves by how far its spot moved, then the spring does the rest. In a pinned stage the spot does not move, so neither do they; when the Red Line gate pushes the page back, they follow it exactly. A new spot (another section, the next About item, the next statement word, an anchor jump) is flown to.
- **Fast (default, the first version):** wander springs k 0.010 × (1.15 / 0.9 / 1), damping 0.085, a new random target every 1.6–3.8 s (x 8–90%, y 20–76% of the screen, 22% toward the other two), separation at 2.4× size, scroll push 0.05 × scroll delta, bob ±3 px, tilt ≤ 16°. Dock spring k 0.085 × factor, damping 0.3. Logo spring k 0.16, damping 0.45.
- **Slow (dashboard option):** steady cruise (≈ 95 px/s at 1200 px wide), turn 0.011, critically damped landing (ω 0.06, ≤ 5 px/frame).
- Sizes: 14–28 px while wandering (1.4% of the width); on a spot, the spot's own size. Drawn at 32 px and scaled (transform only).
- Opacity eases to 0 in `logo` mode and while the phone menu is open.

## Interaction (added 14 Dec 2026)
**The mouse** (desktop pointers only, `(hover: hover) and (pointer: fine)`; phones are unchanged):
- While wandering, each square notices the pointer in its own way: yellow is curious and comes closer, orange is shy and backs away, green follows from a distance.
- A resting square leans away a little when the pointer comes within 70 px.
- A square can be picked up and thrown: it flies, bounces off the screen's edges (and the header), then returns to what it was doing. Only a press on a square itself is taken; the squares have an invisible catch margin (40 px at the drawn 32 px size, scaled with the square). While held it is drawn straight from the pointer event, and the throw uses the hand's speed over its last 90 ms from the events' own timestamps, so it stays right when frames drop. Hidden squares (logo mode) cannot be caught.
- A plain click on a square is passed to the section (`Dock.tap`): on the hero it turns the wall to that square's banner.

**Sections:**
- Hero: when the banner changes (`aria-pressed`), its square hops (`Dock.pulse`).
- Statement: each new word knocks the squares up before they land at its end.
- Minds: when a fin opens, the squares slip down and move to other closed fins.
- Selected work: with a project on screen, the squares take three corners of its frame (`.rl-frame`), just outside the picture; while the line moves they wait by the rail counter.
- Collaborations: they circle the red RMZ square like planets, each on its own ring, and follow it when it moves.

**Contact form:**
- Sending (the button is disabled): three loading dots beside the button.
- Sent: a 1.5 s celebration beside the button.
- A field marked invalid (`aria-invalid`): its square shakes until it is fixed.

## Rules
- Loaded only after the page loader has gone (`loaderGate.whenReleased()`), when the browser is idle; the engine is its own chunk.
- Reads only: nothing in the page is written, no section is changed. Page-wide listeners are passive; only a press on a square itself is taken. The layer is `pointer-events: none`, `aria-hidden`; a visible square is catchable with a mouse.
- The loop sleeps when the squares sit still on a still spot; a 400 ms poll and page events (scroll, resize, focus, pointer, keys, `rmz:layout`) wake it. Paused with the tab hidden; no catch-up burst (frames capped at 48 ms).
- Section offsets are cached and re-read when the page's size changes (ResizeObserver on `body`), on resize and on `rmz:layout`.
- **Reduced motion:** not mounted (and hidden by CSS). **No JS:** nothing rendered. **Dashboard off:** not mounted.

## Dashboard
Website → Header and menu → **Logo squares**: Show on the homepage (On / Off) and Speed (Fast / Slow). Older saved content without the group means On + Fast.

## Checks done (13 Dec 2026, dev server with the built-in content)
Chrome 1440 × 900 and 390 × 844, scrolled through every section: each spot found, squares on the right element, no console errors, statement squares slide to each new word's end without following the letters' animation, About column constant across items.
