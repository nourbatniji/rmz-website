# Lab — website-project showcase (A/B/C/D)

Prototype only. Four ways to present a **website** project on the project-detail page.
Routes: `/lab/website-showcase/a` · `/b` · `/c` · `/d`. The index (`/lab/website-showcase`) opens A, and every page has an A/B/C/D switch.
Not linked from the site, `noindex`, no database reads. The production `/work/[slug]` page, the dashboard, schemas and data are untouched.

## Files (all new)
- `src/app/(site)/lab/website-showcase/` — index redirect + `a|b|c|d/page.tsx`
- `src/components/lab/website-showcase/` — `project.ts` (the one project + capture map), `directions.ts`, `primitives.tsx` (Shot, Inspect dialog, scroll-track progress, Visit, lab switch/notes), one component per direction, `showcase.css` (scoped under `.ws`)
- `public/media/lab/website-showcase/` — 27 captures × @1x/@2x WebP, `tour.mp4` (0.8 MB), `tour-poster.webp`

## Project used for all four
RMZ’s own site (rmz.solutions). The dev DB has no `dig` projects and the old site lists none, so this is a **stand-in**, labelled on every page. Captures are the homepage at commit `9e3e37d` with built-in content at 1440×900, 834×1194 and 390×844 (@2x). The recording is a 34 s scripted scroll at 1440×900. The captures still show the site’s own demo placeholders (featured work, partner wordmarks).

## Directions
| | Signature | Needs |
|---|---|---|
| **A · The Fold** | The site as one leporello strip with fixed alternating creases. Each section unfolds flat and front-facing (pure 2D, sharp), holds, then folds away. | One capture per section at desktop + phone |
| **B · The Viewport Machine** | Desktop turns a quarter (landscape → portrait) and a red scan redraws it as the real tablet layout. Calipers close to 390 and the scan redraws the phone layout. Then side by side at true relative widths. | The same sections at 3 widths |
| **C · The Live Exhibit** | Watch (chaptered recording) ↔ Explore (one live iframe, mounted only while open). A red iris opens from the toggle and holds as a “going live” card until the site loads, then a second iris reveals it. | Recording + poster; site must allow framing (rmz.solutions does: no XFO / frame-ancestors on public pages, checked 2026-12-01) |
| **D · The Rebel Cut** | Full-width views arrive as a diagonal sliver with slipped halves that lock and lose their seam before mid-screen (interrupt → reframe → resolve). Details are 1:1 crops; comparisons sit at true relative widths. | Desktop + phone captures, a few crop boxes |

All four use native scrolling only (sticky tracks, passive listeners), honour `prefers-reduced-motion` (A: flat strip, B: discrete states, C: no autoplay / instant switch, D: no motion), and have a 390 px composition. “Inspect at actual size” opens the @2x capture at its logical size.

## Gaps
- A client website project with real captures, a recording and approved copy.
- Phone screen recording (C’s Watch shows the desktop tour on phones).
- Tablet captures are at 834; the tablet layout is not separately design-approved.
