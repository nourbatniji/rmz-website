import type { ImageRef } from "./types";
import type { WebsitePresentation } from "./website-presentation";

/**
 * Typed content contract for the Work section (archive + project pages).
 * Read ONLY through `getWorkContent()` / `getWorkProject()` (src/lib/content/work.ts).
 * Layout and motion stay in code; this holds copy, ordering and media references.
 */

export type WorkCategory = "brand" | "camp" | "dig" | "photo" | "cont";

/**
 * The project page, built entirely from blocks: every part of the page, from the title to the credits, is a block that can be
 * moved, resized, duplicated, hidden or deleted in the dashboard (src/lib/work-blocks.ts, drawn by src/components/work/CustomBlock.tsx).
 * Sizes are choices from the site's own scale (12-column spans, frame shapes, widths, spacing), never pixel values.
 * A project saved before blocks existed gets an equivalent page built from its older fields (src/lib/work-page.ts), so it looks the same.
 */
/** Frame shape, width:height. "auto" = the file's own shape (nothing cropped). */
export type BlockRatio = "21:9" | "16:9" | "16:10" | "3:2" | "4:3" | "1:1" | "4:5" | "3:4" | "9:16" | "9:19" | "auto";
/** One place in a row or gallery: a picture, a video, a paragraph, or empty columns. */
export type PageCell = {
  /** Missing = picture. */
  kind?: "image" | "video" | "text" | "empty";
  image?: ImageRef | null;
  /** `src` missing = a labelled placeholder (over its cover picture, if any) until the video is uploaded. */
  video?: { src?: string; width?: number; height?: number; poster?: string } | null;
  /** A paragraph in place of a picture. {about}, {client}… are replaced by the project's details. */
  text?: string;
  /** Size of that paragraph: s 14px · m 16px (missing = this) · l 18–23px · xl 22–32px (the larger ones grow with the screen). */
  textSize?: "s" | "m" | "l" | "xl";
  /** Where the paragraph's lines start. Missing = left. */
  textAlign?: "left" | "center" | "right";
  /** Frame shape for this cell only. Missing = the block's shape. */
  ratio?: BlockRatio;
  /** Shows the picture inside a browser window or a phone. */
  device?: "browser" | "phone";
  /** The browser window's label, or a video placeholder's label. */
  label?: string;
  /** Which part of a cropped picture stays in the frame, e.g. "50% 30%". Missing = the centre. */
  position?: string;
  /** Pushed down (120px on desktop) for a staggered row. */
  drop?: boolean;
  /** A second item under this one, in the same columns. */
  below?: PageCell;
};
export type BlockSpace = "none" | "s" | "m" | "l" | "xl";
export type BlockBase = {
  /** "b-" + 6 to 12 lower-case letters or digits. */
  id: string;
  /** Left off the page, kept in the dashboard. */
  hidden?: boolean;
  /** narrow = 8 of the 12 columns, centred · container = the page grid · wide = nearly edge to edge · full = edge to edge. Missing = container. */
  width?: "narrow" | "container" | "wide" | "full";
  /** Space above: none 0 · s 24 · m 40 · l 64 · xl 120 (phones: 0 · 16 · 28 · 32 · 48). Missing = xl. */
  space?: BlockSpace;
  /** Space above on phones and tablets (< 1024px), the same steps at their phone sizes. Missing = follows `space`. */
  spacePhone?: BlockSpace;
  /** Phones and tablets: the block's pictures run to the screen edges (videos and text keep the page margins). Missing = off. */
  bleedPhone?: boolean;
  /** A band of colour behind the block. Missing = the page's black. */
  background?: "none" | "cream" | "red" | "yellow";
  /** Phones and tablets (< 1024px). stack = one under the other (missing = this) · swipe = side by side, swiped · hide = left off. */
  mobile?: "stack" | "swipe" | "hide";
  /** "none" = no scroll animation. */
  motion?: "auto" | "none";
  heading?: string;
  /** The heading takes the next section number (01 —, 02 —…). */
  numbered?: boolean;
  /** side = heading in the left columns, content in the wide column · above = heading over the content. */
  headingPlace?: "side" | "above";
  /** Space between a heading above and the content: s = 24px, m = 32px. Missing = m. */
  headingGap?: "s" | "m";
};
/** The words a text block can hold; any of them may be empty. */
export type TextParts = {
  /** One big display line; its last word is set in the italic accent. */
  display?: string;
  /** Large light text (paragraphs separated by an empty line). */
  lead?: string;
  /** Body text (paragraphs separated by an empty line). */
  body?: string;
  /** A numbered list. */
  items?: string[];
  /** A small note under everything. */
  note?: string;
};
export type PageBlock = BlockBase &
  (
    | { type: "title"; tag?: string; showNumber?: boolean; showDiscipline?: boolean; /** Missing = the project's summary. */ summary?: string; summaryPlace?: "beside" | "below" | "none" }
    | { type: "facts"; items: { label: string; value: string; accent?: boolean }[]; /** Column span of each fact, e.g. "3-4-2-3". */ columns?: string; /** Facts per row on phones and tablets. Missing = 2. */ phoneColumns?: 1 | 2 }
    | {
        type: "row";
        /** Column span of each cell, e.g. "8-4" (at most 12 in all). */
        columns: string;
        ratio: BlockRatio;
        /** same = one height for the row (wider frames are cropped to it) · own = each frame keeps its shape · fit = one height with nothing cropped: on desktop each picture's width follows its shape (the columns only set the row's total width). Missing = same. */
        heights?: "same" | "own" | "fit";
        align?: "start" | "center" | "end";
        /** Where a row narrower than 12 columns sits. */
        justify?: "start" | "center" | "end";
        gap?: "none" | "tight" | "normal";
        autoplay?: boolean;
        caption?: string;
        cells: PageCell[];
      }
    | (TextParts & { type: "split"; cell?: PageCell | null; side?: "left" | "right"; /** Columns for the picture, 3–8. */ span?: number; ratio: BlockRatio; align?: "start" | "center" | "end" })
    | (TextParts & { type: "text" })
    | { type: "gallery"; items: PageCell[]; /** editorial = wide ones across or in pairs, upright ones in threes · "2" / "3" / "4" = that many to a row. */ arrange?: "editorial" | "2" | "3" | "4"; autoplay?: boolean; caption?: string }
    | { type: "colours"; items: { name: string; hex: string }[] }
    | { type: "credits"; items: { role: string; name: string | null }[]; columns?: 1 | 2 | 3 }
    | { type: "brand"; panel?: boolean; swatches?: boolean; top?: string; /** Missing = the project name. */ title?: string; bottom?: string }
    /** "Website — Viewport Machine": screenshots per section at desktop / tablet / mobile, played as one scroll sequence (src/content/website-presentation.ts). */
    | (WebsitePresentation & { type: "website" })
  );
export type PageBlockType = PageBlock["type"];
export type ProjectPage = { v: 2; blocks: PageBlock[] };

export type WorkProject = {
  /** The project's database id (stable across renames). Missing on the built-in demo projects. */
  id?: string;
  slug: string;
  /** Two-digit label, e.g. "01". */
  number: string;
  name: string;
  category: WorkCategory;
  /** Human label for the category, e.g. "Brand identity". */
  discipline: string;
  year: string;
  /** `null` = client name not supplied yet (placeholder shown). */
  client: string | null;
  /** Four colours (ground, deep, signal, ink) driving the placeholder art and the brand swatches. */
  palette: [string, string, string, string];
  /** Hero image. `null` = not delivered yet (labelled placeholder art is shown). */
  image: ImageRef | null;
  /** Which point of the cover stays in view wherever it is cropped (0–1 of the picture: x → right, y → down). Missing = the centre. */
  coverFocus?: { x: number; y: number };
  /** Picture for the next-project card only (the card at the end of the previous project's page). Missing / null = the cover (`image`). The All Work page and the homepage always use the cover. */
  nextImage?: ImageRef | null;
  about: string;
  services: string;
  brief: string;
  idea: string;
  keys: string[];
  deliverables: string[];
  /** Credit roles; `name: null` = not supplied yet. */
  credits: { role: string; name: string | null }[];
  /** `placeholder` = demo copy, shown as such. */
  copyStatus: "placeholder" | "approved";
  /** Page blocks shown/hidden and their order (see src/lib/work-layout.ts). Missing = the original page. */
  layout?: { id: string; show: boolean }[];
  /** Ids of single images / paragraphs deleted from the page (see `elementsOf` in src/lib/work-layout.ts). */
  hidden?: string[];
  /** Real pictures that replace the demo art, keyed by element id (e.g. "idea.image"). */
  images?: Record<string, ImageRef>;
  /** The showcase film of campaign / content projects, with its own size when known (an upright video is shown at its shape); `autoplay` = plays muted, on a loop, while on screen. Missing = placeholder. */
  video?: { src: string; width?: number; height?: number; autoplay?: boolean } | null;
  /** Replacements for the page's fixed wording, by id (see `fixedTextsOf` in src/lib/work-layout.ts). */
  texts?: Record<string, string>;
  /** Picture frames: missing or "fixed" = the page's designed shapes (pictures are cropped to fit); "picture" = every frame takes its picture's own shape, so nothing is cropped. */
  frames?: "fixed" | "picture";
  /** Extra pictures for the "Picture gallery" block, in page order, each shown in its own shape. */
  gallery?: ImageRef[];
  /** Pictures for the "Moodboard" block (shown under a Moodboard heading), in page order, each in its own shape. Missing or empty = the block is left off the page. */
  moodboard?: ImageRef[];
  /** Extra videos for the "Film gallery" block, in page order, each with its own size when known. */
  films?: { src?: string; poster?: string; width?: number; height?: number }[];
  /** The film gallery's videos play muted, on a loop, while on screen. */
  filmsAutoplay?: boolean;
  /** Colours for the "Colours" block: a name and a hex each, in page order. Missing or empty = the block is left off the page. */
  colours?: { name: string; hex: string }[];
  /** The page as blocks. Missing = built from the older fields above (src/lib/work-page.ts), so older projects look the same. */
  page?: ProjectPage;
};

export type WorkContent = {
  label: string;
  headingLead: string;
  headingEmphasis: string;
  intro: string;
  categories: { id: "all" | WorkCategory; label: string }[];
  emptyTitle: string;
  emptyBody: string;
  contact: { label: string; href: string };
  /**
   * The Red Line's last stop, after the last project: small label, heading (first part + italic part) and a line in which {count} becomes the
   * number of published projects. Missing (saved before these existed) = the built-in words (src/lib/content/sections.ts); "" = none.
   */
  closingLabel?: string;
  closingLead?: string;
  closingEmphasis?: string;
  closingText?: string;
  /**
   * Homepage Selected work: the projects it shows, in order, by project id. Missing or null = not chosen yet (the first six published projects);
   * an empty list = none. Ids of projects that were deleted or unpublished are skipped (src/lib/work-selection.ts).
   */
  selection?: string[] | null;
  projects: WorkProject[];
};

/** The All Work page (/work): its heading and optional introduction. The cards are the published projects themselves. */
export type AllWorkContent = {
  /** The small red label above the heading (e.g. "Work · Index"). Missing (content saved before it existed) = the default; empty = none. */
  label?: string;
  headingLead: string;
  headingEmphasis: string;
  /** Optional; empty = no introduction. */
  intro: string;
};
