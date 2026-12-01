# Website — Viewport Machine (project presentation)

Approved prototype B, integrated as a selectable presentation for project pages. Older projects (no `presentation` field) keep the standard page unchanged.

## Where things live
- `src/content/website-presentation.ts`: types, approved defaults, limits, sequence planning, editor warnings (client-safe, no zod).
- `src/content/schemas.ts`: `websitePresentationSchema`, plus two optional fields on `projectBodySchema` (`presentation`, `website`). Stored in `Project.body`, so there is **no migration**.
- `src/components/work/website/WebsiteViewport.tsx` + `website-viewport.css`: the renderer (machine, static presentation, inspect dialog).
- `src/components/work/ProjectCase.tsx`: draws the presentation in the main image's place. Execution, showcase and image strip are not drawn in this mode (their content is kept). Shows "Visit website ↗" under the summary for a valid http(s) address only.
- `src/components/admin/website/`: `WebsiteEditor` (address, label, sections, settings), `ShotField` (one device screenshot), `MediaPicker` (media library).
- `src/app/admin/preview/project/[id]`: admin-only saved version of any project (draft or published) with full motion.
- `src/app/admin/preview/project/[id]/live` + `DraftMotionPreview`: admin-only, full size, full motion, drawn from the editor's **unsaved** values while that project's editor is open in the same browser (BroadcastChannel); otherwise the saved version.
- `ProjectLivePane`: the editor's preview, **Still** (every stage as an inspectable plate) or **Animated** (the real page with its scroll motion, from the unsaved values, inside a true-size screen).

## Data (`body.website`)
```
presentation: "standard" | "website-viewport"      (missing = standard)
website: {
  url?: string            // Visit button only when valid http(s)
  visitLabel?: string     // empty = "Visit website"
  sections: [{ id, name, note?, hidden?, shots: { desktop?, tablet?, mobile? } }]   // ≤ 24
  settings?: { tablet, comparison, widths{desktop,tablet,mobile}, motion{transitionSvh,holdSvh,smoothingMs} }   // missing = approved defaults
}
shot: { src, alt, width?, height?, fit?: "cover"|"contain", x?: 0–100, y?: 0–100 }   // default cover, 50/0 (top of the page)
```
Approved defaults (prototype B: 110 svh per stage, ±0.3 of it still): tablet on, comparison on, widths 1440 / 834 / 390, **transition distance 44** (svh of scrolling per transition), **inspection hold 66** (svh each settled stage stays still), **smoothing 0 ms** (locked to the scroll).
Limits: desktop 1024–2560, tablet 600–1199, mobile 320–480 (desktop > tablet > mobile); transition 20–150; hold 20–150; smoothing 0–600.
The three motion values are independent: transition distance = how much scrolling a change takes; hold = how much scrolling a settled stage stays still; smoothing = only how softly the drawing follows the scroll (it never changes either distance). Track length = 100 svh + (stages − 1) × (transition + hold).

## Behaviour
- The sequence is derived from the sections: each visible section runs through the viewports that have a screenshot (tablet only when the tablet stage is on), then the comparison when it has ≥ 2 screenshots and the comparison is on. Hidden sections and sections without screenshots are left out (planned from the saved data, so the sequence never changes mid-scroll). A screenshot that fails to load keeps its stage and its frame; the frame shows a "Screenshot unavailable" plate (never a broken image, never a re-planned sequence). The dashboard lists everything that will be left out and flags addresses that don't load.
- desktop → tablet: quarter turn + scan; → mobile: calipers + scan; next section: re-render with the scan. Frames keep the viewport shape (1440×900, 834×1194, 390×844 proportions); screenshots are never distorted (object-fit with a crop position) and a mobile layout is never made by shrinking a desktop screenshot.
- Natural scrolling: a tall track with a sticky stage, passive scroll listeners, no wheel capture or scroll locking. Section chips and stage buttons scroll natively to a stage.
- Comparison, as prototype B: true relative widths, bottoms aligned (wide screens: one row up to 78 % of the bench height; phones < 768 px: the desktop across the top, tablet and mobile below). Every stage has "Inspect at actual size". The caption bar has a fixed height (annotation clamped to two lines), so the bench and its frames keep the same size through the whole sequence.
- Parity with prototype B was measured frame by frame (1440×900 and 390×844, same assets, 15 scroll positions): frame position and size match within 1 px at every point.
- Reduced motion (and a single-stage presentation): a complete static presentation (every stage plus the comparison row).
- Images mount progressively (current stage + 2 ahead), load lazily, and no layer is promoted with `will-change`.

## Dashboard
Projects → a project → **2 · Presentation**: type, website address and button label, sections (add, duplicate, hide, remove, drag or keyboard to reorder; name, annotation, desktop/tablet/mobile screenshot via upload, media library or address, alt text, fill-and-crop or show-whole, crop position), presentation settings with **Reset to approved defaults** (content untouched). "Inspect in the preview" opens one stage in the preview: in Still mode it is outlined and scrolled into view; in Animated mode (and in the full-size animated tab) the presentation jumps straight to that stage without replaying the ones before it. "Open animated preview full size" opens `/admin/preview/project/<id>/live`; "saved version" opens `/admin/preview/project/<id>`. Draft/save/publish work as for every project. Nothing is ever captured from the website automatically.
