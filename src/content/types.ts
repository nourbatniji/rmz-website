/**
 * Typed homepage content contract.
 *
 * The frontend consumes ONLY this shape, through `getHomepageContent()`
 * (src/lib/content/homepage.ts). Today the data comes from development content;
 * later the same function reads from Prisma/PostgreSQL (CMS) with no component changes.
 *
 * Layout, animation mechanics and design tokens stay in code — not in this contract.
 */

/** A still image reference. `null` anywhere this is allowed = media not delivered yet (placeholder shown). */
export type ImageRef = {
  src: string;
  alt: string;
  width?: number;
  height?: number;
};

/**
 * An ordered image sequence for ONE banner: consecutive frames of the same scene.
 * Either an explicit frame manifest, or a numbered URL pattern. Banners may have different lengths.
 */
/** A smaller copy of a frame list (same frames, same order), made when the frames are uploaded. */
export type SequenceSize = { width: number; frames: string[] };

export type SequenceRef =
  | {
      frames: string[];
      /** Optional smaller copies (e.g. 960 and 1600 px wide); the hero loads the smallest one that covers the screen. */
      sizes?: SequenceSize[];
    }
  | {
      /** URL pattern; `{n}` is replaced with the zero-padded frame number. */
      pattern: string;
      frameCount: number;
      /** First frame number in the file names (usually 0 or 1). */
      startAt: number;
      /** Zero-padding width of `{n}`. */
      digits: number;
    };

export type HeroBanner = {
  id: string;
  /** Two-digit label shown on the chip, e.g. "01". */
  number: string;
  label: string;
  /** Accent colour for the chip swatch (and placeholder art). */
  accent: string;
  /** Short description for assistive tech. */
  description: string;
  /** Shown immediately, and as the explicit fallback if the sequence is missing/unusable. */
  poster: ImageRef | null;
  /** `null` = no sequence yet (poster, then a labelled placeholder, is shown). */
  sequence: SequenceRef | null;
  /** Optional smaller copies of the poster (e.g. 960 and 1600 px wide), made when it is uploaded with the frames. */
  posterSizes?: { width: number; src: string; /** the poster they were made from: copies of a replaced poster are ignored */ from?: string }[];
  /**
   * Optional phone version (portrait, shown below 768 px wide instead of `poster` / `sequence`). Missing = phones use the desktop artwork.
   * A banner with a phone poster but no phone sequence shows that poster still (no frames) on phones.
   */
  mobilePoster?: ImageRef | null;
  mobileSequence?: SequenceRef | null;
  /** The headline shown with this banner: a bold cream lead line and a red italic emphasis line (e.g. "A DIFFERENT" / "perspective."). */
  phraseLead?: string;
  phraseEmphasis?: string;
};

export type HeroContent = {
  headline: { lead: string; emphasis: string };
  intro: string;
  scrollHint: string;
  /** Short description under the headline. */
  tagline?: string;
  /** Link under the description (label + target: #section, /path or https://…). */
  ctaLabel?: string;
  ctaHref?: string;
  banners: HeroBanner[];
};

export type NavItem = { label: string; href: string };

export type SiteContent = {
  brand: { name: string; logo: ImageRef | null };
  nav: NavItem[];
  /** The logo's three squares travelling through the homepage (docs/logo-squares.md). Missing in older saved content = on, fast. */
  squares?: LogoSquaresSettings;
};

/** "fast" = the lively first version (default); "slow" = the calm glide. */
export type LogoSquaresSettings = { enabled: boolean; speed: "fast" | "slow" };

/** Statement: a fixed sentence whose final word rotates. Timing/animation live in code. */
export type StatementContent = {
  /** Fixed words of the first line, e.g. ["RMZ,", "when", "expectations"]. */
  lead: string[];
  /** Fixed words before the rotating word on the second line, e.g. ["are"]. */
  connector: string[];
  /** Rotating final words, in order. */
  words: string[];
};

/**
 * The ONE shared service taxonomy (approved names and order). Every section that lists services (fins, Lens
 * selector, footer, nav, future CMS) takes names/order/ids from here; sections add their own copy and media.
 */
export type ServiceTaxonomyItem = {
  /** Stable id — never change once published; other content references it. */
  id: string;
  name: string;
};

/** One mind (team member) hanging as a column in the Minds section. Not a service. */
export type MindItem = {
  id: string;
  /** Two-digit label, e.g. "01". */
  number: string;
  /** Full name. Placeholder until approved. */
  name: string;
  /** Role / title line. Placeholder until approved. */
  role: string;
  /** Short biography shown in the open column. Placeholder until approved. */
  bio: string;
  /** "placeholder" = temporary content, never final. */
  copyStatus: "approved" | "placeholder";
  /** `null` until delivered — a labelled development placeholder is shown. */
  image: ImageRef | null;
  /** CSS object-position for the cropped portrait, e.g. "50% 25%". */
  imagePosition: string;
};

/** Upper bound only to keep a runaway list in check — the Minds design has NO fixed count (extra minds extend sideways). */
export const MINDS_MAX = 60;

/** Minds: any number of columns (0…MINDS_MAX), one open at a time. Order = array order. Beyond the approved eight, extra columns extend sideways. */
export type MindsContent = {
  /** Accessible (visually hidden) section heading. */
  label: string;
  /** Id of the column open on first render. Empty or unknown → the first column. */
  initialOpenId: string;
  items: MindItem[];
};

/**
 * Home video section ("corridor"): ONE showreel video is the surface of the front wall and both side walls.
 * Layout, perspective, scroll mapping and animation live in code; only content and media live here.
 *
 * MEDIA CONTRACT — one shared master, 2.4:1 (e.g. 3840 × 1600). All three walls are 2.4:1 planes (1680 × 700 world units),
 * so a 2.4:1 source fills every wall exactly: no crop, no stretch, no letterbox. Other ratios are centre-cropped (never stretched).
 */
export type CorridorContent = {
  kicker: string;
  /** Approach headline (visible while walking down the corridor; fades out before arrival). */
  headline: { lead: string; emphasis: string };
  /** Approach paragraph (fades out with the headline). */
  intro: string;
  /** Large headline revealed ABOVE the front video once the camera has arrived (never shown during the approach). */
  arrivalHeadline: string;
  /** Short paragraph revealed BELOW the front video at arrival. */
  arrivalDescription: string;
  /** `null` until the final showreel exists: the poster (or a labelled placeholder) is shown on all three walls, with no player controls. */
  video: { src: string } | null;
  /** Poster still, 2.4:1, used on all three walls until the video has frames. `null` = labelled development placeholder. */
  poster: ImageRef | null;
  /** Accessible description of the video (the 3D scene itself is decorative). */
  accessibleDescription: string;
};

/** Which illustrated "study" is drawn inside the lens glass for a service (layout lives in code; imagery in `LensContent.images`). */
export type LensSceneKey = "triptych" | "detail" | "fullframe" | "collage" | "devices" | "contactsheet" | "reach";
/** Image slots used by the lens scenes. `null`/missing → labelled development placeholder. */
export type LensImageKey = "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i";

/** Where one service sits in the shared world: a point on the overview image, how far to zoom in, and the service's own image. All coordinates are 0–1 of the image. */
export type LensView = {
  target: { x: number; y: number };
  /** Camera zoom on arrival, relative to the whole overview (the dedicated image must show the window of this size around the target). */
  zoom: number;
  /** Point of the dedicated image kept in view when it is cropped to a square. */
  focal: { x: number; y: number };
  image: ImageRef | null;
};

export type LensServiceItem = {
  /** References `ServiceTaxonomyItem.id`: the name and order come from the shared taxonomy. */
  serviceId: string;
  /** Focal-length chip shown beside the name, e.g. "24mm", "Macro". */
  focal: string;
  /** Short label printed on the lens ring, e.g. "24", "MACRO". */
  ringMark: string;
  /** Section-specific copy (not shared with the fins). */
  description: string;
  details: [string, string, string];
  /** Legacy (coded scenes, no longer drawn): kept in saved content for compatibility. */
  scene: LensSceneKey;
  /** Shared-world view of this service. Missing in older saved content: the built-in view is used. */
  world?: LensView;
  /** Service page URL. `null` until service pages exist: the "Explore service" link is then not rendered. */
  href: string | null;
  copyStatus: "approved" | "provisional";
};

/** Home services section ("HOME - SERVICES SECTION"): a lens whose aperture reframes the work. Layout/animation live in code. */
export type LensContent = {
  kicker: string;
  heading: { lead: string; emphasis: string };
  intro: string;
  hintDesktop: string;
  hintMobile: string;
  /** Id of the service selected on first render. */
  initialSelectedId: string;
  /** One entry per service, in taxonomy order. */
  items: LensServiceItem[];
  /** Legacy nine shared scene slots (no longer drawn): kept in saved content for compatibility. */
  images: Partial<Record<LensImageKey, ImageRef | null>>;
  /** The one overview image that represents all seven services. Missing/empty: the built-in overview is used. */
  overview?: ImageRef | null;
};

/**
 * About Us steps (stored under the `featured` section key for backward compatibility). Each step: title/navigation name, image, description.
 * `category`, `copyStatus` and `placeholderColor` are legacy values: kept in saved content, no longer shown or edited, never required.
 */
export type FeaturedWorkItem = {
  id: string;
  /** Two-digit label, e.g. "01". */
  number: string;
  /** Step heading, also its title in the step list. */
  name: string;
  /** Legacy (kicker line, no longer rendered). */
  category: string;
  description: string;
  /** Legacy (no longer rendered). */
  copyStatus: "approved" | "placeholder";
  /** Step image. `null` until delivered: a placeholder fill is shown. */
  image: ImageRef | null;
  /** CSS object-position for the cropped image. */
  imagePosition: string;
  /** Fill shown while there is no image. */
  placeholderColor: string;
};

export type FeaturedWorkContent = {
  /** Visible section label and accessible heading. */
  label: string;
  items: FeaturedWorkItem[];
};

export type HomepageContent = {
  site: SiteContent;
  hero: HeroContent;
  corridor: CorridorContent;
  statement: StatementContent;
  services: ServiceTaxonomyItem[];
  lens: LensContent;
  minds: MindsContent;
  featured: FeaturedWorkContent;
};
