/**
 * LAB ONLY — the one website project used by all four showcase prototypes (/lab/website-showcase/[a|b|c|d]).
 * Not read by the production site, the dashboard or the database.
 *
 * Project: RMZ's own website (rmz.solutions). No client website project with assets exists yet (the dev database has
 * no `dig` projects and the old site lists none), so the studio's own site stands in. It IS a real website RMZ designed
 * and built; nothing here claims client results.
 *
 * Captures: the homepage rendered from commit 9e3e37d (feat/anchor-map) with the built-in content, at 1440×900,
 * 834×1194 and 390×844, device scale 2. Same code as the live site; the captures still show the site's own demo
 * placeholders (featured work "Alpha/Gamma…", partner wordmarks) because that is what the site currently shows.
 * Recording: a 34 s scroll tour of the same build at 1440×900, encoded 1280×800 H.264.
 */

export type Breakpoint = "desktop" | "tablet" | "phone";

/** Logical (1x) size of each capture; the files carry @1x and @2x. Proportions are never changed by the prototypes. */
export const VIEWPORT: Record<Breakpoint, { w: number; h: number; label: string }> = {
  desktop: { w: 1440, h: 900, label: "Desktop · 1440" },
  tablet: { w: 834, h: 1194, label: "Tablet · 834" },
  phone: { w: 390, h: 844, label: "Phone · 390" },
};

export type SectionId = "hero" | "showreel" | "statement" | "about" | "services" | "work" | "collaborations" | "contact" | "footer";

export type Section = {
  id: SectionId;
  name: string;
  /** One factual line about what the section does (from the code, not marketing copy). */
  note: string;
};

export const SECTIONS: Section[] = [
  { id: "hero", name: "Hero", note: "Three rotating worlds. The headline opens with the image inside the type." },
  { id: "showreel", name: "Showreel corridor", note: "One reel played across three walls; scrolling walks the corridor." },
  { id: "statement", name: "Statement", note: "A fixed line whose last word keeps being rewritten." },
  { id: "about", name: "About", note: "Three steps scrubbed by scroll: who we are, how we think, what we make." },
  { id: "services", name: "Services", note: "Seven services on a lens dial, one focal length at a time." },
  { id: "work", name: "Selected work", note: "A spatial archive: projects step past on a perspective stage." },
  { id: "collaborations", name: "Collaborations", note: "Partner wordmarks on the closing cover." },
  { id: "contact", name: "Contact", note: "A short enquiry form that rises over the cover." },
  { id: "footer", name: "Footer", note: "Folded paper that opens to fill the section." },
];

export const PROJECT = {
  name: "Rebel Mind Zone",
  short: "RMZ",
  url: "https://rmz.solutions",
  host: "rmz.solutions",
  year: "2026",
  discipline: "Website · design & build",
  intro:
    "Our own studio site, designed and built in-house. One long scroll that moves from a three-world hero through a showreel corridor, a services lens and the work archive to a footer that unfolds.",
  standIn: "Stand-in project: RMZ’s own site, until a client website with assets is supplied.",
  /**
   * Explore (direction C) mounts a live iframe only when this is true. Checked 2026-12-01: rmz.solutions sends no
   * X-Frame-Options and no CSP frame-ancestors on public pages (only /admin is SAMEORIGIN).
   */
  embeddable: true,
} as const;

const BASE = "/media/lab/website-showcase";

export function shot(bp: Breakpoint, id: SectionId) {
  const v = VIEWPORT[bp];
  return { src1: `${BASE}/${bp}-${id}@1x.webp`, src2: `${BASE}/${bp}-${id}@2x.webp`, w: v.w, h: v.h };
}

export const TOUR = {
  src: `${BASE}/tour.mp4`,
  poster: `${BASE}/tour-poster.webp`,
  w: 1280,
  h: 800,
  duration: 33.8,
  /** Chapter starts (seconds) read from the recording itself. */
  chapters: [
    { id: "hero", t: 0 },
    { id: "showreel", t: 5 },
    { id: "statement", t: 8.5 },
    { id: "about", t: 13 },
    { id: "services", t: 17 },
    { id: "work", t: 22 },
    { id: "collaborations", t: 26 },
    { id: "contact", t: 28 },
    { id: "footer", t: 31 },
  ] as { id: SectionId; t: number }[],
};

export const sectionName = (id: SectionId) => SECTIONS.find((s) => s.id === id)?.name ?? id;
export const pad2 = (n: number) => String(n).padStart(2, "0");
