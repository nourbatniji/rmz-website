import type { BlockRatio, BlockSpace, PageBlock, PageBlockType, PageCell, WorkProject } from "@/content/work-types";

/**
 * The project page's blocks: the choices the dashboard offers (spans, shapes, widths, spacing…), the blocks it can add, and small helpers
 * shared by the public page, the dashboard editor and its live preview. Pure and client-safe.
 * Every size here is a choice from the site's own scale, never a pixel value, so a page can look completely different and still sit on the grid.
 */

export const isPageBlockId = (v: unknown): v is string => typeof v === "string" && /^b-[a-z0-9]{6,12}$/.test(v);

/** A fresh block id that is not in `taken`. */
export function newBlockId(taken: Iterable<string> = []): string {
  const used = new Set(taken);
  const abc = "abcdefghijklmnopqrstuvwxyz0123456789";
  for (;;) {
    let s = "";
    for (let i = 0; i < 8; i++) s += abc[Math.floor(Math.random() * abc.length)];
    if (!used.has(`b-${s}`)) return `b-${s}`;
  }
}

export const RATIOS: { value: BlockRatio; label: string; hint: string }[] = [
  { value: "21:9", label: "21:9", hint: "Banner" },
  { value: "16:9", label: "16:9", hint: "Film" },
  { value: "16:10", label: "16:10", hint: "Screen" },
  { value: "3:2", label: "3:2", hint: "Photo" },
  { value: "4:3", label: "4:3", hint: "Classic" },
  { value: "1:1", label: "1:1", hint: "Square" },
  { value: "4:5", label: "4:5", hint: "Post" },
  { value: "3:4", label: "3:4", hint: "Upright" },
  { value: "9:16", label: "9:16", hint: "Story / reel" },
  { value: "9:19", label: "9:19", hint: "Phone screen" },
  { value: "auto", label: "Own shape", hint: "Each file at its own shape, nothing cropped" },
];
/** "4:5" → 0.8 (width / height). "auto" or anything unknown → null. */
export function ratioNumber(r: unknown): number | null {
  if (typeof r !== "string" || r === "auto" || !RATIOS.some((x) => x.value === r)) return null;
  const [w, h] = r.split(":").map(Number);
  return w / h;
}

export const COLUMN_PRESETS: { value: string; hint: string }[] = [
  { value: "12", hint: "One across" },
  { value: "6-6", hint: "A pair" },
  { value: "8-4", hint: "Big + small" },
  { value: "4-8", hint: "Small + big" },
  { value: "7-5", hint: "Off-centre" },
  { value: "5-7", hint: "Off-centre" },
  { value: "4-4-4", hint: "Three" },
  { value: "3-3-3-3", hint: "Four" },
  { value: "2-2-2-2-2-2", hint: "Six" },
];
/** "8-4" → [8, 4]. Spans are 1–12 and add up to 12 at most; anything else → one column across. */
export function spansOf(columns: unknown): number[] {
  if (typeof columns !== "string" || !/^\d{1,2}(-\d{1,2}){0,5}$/.test(columns)) return [12];
  const s = columns.split("-").map(Number);
  return s.every((n) => n >= 1 && n <= 12) && s.reduce((a, b) => a + b, 0) <= 12 ? s : [12];
}
/** The first grid column of each cell, for a row of `spans` placed at the start, centre or end of the 12 columns. */
export function startsOf(spans: number[], justify: "start" | "center" | "end" = "start"): number[] {
  const used = spans.reduce((a, b) => a + b, 0);
  let at = 1 + (justify === "center" ? Math.floor((12 - used) / 2) : justify === "end" ? 12 - used : 0);
  return spans.map((s) => {
    const start = at;
    at += s;
    return start;
  });
}

export const WIDTHS: { value: NonNullable<PageBlock["width"]>; label: string; hint: string }[] = [
  { value: "narrow", label: "Narrow", hint: "8 of the 12 columns, centred" },
  { value: "container", label: "Grid", hint: "The page grid" },
  { value: "wide", label: "Wide", hint: "Nearly edge to edge" },
  { value: "full", label: "Full bleed", hint: "Edge to edge" },
];
export const SPACES: { value: BlockSpace; label: string; hint: string }[] = [
  { value: "none", label: "None", hint: "Touches the block above" },
  { value: "s", label: "S", hint: "24px (16 on phones)" },
  { value: "m", label: "M", hint: "40px (28 on phones)" },
  { value: "l", label: "L", hint: "64px (32 on phones)" },
  { value: "xl", label: "XL", hint: "120px (48 on phones): a new section" },
];
/** Space above on phones and tablets: "auto" follows the desktop choice (at its phone size). */
export const PHONE_SPACES: { value: BlockSpace | "auto"; label: string; hint: string }[] = [
  { value: "auto", label: "Same as desktop", hint: "The desktop choice, at its phone size" },
  { value: "none", label: "None", hint: "Touches the block above" },
  { value: "s", label: "S", hint: "16px" },
  { value: "m", label: "M", hint: "28px" },
  { value: "l", label: "L", hint: "32px" },
  { value: "xl", label: "XL", hint: "48px" },
];
export const BACKGROUNDS: { value: NonNullable<PageBlock["background"]>; label: string; swatch: string }[] = [
  { value: "none", label: "Page (black)", swatch: "#0F0F0E" },
  { value: "cream", label: "Cream", swatch: "#F3E8CC" },
  { value: "red", label: "Red", swatch: "#D52518" },
  { value: "yellow", label: "Yellow", swatch: "#FFCA26" },
];

export const cellKind = (c: PageCell | null | undefined): NonNullable<PageCell["kind"]> => c?.kind ?? (c?.video ? "video" : typeof c?.text === "string" ? "text" : "image");
/** The frame shape of a cell (width / height), or null when it has none (text, empty). "auto" = the file's own size. */
export function cellRatio(c: PageCell, fallback: BlockRatio): number | null {
  const k = cellKind(c);
  if (k === "text" || k === "empty") return null;
  const r = c.ratio ?? fallback;
  const fixed = ratioNumber(r);
  if (fixed) return fixed;
  const f = k === "video" ? c.video : c.image;
  if (f?.width && f?.height) return f.width / f.height;
  return k === "video" ? 16 / 9 : 4 / 3;
}

/** The same cell without its own frame shape (and the one under it), so the block's shape applies to it. */
export function withoutOwnShape(c: PageCell): PageCell {
  const { ratio: _r, below, ...rest } = c;
  void _r;
  return below ? { ...rest, below: withoutOwnShape(below) } : rest;
}

/** {client}, {year}… in a text → the project's details. */
export function fillTokens(s: string, p: Pick<WorkProject, "name" | "client" | "services" | "year" | "discipline" | "about" | "copyStatus">): string {
  const values: Record<string, string> = {
    name: p.name,
    client: p.client ?? "[Client name pending]",
    services: p.services,
    year: p.year,
    discipline: p.discipline,
    about: p.about,
    status: p.copyStatus === "placeholder" ? "Demo project · placeholder copy" : "Published",
  };
  return s.replace(/\{(name|client|services|year|discipline|about|status)\}/g, (_, k: string) => values[k] ?? "");
}
export const TOKENS_HELP = "{client}, {services}, {year}, {discipline}, {about} and {status} show the project's details.";

export const BLOCK_TYPES: Record<PageBlockType, { label: string; about: string }> = {
  title: { label: "Title", about: "The project name, the small line above it and the summary." },
  facts: { label: "Facts", about: "Client, services, year… in columns." },
  row: { label: "Pictures row", about: "Pictures, videos or text side by side on the 12 columns." },
  split: { label: "Picture + text", about: "One picture or video beside a heading and text." },
  text: { label: "Text", about: "A heading with a big line, paragraphs, a list and a note." },
  gallery: { label: "Gallery", about: "Any number of pictures or videos, laid out for you." },
  colours: { label: "Colours", about: "Colour panels with name, HEX and RGB." },
  credits: { label: "Credits", about: "Who did what." },
  brand: { label: "Logo panel", about: "A cream panel with the name, beside the palette swatches." },
  website: { label: "Website — Viewport Machine", about: "Each section's desktop, tablet and mobile screenshots, played as one scroll sequence, with a Visit button." },
};

const firstWords = (s: string | undefined, n = 6) => (s ?? "").trim().split(/\s+/).slice(0, n).join(" ");
/** A short name for a block in the dashboard. */
export function blockTitle(b: PageBlock): string {
  const base = BLOCK_TYPES[b.type]?.label ?? "Block";
  if (b.heading?.trim()) return `${base} · ${b.heading.trim()}`;
  if (b.type === "row") return `${base} · ${spansOf(b.columns).join(" / ")} · ${RATIOS.find((r) => r.value === b.ratio)?.label ?? b.ratio}`;
  if (b.type === "gallery") return `${base} · ${b.items.length} item${b.items.length === 1 ? "" : "s"}`;
  if (b.type === "website") return `${base} · ${b.sections.length} section${b.sections.length === 1 ? "" : "s"}`;
  if (b.type === "text" || b.type === "split") {
    const w = firstWords(b.display || b.lead || b.body);
    return w ? `${base} · ${w}…` : base;
  }
  return base;
}

/** A block before it gets its id (Omit applied to each kind of block). */
type NewBlock = PageBlock extends unknown ? (PageBlock extends infer B ? (B extends PageBlock ? Omit<B, "id"> : never) : never) : never;
const row = (columns: string, ratio: BlockRatio, more: Partial<Extract<PageBlock, { type: "row" }>> = {}): NewBlock => ({ type: "row", columns, ratio, cells: [], space: "s", ...more }) as NewBlock;

/** What "Add a block" offers, grouped. Each one is only a starting point: every size can be changed afterwards. */
export const BLOCK_PRESETS: { id: string; group: string; label: string; about: string; make: () => NewBlock }[] = [
  { id: "title", group: "Top", label: "Title", about: "Name, small line, summary", make: () => ({ type: "title", space: "s", summaryPlace: "beside" }) as NewBlock },
  { id: "facts", group: "Top", label: "Facts", about: "Client · Services · Year · Status", make: () => ({ type: "facts", space: "m", columns: "3-4-2-3", items: [{ label: "Client", value: "{client}" }, { label: "Services", value: "{services}" }, { label: "Year", value: "{year}" }, { label: "Status", value: "{status}", accent: true }] }) as NewBlock },
  { id: "hero", group: "Pictures", label: "Big picture", about: "One across, 21:9", make: () => row("12", "21:9", { space: "m" }) },
  { id: "wide", group: "Pictures", label: "Edge to edge", about: "Full bleed, 16:9", make: () => row("12", "16:9", { width: "full" }) },
  { id: "pair", group: "Pictures", label: "Two pictures", about: "6 / 6, 3:2", make: () => row("6-6", "3:2") },
  { id: "feature", group: "Pictures", label: "Big + small", about: "8 / 4, 4:5", make: () => row("8-4", "4:5") },
  { id: "stagger", group: "Pictures", label: "Staggered pair", about: "7 + 4, the second one lower", make: () => row("7-1-4", "4:3", { heights: "own", cells: [{ ratio: "4:3" }, { kind: "empty" }, { ratio: "3:4", drop: true }] }) },
  { id: "trio", group: "Pictures", label: "Three pictures", about: "4 / 4 / 4, square", make: () => row("4-4-4", "1:1") },
  { id: "posts", group: "Pictures", label: "Four posts", about: "3 / 3 / 3 / 3, 4:5, swipe on phones", make: () => row("3-3-3-3", "4:5", { gap: "tight", mobile: "swipe" }) },
  { id: "reels", group: "Pictures", label: "Three reels", about: "Videos, 9:16, swipe on phones", make: () => row("4-4-4", "9:16", { autoplay: true, mobile: "swipe", cells: [{ kind: "video" }, { kind: "video" }, { kind: "video" }] }) },
  { id: "video", group: "Pictures", label: "One video", about: "At its own shape", make: () => row("12", "auto", { width: "wide", cells: [{ kind: "video" }] }) },
  { id: "screens", group: "Pictures", label: "Screens", about: "Browser window + phone", make: () => row("8-4", "16:10", { heights: "own", align: "end", cells: [{ device: "browser", ratio: "16:10", label: "Website · desktop" }, { device: "phone", ratio: "9:19" }] }) },
  { id: "gallery", group: "Pictures", label: "Gallery", about: "Many pictures, laid out for you", make: () => ({ type: "gallery", items: [], arrange: "editorial", space: "s" }) as NewBlock },
  { id: "website", group: "Website", label: "Website — Viewport Machine", about: "Desktop → tablet → mobile → side by side, per section, from your screenshots", make: () => ({ type: "website", space: "m", url: "", visitLabel: "", sections: [] }) as NewBlock },
  { id: "split", group: "Text", label: "Picture + text", about: "4:5 picture beside a heading and text", make: () => ({ type: "split", cell: { kind: "image" }, side: "left", span: 5, ratio: "4:5", heading: "", numbered: true, display: "", items: [] }) as NewBlock },
  { id: "section", group: "Text", label: "Section", about: "Numbered heading + large text", make: () => ({ type: "text", heading: "", numbered: true, headingPlace: "side", lead: "" }) as NewBlock },
  { id: "statement", group: "Text", label: "Statement", about: "One big line, last word in italic", make: () => ({ type: "text", headingPlace: "side", display: "" }) as NewBlock },
  { id: "list", group: "Text", label: "List", about: "Heading + numbered list", make: () => ({ type: "text", heading: "", numbered: true, headingPlace: "side", items: [] }) as NewBlock },
  { id: "brand", group: "Brand", label: "Logo panel", about: "Name on cream + palette swatches", make: () => ({ type: "brand", panel: true, swatches: true, top: "Logo system", bottom: "" }) as NewBlock },
  { id: "colours", group: "Brand", label: "Colours", about: "Panels with HEX and RGB", make: () => ({ type: "colours", heading: "Colours", headingPlace: "side", items: [] }) as NewBlock },
  { id: "credits", group: "End", label: "Credits", about: "Role and name, two columns", make: () => ({ type: "credits", heading: "Credits", numbered: true, headingPlace: "side", items: [], columns: 2 }) as NewBlock },
];

/** A preset → a new block with a fresh id. */
export function makeBlock(presetId: string, taken: Iterable<string>): PageBlock | null {
  const p = BLOCK_PRESETS.find((x) => x.id === presetId);
  return p ? ({ ...p.make(), id: newBlockId(taken) } as PageBlock) : null;
}

/** The same block without its pictures, videos and words (sizes kept): used to copy a layout into a new project. */
export function emptied(b: PageBlock, id: string): PageBlock {
  const cell = (c: PageCell): PageCell => ({ ...(c.kind ? { kind: c.kind } : {}), ...(c.ratio ? { ratio: c.ratio } : {}), ...(c.device ? { device: c.device } : {}), ...(c.drop ? { drop: true } : {}), ...(c.textSize ? { textSize: c.textSize } : {}), ...(c.textAlign ? { textAlign: c.textAlign } : {}), ...(c.below ? { below: cell(c.below) } : {}) });
  const base = { ...b, id };
  switch (base.type) {
    case "row":
      return { ...base, cells: base.cells.map(cell), caption: undefined };
    case "split":
      return { ...base, cell: base.cell ? cell(base.cell) : base.cell, display: base.display ? "" : undefined, lead: base.lead ? "" : undefined, body: base.body ? "" : undefined, items: base.items?.length ? [] : undefined, note: undefined };
    case "text":
      return { ...base, display: base.display ? "" : undefined, lead: base.lead ? "" : undefined, body: base.body ? "" : undefined, items: base.items?.length ? [] : undefined, note: undefined };
    case "gallery":
      return { ...base, items: [], caption: undefined };
    case "colours":
    case "credits":
      return { ...base, items: [] };
    case "website":
      // The layout (settings) is kept; the address and every screenshot are left out.
      return { ...base, url: "", sections: [] };
    default:
      return base;
  }
}
