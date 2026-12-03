# Admin dashboard

Custom CMS at `/admin`. Edits the homepage sections and work projects; the public site reads them from Postgres and falls back to the built-in content (`src/content/dev/*`) for anything missing or invalid.

## First-time setup (order matters)

1. `pnpm install` (new deps: zod, jose, bcryptjs, @vercel/blob)
2. `.env`: add `SESSION_SECRET` (e.g. `openssl rand -base64 48`) and `BLOB_READ_WRITE_TOKEN` (Vercel, Storage, Blob). See `.env.example`.
3. `pnpm db:migrate` applies `20261119160000_admin_cms` and regenerates the Prisma client. It DROPS the old starter tables (Category, Project, ProjectImage); they held no content.
4. `pnpm admin:create you@example.com "a password of 12+ chars" "Your Name"`
5. `pnpm dev`, open `/admin/login`, then Overview → **Import built-in content** (and Projects → **Import the demo projects**) once.

## How it works

- **Sections** (`SiteSection` table): `draft` and `published` JSON per section, validated by `src/content/schemas.ts` (each schema is type-checked against `src/content/types.ts`). Save draft = admin preview only; Publish = live (`updateTag("content")`).
- **Preview**: `/admin/preview` renders the real homepage with draft content (admin session required), shown in an iframe next to each editor.
- **Projects** (`Project` table): `draft` / `published`; display order = table order; the `01…` number is assigned automatically. An empty table = the site shows the built-in demo projects.
- **Media**: files upload from the browser straight to Vercel Blob (`/api/media/upload` only issues tokens to signed-in admins) and are listed in the library. Image fields also accept a `/media/…` path or any https URL.
- **Adding a section editor**: add the schema (`schemas.ts`), register it in `src/lib/content/sections.ts` and `src/lib/admin/section-meta.ts`, describe its form in `src/components/admin/form/section-specs.ts`, and read it in `src/lib/content/homepage.ts`.

## Security notes

- **Every admin page, server action and route handler checks the session itself** (`requireAdmin()` at the top of each page, `requireAdminAction()` in each action and route). A layout check alone is not enough: Next.js renders pages separately, and a page without its own check can leak data. When you add an admin page, call `requireAdmin()` first.
- `src/proxy.ts` is a first gate: it verifies the signed session token (not just that a cookie exists) and sends everyone else to the login page. It does not replace the checks above.
- Session: signed JWT (HS256), httpOnly, sameSite=lax, secure in production, 7 days; deleted users lose access immediately. Logging out clears the cookie but does not cancel a copied one (it expires after 7 days).
- Login: no account lockout (so nobody can lock the team out). After 10 wrong passwords from one IP address that address waits a minute. This counter is per server, so it is a speed bump, not a wall: also add a rate-limit rule for `/admin/login` in the Vercel dashboard.
- Saving a section or project is refused if someone else saved it after you opened it ("Someone else changed this…"); reload and redo your edit. Nothing is overwritten silently.
- Unsaved changes: closing the tab, reloading, or clicking a link inside the dashboard asks first. The browser Back button is not guarded.
- Uploads: signed-in admins only, file names limited to `media/<safe characters>`, images up to 10 MB and videos up to 100 MB, only files from our own Vercel Blob store can be added to the library, and a file that is still used in a section or project cannot be deleted.
- Headers: `/admin` cannot be shown inside other sites, is never cached, and the whole site sends `nosniff`, a referrer policy and HSTS.
- Link fields accept only `#`, `/path`, `https://`, `mailto:`, `tel:`.

## Database and hosting notes

- Environment variables the app needs (set them in Vercel for Production and Preview): `DATABASE_URL`, `SESSION_SECRET` (32+ random characters), `BLOB_READ_WRITE_TOKEN` (added automatically when a Blob store is connected). Never commit them.
- Neon: the running site should use the **pooled** connection string (host contains `-pooler`). Run `pnpm db:migrate` with the **direct** connection string. The app keeps at most 5 connections per server and gives up after 8 seconds instead of hanging.
- If the database is unreachable the public site still builds and shows the built-in content; the admin shows an error.
- The Prisma client is generated on install (`postinstall`), so a fresh install or build does not need a database connection.
- The `20261119160000_admin_cms` migration drops the three starter tables `Category`, `Project` and `ProjectImage` (the repo never inserted data into them) and keeps `AdminUser` and `ContactMessage`. Before running it on any database that has not had it yet, check those three are empty: `SELECT (SELECT count(*) FROM "Project") AS projects, (SELECT count(*) FROM "ProjectImage") AS images, (SELECT count(*) FROM "Category") AS categories;` (all three should be 0). Do not edit the migration after it has been applied anywhere.
- `neon-init.sql` is the old starter schema. Do not run it; migrations are the source of truth.

## Fixed by the design (not editable in v1)

Minds = 8 columns, Services lens = the 7 taxonomy services (names editable, ids fixed), hero = 3 banners. Layout and animation stay in code.

## Studio manager interface

- Sidebar: Overview, Website, Projects, Media, Messages (unread badge). Under Website the sections appear as a sub-list with status dots (green published, amber unpublished changes, red needs fixing, grey original content), so any section is one click away. Account menu (view site, sign out) at the bottom; tablet and mobile use a top bar with a menu.
- Overview: a "Needs attention" list (unpublished sections, broken content, unread messages, draft projects, text/media still to supply), the website sections with status and last edit, recent projects, recent messages, and a merged "Recently edited" list.
- Website (`/admin/website`): one dense row per section in homepage order (thumbnail only when the section really has an image, status, what is still to supply, last saved and by whom). Each section opens `/admin/website/<section>`; old `/admin/homepage/...` addresses redirect. Section order is fixed on purpose (the scroll animations depend on it).
- Section editor: form first. Picture-heavy sections show the live preview beside the form; word-list sections (statement, service names) default to a roomy full-width form. Either can be toggled. Previous/next section links at the bottom.
- Every editor shares one action bar: Save Draft, Preview, Publish Changes, a status pill, the last saved time, and a "⋯" menu for Discard and Reset (with confirmation). Saving never publishes. Concurrency protection and the unsaved-changes warning are unchanged.
- Projects: a table with image, name, category, status, last edited (and by whom), search, status and category filters, sort (website order, recently edited, name), and drag-and-drop ordering (only in "Website order" with no filters, always with Move earlier/later in the menu). Order is saved by `reorderProjects`, which rejects a stale or incomplete list. Four-section project editor.
- Media: grid or list view, search, type filter, "unused only", sort, multi-select delete, a details panel (large preview, type, size, dimensions, description, where it is used), and "Replace this file": upload a new version and `replaceMedia` swaps every reference (draft and published sections, project bodies, image sizes) in one all-or-nothing transaction, then deletes the old file. The swap logic is `lib/admin/media-swap.ts`.
- Light theme uses admin-only tokens (`bg-paper`, `text-fg`, `bg-accent`, `text-ok/warn/bad`) at the end of `globals.css`; the public site's tokens and components are untouched.

## Private sign-in address

`/admin` and `/admin/login` answer **404** to anyone without a valid session. The sign-in page lives at `/enter/<ADMIN_ENTRY>`, where `ADMIN_ENTRY` is a long random value in `.env` (set the same value in Vercel for Production and Preview).
In production, with `ADMIN_ENTRY` unset, nobody can reach the sign-in page. In local development an unset value keeps the plain `/admin/login`.
This is an extra layer: the password, the sign-in throttle and the per-page session checks are unchanged. If a session expires, `/admin` shows 404 until you open the private address again (bookmark it).

## Project page layout and live preview

Each project stores an optional `layout` in its `body` (JSON, no migration): an ordered list of `{ id, show }` for the page blocks in `src/lib/work-layout.ts`
(facts, main image, brief, idea, execution pictures, category showcase, image strip, outcome, credits). No `layout` = the original page, unchanged.
Hidden blocks are left off the public page but keep their content; numbered headings (01, 02…) count only the shown blocks.
The top (back link, name, summary) and the bottom (previous/next, contact) are fixed.

**Picture gallery and frames.** The `gallery` block holds any number of extra pictures (`body.gallery`, up to 60), shown in order, each in its own shape (wide ones: one across the page, then two side by side; upright and square ones: three to a row, and a row of only one or two is centred). `body.frames = "picture"` (Page layout, "Picture frames") makes every frame of that project follow its picture's own shape (nothing cropped, no parallax overscan); missing = the designed shapes. Both are optional JSON in `body` (no migration).
**Film gallery.** The `films` block holds any number of extra videos (`body.films`, up to 30, each `{src, width?, height?}`), shown in order at their own shape and laid out like the picture gallery (upright reels three to a row, a short last row centred). `body.filmsAutoplay: true` (the box in that block) makes them play muted, on a loop, while on screen.
**Autoplay.** `body.video.autoplay: true` (the "Play automatically" box under the video uploader) makes the film play muted and on a loop while it is on screen and pause when scrolled away; the controls stay so visitors can turn the sound on. Visitors who ask for reduced motion get the plain player.
**Title without the summary.** When a project's top summary paragraph (`top.about`) is deleted, the title spans the whole row: one line at the usual size, or, for a name too long for that (wider than 13 em, e.g. “Damascus International Book Fair”), the usual size on balanced, wrapped lines.

**Film spots waiting for their video.** A film gallery item may hold a cover picture (`poster`) instead of, or as well as, its video (`src`): "Add cover pictures" makes one spot per picture, shown on the page at the picture's own shape with a play mark and the label "Reel · video placeholder" until its video is uploaded into that spot, after which the picture becomes the video's cover. Used for the reels projects (Safe Grow, the doctors, Royal Scent), where the slides only have reel frames.

**The idea block without its image.** When the concept image (`idea.image`) is deleted, the block's heading moves to the left column and its text takes the wide column, like the brief (used for "What we did" on the reels projects).

**Summary beside the film.** In a Content and production project whose two showcase pictures are both deleted, the summary (`body.about`) sits in the column beside the production film (showcase part `showcase.text`, edited with the same Summary field; delete the part to leave that column empty). It is set in Large text, in the middle of the film's height. In the page builder, any Text item in a block has **Text size** (Small 14px · Normal 16px · Large 18–23px · Extra large 22–32px; the large ones grow with the screen) and **Text align** (Left · Centre · Right), stored as `textSize` / `textAlign` on the cell; the row's **Align** (Top · Middle · Bottom, under Size and layout) places it against the picture or film beside it.

**Upright videos.** The showcase film keeps its own width and height when uploaded (`body.video.width/height`, optional). An upright one (taller than wide, like a 9:16 reel) is shown at its own shape in the middle of the page, with the two showcase pictures either side; a wide one keeps the 16:9 frame (or its own shape when "Fit to pictures" is on).
Deploy this code before publishing a project whose layout lists the `gallery` block: older code rejects that block id and leaves the project off the site.

The project editor shows a live preview: it sends the form's current values to a same-origin frame (`/admin/preview/project`, admin only) with `postMessage`, so the page updates as you type, saved or not. Nothing is written until you save.

## Project pages are built from blocks

Every part of a project page is a block: Title, Facts, Pictures row, Picture + text, Text, Gallery, Colours, Credits, Logo panel.
Each one can be dragged, hidden, duplicated, deleted or added anywhere (Project → Page). Only the “← All work” link at the top and the
previous / next strip at the bottom are fixed. Stored as `body.page = { v: 2, blocks: [...] }` (JSON, no migration).

- **Older projects keep their content.** A project saved before this has no `page`; the site and the editor build the same page from its
  older fields (`src/lib/work-page.ts › legacyPage`: layout, deleted parts, replaced pictures, wording, gallery, moodboard, films, colours).
  The first save in the editor writes `page`; the older fields are never removed (nothing is deleted from the database).
- **Sizes are choices, never pixels.** Rows: column spans on the 12 columns (presets or set by hand, up to 6 cells, empty cells allowed),
  frame shape (21:9 … 9:19 or each file's own), same height (cropped) or each keeps its shape, align, row position, gap, staggered cells,
  a picture under another, browser-window and phone frames. Every block: width (narrow / grid / wide / full bleed), space above
  (0 · 24 · 40 · 64 · 120; on phones 0 · 16 · 28 · 32 · 48), colour band, phones (stack / swipe / hide), motion (animated / still), heading (numbered, left or above).
  Phones also have their own settings (More tab): space above on phones (`spacePhone`; not set = the desktop choice at its phone size),
  pictures edge to edge on phones (`bleedPhone`, rows, galleries and picture + text; videos keep the margins; not set = off), and facts per row on phones
  (`phoneColumns` 1 or 2 on a facts block; not set = 2).
- **Project details** (name, category, slug, discipline, client, services, year, summary, cover picture, palette) feed the archive cards and the
  Title / Facts blocks. Facts and texts can use `{client}`, `{services}`, `{year}`, `{discipline}`, `{about}`, `{status}`.
- **Preview**: each block and picture is outlined; tags read “4.2” (block 4, picture 2), matching the editor. Clicking a picture opens its block.
- **New project → Start from**: the standard case study, a template (Brand identity, Campaign, Digital, Content and production, Video only) or
  “Copy the layout of” another project. Inside a project: “Start the page again from a template” (undoable until saved).
- Media “used in” and “Replace this file” already search the whole body, so they cover the blocks.
- Code: `src/lib/work-blocks.ts` (options, presets), `src/lib/work-page.ts` (older projects, numbering), `src/lib/work-templates.ts`,
  `src/components/work/CustomBlock.tsx` (`PageBlockView`), `work.css` (`.wk-bk`, `.wk-row`), `src/components/admin/PageBuilder.tsx`,
  `CustomBlockEditor.tsx` (`BlockEditor`), `AddBlockMenu.tsx`. `PageContent.tsx`, `PageLayoutEditor.tsx`, `PageImages.tsx`, `GalleryEditor.tsx`,
  `FilmGalleryEditor.tsx` and `part-api.ts` are no longer used by the editor.
- A row's or Picture + text's **Frame shape** applies to every picture in it (any picture's own shape is cleared); a single picture can still get its
  own shape under “Shape, frame and position”, and the editor marks it “Own shape 3:4”. A row with one picture has **Picture size** (full row, 10, 8, 6
  or 4 of 12, centred by default). In a “same height” row the first of the narrowest pictures sets the height and nothing is pushed down.
- The dashboard preview also shows empty galleries, colour strips and logo panels (a dashed note) and empty gallery spots, so they can be found and filled;
  the website leaves them off until they have content.
- Section numbers count only the numbered blocks that are shown (the older page also counted an empty Moodboard, so a few later numbers move down by one).

**Before moving projects to production:** deploy this code first. Older code does not know `page` and would ignore every change made with blocks.

## Editing one block at a time

- Only one block is open at a time: the block being edited.
- It is framed in blue in the list and in the preview, and the rest of the preview fades back.
- Click any block in the preview to edit it. Clicking a picture also jumps to its uploader on the Content tab.
- Hovering a block (in the preview or in the list) shows a dashed frame and its number and name.
- The blue bar on the edited block in the preview has Up, Down, Duplicate, Hide and Done. Esc also closes the block.
- Each block's settings are in three tabs:
  - Content: pictures, videos, words, heading.
  - Size and layout: picture size and shape, columns, heights, width, space above.
  - Colour, phones, motion: band colour, phones and tablets, animation.
- The tab stays the same when you switch blocks, so sizes are quick to compare.
- Picture tags (4.1, 4.2…) show only on the edited block's pictures.
- A block with nothing in it yet (text with no words, facts, credits, gallery or colours with no items) shows a dashed note in the preview only, so a new block can always be seen and clicked. On the website an empty block still shows nothing.
- A new block is selected at once, and the preview scrolls to it (again once the preview has grown, for a block added at the end).
- Code:
  - `ProjectLivePreview.tsx` draws the frames and the bar inside the preview frame.
  - `ProjectLivePane.tsx` carries `rmz-select` and `rmz-block-action` messages.
  - `ProjectEditor.tsx` holds the selection and runs the bar's actions (they go into undo).

## All Work page and the homepage selection

- **Website → Selected work → Projects on the homepage**: which published projects the homepage's Selected work shows, in order (project ids in the `workIntro` section's `selection`; no migration). Automatic until chosen (the first 6 published); "Remove all" keeps it empty; "Back to automatic" returns to the first 6. Unpublished or deleted choices are marked here and skipped on the site.
- **Website → Other pages → All Work page** (`allWork` section): the heading and an optional introduction of `/work`. Preview: `/admin/preview/work`. The cards, count and filters come from the published projects.
- **Project → Cover focal point**: where the cover stays in view when it is cropped (All Work on phones, Selected work cards). Saved as `coverFocus` `{ x, y }` (0–1) in the project body; not set = the centre.

## Collaborations on phones

- Phones (< 768 px) show the logos as two rows drifting in opposite directions, with the red square between them. Tablets and desktops keep the magnetic layout.
- Visitors can swipe the rows sideways; a tap on the square spins them.
- With "Hold the section" on (the default), the section fills the screen under the header when the visitor scrolls to it:
  1. It holds, and the logos keep their normal speed.
  2. The first scroll makes them faster; the page stays.
  3. The next scroll moves on to the contact form (scrolling up while it holds goes back).
- The hold only comes from the visitor's own scrolling (mouse wheel, trackpad, finger or keys); a menu link that jumps past never gets stuck on it. Reduced motion: no drift and no hold.
- Dashboard → Website → Collaborations → "On phones":
  - The two rows: drag a logo along its row or into the other one (or use its arrow buttons). "Arrange automatically" = first half of the list on top.
  - Hold on / off, the normal speed and the speed after the first scroll.
- Saved as `phone` in the section content (`rows`, `drift`, `faster`, `hold`). Content saved before this has no `phone` and uses the defaults.
- Code: `CollabRows.tsx` (phones), `Collaborations.tsx` (switches layout, magnetic field), `shared.tsx` (logos, square face), `RowsField.tsx` (the two lanes).
