/** Client-safe metadata about the editable homepage sections (no server imports). */
export const SECTION_KEYS = ["site", "hero", "corridor", "statement", "featured", "services", "lens", "minds", "workIntro", "collaborations", "contact", "footer", "allWork", "careers"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export function isSectionKey(v: string): v is SectionKey {
  return (SECTION_KEYS as readonly string[]).includes(v);
}

export type SectionMeta = {
  label: string;
  /** Short line shown on the overview and above the form. */
  about: string;
  /** Anchor the live preview scrolls to. */
  anchor: string;
  /** page = a homepage section · site = shared by every page · other = another page of the site. */
  group: "page" | "site" | "other";
  /** The draft preview of a section that is not on the homepage (default: the homepage preview). */
  preview?: string;
};

export const SECTION_META: Record<SectionKey, SectionMeta> = {
  site: { label: "Header and menu", about: "Brand name, logo, the links in the top menu and the logo squares.", anchor: "top", group: "site" },
  hero: { label: "Top banner", about: "The three banners: each one's headline, selector label and artwork, plus the shared tagline and link.", anchor: "top", group: "page" },
  corridor: { label: "Showreel video", about: "The big showreel video, its cover image and the words around it.", anchor: "showreel", group: "page" },
  statement: { label: "Statement", about: "The one-sentence statement and the words that rotate in it.", anchor: "statement", group: "page" },
  featured: { label: "About", about: "The scroll-linked About steps: an image, a title and a short text for each step.", anchor: "about", group: "page" },
  services: { label: "Service names", about: "The names of the services the studio offers.", anchor: "services", group: "page" },
  lens: { label: "Services showcase", about: "The lens: one overview image for all seven services and, for each service, a target on it, a zoom and its own image, plus its description and labels.", anchor: "services", group: "page" },
  minds: { label: "Team", about: "Team members: add, remove and reorder; names, roles, short bios and portraits.", anchor: "minds", group: "page" },
  collaborations: { label: "Collaborations", about: "The partner logos around the red RMZ square: add, hide, resize and reorder logos, set the square's artwork, and arrange the two drifting rows on phones.", anchor: "collaborations", group: "page" },
  contact: { label: "Contact form", about: "The words around the contact form: heading, field labels and hints, the button and the email address next to it.", anchor: "contact", group: "page" },
  footer: { label: "Footer", about: "The closing footer: headline, big contact link, email, studio text, link lists, social links and small print.", anchor: "footer", group: "page" },
  workIntro: { label: "Selected work", about: "The homepage's Selected work (the red line): which published projects it shows and in what order, its heading and intro, the closing line after the last project, and the filter names used on All Work.", anchor: "work", group: "page" },
  allWork: { label: "All Work page", about: "The page at /work that lists every published project: its heading and an optional introduction. The cards come from Projects.", anchor: "top", group: "other", preview: "/admin/preview/work" },
  careers: { label: "Careers page", about: "The page at /careers: its heading and introduction, the open roles (each with its own page at /careers/<address>), the open-applications invitation, what you offer and how you hire. Applications arrive in Messages.", anchor: "top", group: "other", preview: "/admin/preview/careers" },
};

/** Sidebar order for the "Homepage" group (page order). */
export const PAGE_ORDER: SectionKey[] = ["hero", "corridor", "statement", "featured", "services", "lens", "minds", "workIntro", "collaborations", "contact", "footer"];

/** Pages other than the homepage, after the homepage sections. */
export const OTHER_PAGES: SectionKey[] = ["allWork", "careers"];

/** Every editable section in dashboard order: the shared header, the homepage top to bottom, then the other pages. */
export const EDITOR_ORDER: SectionKey[] = ["site", ...PAGE_ORDER, ...OTHER_PAGES];
