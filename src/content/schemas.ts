import { z } from "zod";
import { MINDS_MAX } from "./types";
import type {
  CorridorContent,
  FeaturedWorkContent,
  HeroContent,
  ImageRef,
  LensContent,
  MindsContent,
  SequenceRef,
  SiteContent,
  StatementContent,
} from "./types";
import type { AllWorkContent, PageBlock, PageCell, ProjectPage, WorkContent, WorkProject } from "./work-types";
import type { ContactContent, FooterContent } from "./closing-types";
import type { CareersContent } from "./careers-types";
import { MAGNET_SCALE, PARTNER_SCALE, PHONE_SPEED, type CollaborationsContent } from "./collab-types";
import { WORLD_ZOOM } from "./lens-world-defaults";
import { MOTION_LIMITS, safeWebsiteUrl, SECTION_LIMIT, WIDTH_LIMITS, type WebsitePresentation } from "./website-presentation";

/**
 * Zod schemas for everything the dashboard can edit. Each one is annotated with the hand-written contract type
 * (src/content/types.ts, work-types.ts), so TypeScript fails the build if a schema and its contract drift apart.
 * The same schemas validate the forms (server actions) and the database read path.
 */

const text = z.string().trim();
const required = (what: string) => text.min(1, `${what} is required`);

/** Internal link: #anchor, /path, https://, mailto: or tel:. Blocks javascript: and data: URLs. */
export const linkSchema = z
  .string()
  .trim()
  .min(1, "Link is required")
  .refine((v) => /^(#|\/(?!\/)|https?:\/\/|mailto:|tel:)/i.test(v), "Use #anchor, /path, https://…, or mailto:");

/** Media URL: a site path (/media/…) or an https URL (uploaded file). */
const mediaUrl = z
  .string()
  .trim()
  .min(1, "File is required")
  .refine((v) => /^(\/(?!\/)|https:\/\/)/i.test(v), "Use /media/… or an https:// URL");

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #FFCA26");
const objectPosition = z.string().regex(/^\d{1,3}% \d{1,3}%$/, "Use two percentages, e.g. 50% 30%");

export const imageRefSchema: z.ZodType<ImageRef> = z.object({
  src: mediaUrl,
  alt: z.string(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

export const sequenceRefSchema: z.ZodType<SequenceRef> = z.union([
  z.object({
    frames: z.array(mediaUrl).min(1, "Add at least one frame"),
    sizes: z.array(z.object({ width: z.number().int().positive(), frames: z.array(mediaUrl).min(1) })).optional(),
  }),
  z.object({
    pattern: z.string().refine((v) => v.includes("{n}"), "Pattern must contain {n}"),
    frameCount: z.number().int().positive(),
    startAt: z.number().int().min(0),
    digits: z.number().int().min(1).max(8),
  }),
]);

const headline = z.object({ lead: text, emphasis: text });

export const siteSchema: z.ZodType<SiteContent> = z.object({
  brand: z.object({ name: required("Brand name"), logo: imageRefSchema.nullable() }),
  nav: z.array(z.object({ label: required("Label"), href: linkSchema })).min(1).max(6),
  squares: z.object({ enabled: z.boolean(), speed: z.enum(["fast", "slow"]) }).optional(),
});

export const heroSchema: z.ZodType<HeroContent> = z.object({
  headline,
  intro: required("Intro"),
  scrollHint: text,
  tagline: text.optional(),
  ctaLabel: text.optional(),
  ctaHref: linkSchema.optional(),
  banners: z
    .array(
      z.object({
        id: required("Id"),
        number: required("Number"),
        label: required("Label"),
        accent: color,
        description: required("Description"),
        poster: imageRefSchema.nullable(),
        sequence: sequenceRefSchema.nullable(),
        posterSizes: z.array(z.object({ width: z.number().int().positive(), src: mediaUrl, from: z.string().optional() })).optional(),
        mobilePoster: imageRefSchema.nullable().optional(),
        mobileSequence: sequenceRefSchema.nullable().optional(),
        phraseLead: text.optional(),
        phraseEmphasis: text.optional(),
      }),
    )
    .min(1)
    .max(6),
});

export const corridorSchema: z.ZodType<CorridorContent> = z.object({
  kicker: text,
  headline,
  intro: text,
  arrivalHeadline: text,
  arrivalDescription: text,
  video: z.object({ src: mediaUrl }).nullable(),
  poster: imageRefSchema.nullable(),
  accessibleDescription: required("Accessible description"),
});

export const statementSchema: z.ZodType<StatementContent> = z.object({
  lead: z.array(required("Word")).min(1),
  connector: z.array(required("Word")),
  words: z.array(required("Word")).min(2, "Add at least two rotating words").max(10),
});

export const servicesSchema = z.object({
  items: z.array(z.object({ id: required("Id"), name: required("Name") })).min(1),
});

const unit = z.number().min(0, "Between 0 and 1").max(1, "Between 0 and 1");
const lensViewSchema = z.object({
  target: z.object({ x: unit, y: unit }),
  zoom: z.number().min(WORLD_ZOOM.min, `At least ${WORLD_ZOOM.min}×`).max(WORLD_ZOOM.max, `At most ${WORLD_ZOOM.max}×`),
  focal: z.object({ x: unit, y: unit }),
  image: imageRefSchema.nullable(),
});

export const lensSchema: z.ZodType<LensContent> = z.object({
  kicker: text,
  heading: headline,
  intro: text,
  hintDesktop: text,
  hintMobile: text,
  initialSelectedId: required("Initial service"),
  items: z
    .array(
      z.object({
        serviceId: required("Service"),
        focal: required("Focal label"),
        ringMark: required("Ring mark"),
        description: required("Description"),
        details: z.tuple([required("Detail"), required("Detail"), required("Detail")]),
        scene: z.enum(["triptych", "detail", "fullframe", "collage", "devices", "contactsheet", "reach"]).default("detail"), // legacy, hidden
        world: lensViewSchema.optional(),
        href: linkSchema.nullable(),
        copyStatus: z.enum(["approved", "provisional"]),
      }),
    )
    .min(1),
  images: z.partialRecord(z.enum(["a", "b", "c", "d", "e", "f", "g", "h", "i"]), imageRefSchema.nullable()).default({}), // legacy, hidden
  overview: imageRefSchema.nullable().optional(),
});

export const mindsSchema: z.ZodType<MindsContent> = z.object({
  label: required("Label"),
  /** Empty or an id no longer in the list → the first member opens. */
  initialOpenId: text,
  items: z
    .array(
      z.object({
        id: required("Id"),
        number: required("Number"),
        name: required("Name"),
        role: required("Role"),
        bio: required("Biography"),
        copyStatus: z.enum(["approved", "placeholder"]),
        image: imageRefSchema.nullable(),
        imagePosition: objectPosition,
      }),
    )
    .max(MINDS_MAX, `At most ${MINDS_MAX} members`)
    .superRefine((items, ctx) => {
      const seen = new Set<string>();
      items.forEach((it, i) => {
        if (seen.has(it.id)) ctx.addIssue({ code: "custom", path: [i, "id"], message: `Two members share the id "${it.id}". Remove one and add it again.` });
        seen.add(it.id);
      });
    }),
});

export const featuredSchema: z.ZodType<FeaturedWorkContent> = z.object({
  label: required("Label"),
  items: z
    .array(
      z.object({
        id: required("Id"),
        number: required("Number"),
        name: required("Name"),
        // Legacy fields (no longer shown or edited): kept when present, never required.
        category: z.string().default(""),
        description: required("Description"),
        copyStatus: z.enum(["approved", "placeholder"]).default("approved"),
        image: imageRefSchema.nullable(),
        imagePosition: objectPosition,
        placeholderColor: color.default("#F86015"),
      }),
    )
    .min(3, "Add at least 3 steps")
    .max(12),
});

export const workIntroSchema = z.object({
  label: text,
  headingLead: text,
  headingEmphasis: text,
  intro: text,
  categories: z.array(z.object({ id: z.enum(["all", "brand", "camp", "dig", "photo", "cont"]), label: required("Label") })).min(1),
  emptyTitle: text,
  emptyBody: text,
  contact: z.object({ label: required("Label"), href: linkSchema }),
  /** The Red Line's last stop (after the last project). Missing = the built-in words; "" = none. */
  closingLabel: text.optional(),
  closingLead: text.optional(),
  closingEmphasis: text.optional(),
  closingText: text.optional(),
  /** Homepage Selected work, by project id, in order. Missing / null = the first six published projects; [] = none. */
  selection: z
    .array(z.string().trim().min(1).max(64))
    .max(50, "Choose at most 50 projects")
    .refine((l) => new Set(l).size === l.length, "A project is chosen twice")
    .nullable()
    .optional(),
});
// Compile-time check: the schema output must satisfy the contract (minus projects).
type _WorkIntro = Omit<WorkContent, "projects">;
const _workIntroCheck: z.ZodType<_WorkIntro> = workIntroSchema;
void _workIntroCheck;

/** The All Work page (/work): heading and optional introduction. */
export const allWorkSchema: z.ZodType<AllWorkContent> = z.object({
  label: text.max(60, "Keep the small label under 60 characters").optional(),
  headingLead: required("Heading"),
  headingEmphasis: text,
  intro: text.max(600, "Keep the introduction under 600 characters"),
});

/** The project page as blocks (see PageBlock in work-types.ts). Every size is a choice from a fixed list; spans add up to 12 at most. */
const blockRatio = z.enum(["21:9", "16:9", "16:10", "3:2", "4:3", "1:1", "4:5", "3:4", "9:16", "9:19", "auto"]);
const spans = z
  .string()
  .regex(/^\d{1,2}(-\d{1,2}){0,5}$/, "Use column spans like 8-4")
  .refine((v) => {
    const s = v.split("-").map(Number);
    return s.every((n) => n >= 1 && n <= 12) && s.reduce((a, b) => a + b, 0) <= 12;
  }, "The columns must add up to 12 or less");
const cellSchema: z.ZodType<PageCell> = z.lazy(() =>
  z.object({
    kind: z.enum(["image", "video", "text", "empty"]).optional(),
    image: imageRefSchema.nullable().optional(),
    video: z.object({ src: mediaUrl.optional(), width: z.number().int().positive().optional(), height: z.number().int().positive().optional(), poster: mediaUrl.optional() }).nullable().optional(),
    text: text.max(4000).optional(),
    textSize: z.enum(["s", "m", "l", "xl"]).optional(),
    textAlign: z.enum(["left", "center", "right"]).optional(),
    ratio: blockRatio.optional(),
    device: z.enum(["browser", "phone"]).optional(),
    label: text.max(600).optional(),
    position: objectPosition.optional(),
    drop: z.boolean().optional(),
    below: cellSchema.optional(),
  }),
);
/** "Website — Viewport Machine" (src/content/website-presentation.ts). Used by the "website" page block. */
const percent = z.number().min(0, "Between 0 and 100").max(100, "Between 0 and 100");
const websiteShotSchema = z.object({
  src: mediaUrl,
  alt: z.string().trim().max(300, "Keep the alt text under 300 characters"),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  fit: z.enum(["cover", "contain"]).optional(),
  x: percent.optional(),
  y: percent.optional(),
});
const intIn = (what: string, [lo, hi]: readonly [number, number]) => z.number({ error: `${what}: enter a number` }).int(`${what}: whole numbers only`).min(lo, `${what}: at least ${lo}`).max(hi, `${what}: at most ${hi}`);
const websiteFields = {
  url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || safeWebsiteUrl(v) !== null, "Use a full address such as https://example.com")
    .optional(),
  visitLabel: z.string().trim().max(40, "Keep the button label under 40 characters").optional(),
  sections: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]{1,40}$/, "Invalid section id"),
        name: required("Section name").max(80, "Keep the name under 80 characters"),
        note: z.string().trim().max(240, "Keep the annotation under 240 characters").optional(),
        hidden: z.boolean().optional(),
        shots: z.object({ desktop: websiteShotSchema.nullable().optional(), tablet: websiteShotSchema.nullable().optional(), mobile: websiteShotSchema.nullable().optional() }),
      }),
    )
    .max(SECTION_LIMIT, `At most ${SECTION_LIMIT} sections`)
    .refine((l) => new Set(l.map((s) => s.id)).size === l.length, "Each section needs a unique id"),
  settings: z
    .object({
      tablet: z.boolean(),
      comparison: z.boolean(),
      widths: z
        .object({ desktop: intIn("Desktop width", WIDTH_LIMITS.desktop), tablet: intIn("Tablet width", WIDTH_LIMITS.tablet), mobile: intIn("Mobile width", WIDTH_LIMITS.mobile) })
        .refine((w) => w.desktop > w.tablet && w.tablet > w.mobile, "Desktop must be wider than tablet, and tablet wider than mobile"),
      motion: z.object({
        transitionSvh: intIn("Transition distance", MOTION_LIMITS.transitionSvh),
        holdSvh: intIn("Inspection hold", MOTION_LIMITS.holdSvh),
        smoothingMs: intIn("Transition smoothing", MOTION_LIMITS.smoothingMs),
      }),
    })
    .optional(),
};
export const websitePresentationSchema: z.ZodType<WebsitePresentation> = z.object(websiteFields);

const blockBase = {
  id: z.string().regex(/^b-[a-z0-9]{6,12}$/, "Unknown block"),
  hidden: z.boolean().optional(),
  width: z.enum(["narrow", "container", "wide", "full"]).optional(),
  space: z.enum(["none", "s", "m", "l", "xl"]).optional(),
  spacePhone: z.enum(["none", "s", "m", "l", "xl"]).optional(),
  bleedPhone: z.boolean().optional(),
  background: z.enum(["none", "cream", "red", "yellow"]).optional(),
  mobile: z.enum(["stack", "swipe", "hide"]).optional(),
  motion: z.enum(["auto", "none"]).optional(),
  heading: text.max(600).optional(),
  numbered: z.boolean().optional(),
  headingPlace: z.enum(["side", "above"]).optional(),
  headingGap: z.enum(["s", "m"]).optional(),
};
const textParts = {
  display: text.max(4000).optional(),
  lead: text.max(20000).optional(),
  body: text.max(20000).optional(),
  items: z.array(text.max(2000)).max(200).optional(),
  note: text.max(600).optional(),
};
const flow = z.enum(["start", "center", "end"]).optional();
export const pageBlockSchema: z.ZodType<PageBlock> = z.discriminatedUnion("type", [
  z.object({ ...blockBase, type: z.literal("title"), tag: text.max(600).optional(), showNumber: z.boolean().optional(), showDiscipline: z.boolean().optional(), summary: text.max(4000).optional(), summaryPlace: z.enum(["beside", "below", "none"]).optional() }),
  z.object({ ...blockBase, type: z.literal("facts"), items: z.array(z.object({ label: text.max(60), value: text.max(600), accent: z.boolean().optional() })).max(12), columns: z.string().regex(/^(1[0-2]|[1-9])(-(1[0-2]|[1-9])){0,11}$/, "Use spans like 3-4-2-3").optional(), phoneColumns: z.union([z.literal(1), z.literal(2)]).optional() }),
  z.object({
    ...blockBase,
    type: z.literal("row"),
    columns: spans,
    ratio: blockRatio,
    heights: z.enum(["same", "own", "fit"]).optional(),
    align: flow,
    justify: flow,
    gap: z.enum(["none", "tight", "normal"]).optional(),
    autoplay: z.boolean().optional(),
    caption: text.max(600).optional(),
    cells: z.array(cellSchema).max(12),
  }),
  z.object({ ...blockBase, ...textParts, type: z.literal("split"), cell: cellSchema.nullable().optional(), side: z.enum(["left", "right"]).optional(), span: z.number().int().min(3).max(8).optional(), ratio: blockRatio, align: flow }),
  z.object({ ...blockBase, ...textParts, type: z.literal("text") }),
  z.object({ ...blockBase, type: z.literal("gallery"), items: z.array(cellSchema).max(80), arrange: z.enum(["editorial", "2", "3", "4"]).optional(), autoplay: z.boolean().optional(), caption: text.max(600).optional() }),
  z.object({ ...blockBase, type: z.literal("colours"), items: z.array(z.object({ name: text.max(40), hex: color })).max(12) }),
  z.object({ ...blockBase, type: z.literal("credits"), items: z.array(z.object({ role: required("Role").max(600), name: text.max(600).nullable() })).max(200), columns: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional() }),
  z.object({ ...blockBase, type: z.literal("brand"), panel: z.boolean().optional(), swatches: z.boolean().optional(), top: text.max(600).optional(), title: text.max(600).optional(), bottom: text.max(600).optional() }),
  z.object({ ...blockBase, ...websiteFields, type: z.literal("website") }),
]);
export const projectPageSchema: z.ZodType<ProjectPage> = z.object({
  v: z.literal(2),
  blocks: z
    .array(pageBlockSchema)
    .max(80, "A page can hold up to 80 blocks")
    .refine((b) => new Set(b.map((x) => x.id)).size === b.length, "Two blocks share an id"),
});

/** Everything of a WorkProject except the columns the database keeps itself (slug, name, category, number). */
export const projectBodySchema = z.object({
  discipline: required("Discipline"),
  year: required("Year"),
  client: text.nullable(),
  palette: z.tuple([color, color, color, color]),
  image: imageRefSchema.nullable(),
  /** Where the cover is held when it has to be cropped (0–1 of the picture). Missing = the centre. */
  coverFocus: z.object({ x: unit, y: unit }).optional(),
  /** Picture for the next-project card only (end of the previous project's page). Missing / null = the cover. */
  nextImage: imageRefSchema.nullable().optional(),
  about: text,
  services: text,
  brief: text,
  idea: text,
  keys: z.array(required("Key")),
  deliverables: z.array(required("Deliverable")),
  credits: z.array(z.object({ role: required("Role"), name: text.nullable() })),
  copyStatus: z.enum(["placeholder", "approved"]),
  /** Which page blocks are shown, and in what order. Missing = the original page. */
  layout: z.array(z.object({ id: z.enum(["meta", "hero", "brief", "idea", "execution", "showcase", "films", "colours", "strip", "gallery", "moodboard", "outcome", "credits"]), show: z.boolean() })).max(20).optional(),
  /** Single images / paragraphs deleted from the page, by element id. */
  hidden: z.array(z.string().regex(/^[a-z]+\.[a-z0-9]+$/)).max(60).optional(),
  /** Replacement pictures for the demo art, by element id. */
  images: z.record(z.string().regex(/^[a-z]+\.[a-z0-9]+$/), imageRefSchema).optional(),
  /** The film shown in the showcase of campaign and content projects (uploaded in the dashboard). Missing = the labelled placeholder. */
  video: z.object({ src: mediaUrl, width: z.number().int().positive().optional(), height: z.number().int().positive().optional(), autoplay: z.boolean().optional() }).nullable().optional(),
  /** Editor-written replacements for the page's fixed wording (captions, headings, labels), by id. Missing = the built-in wording. */
  texts: z.record(z.string().regex(/^[a-z]+\.[a-zA-Z0-9]+$/), z.string().max(600)).optional(),
  /** Picture frames: missing or "fixed" = the designed shapes (pictures are cropped to fit); "picture" = each frame takes its picture's own shape. */
  frames: z.enum(["fixed", "picture"]).optional(),
  /** Extra pictures for the "Picture gallery" block, in page order. */
  gallery: z.array(imageRefSchema).max(60).optional(),
  /** Pictures for the "Moodboard" block, in page order. */
  moodboard: z.array(imageRefSchema).max(30).optional(),
  /**
   * Extra videos for the "Film gallery" block, in page order, each with its own size when known; `filmsAutoplay` makes them play muted, on a loop, while on screen.
   * `poster` is an optional cover picture: shown before the video plays, or, while the video (`src`) is still missing, in its place with a play mark.
   */
  films: z
    .array(
      z
        .object({ src: mediaUrl.optional(), poster: mediaUrl.optional(), width: z.number().int().positive().optional(), height: z.number().int().positive().optional() })
        .refine((f) => !!f.src || !!f.poster, "Add a video or a cover picture"),
    )
    .max(30)
    .optional(),
  filmsAutoplay: z.boolean().optional(),
  /** Colours for the "Colours" block (name + hex), in page order. */
  colours: z.array(z.object({ name: text.max(40), hex: color })).max(8).optional(),
  /** The page as blocks. Missing = built from the fields above, so older projects look the same. */
  page: projectPageSchema.optional(),
});
export type ProjectBody = z.infer<typeof projectBodySchema>;

export const projectSlugSchema = z
  .string()
  .trim()
  .min(2, "Slug is required")
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, numbers and single dashes only");

export const projectCategorySchema = z.enum(["brand", "camp", "dig", "photo", "cont"]);

export function toWorkProject(
  row: { id?: string; slug: string; name: string; category: string; body: unknown },
  number: string,
): WorkProject | null {
  const body = projectBodySchema.safeParse(row.body);
  const category = projectCategorySchema.safeParse(row.category);
  if (!body.success || !category.success) return null;
  return { ...(row.id ? { id: row.id } : {}), slug: row.slug, number, name: row.name, category: category.data, ...body.data };
}

/** Collaborations (magnetic logos). Optional/nullable fields are filled by defaults so older saved content keeps working. */
const wordmarkIds = ["northwind", "halo", "orbital", "kiln", "tideworks", "mango", "papermoon", "atlas", "fable", "solstice", "brick", "ninelines"] as const;
const optionalLink = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), linkSchema.nullable());
export const collaborationsSchema: z.ZodType<CollaborationsContent> = z.object({
  visible: z.boolean(),
  label: required("Label"),
  headingLead: text,
  headingEmphasis: text,
  magnet: z.object({
    label: required("Accessible label"),
    artwork: imageRefSchema.nullable(),
    background: color,
    artworkColor: color,
    tint: z.boolean(),
    artworkScale: z.number().min(MAGNET_SCALE.min, `At least ${MAGNET_SCALE.min}%`).max(MAGNET_SCALE.max, `At most ${MAGNET_SCALE.max}%`),
  }),
  partners: z
    .array(
      z.object({
        id: required("Id"),
        name: required("Name"),
        alt: text,
        logo: imageRefSchema.nullable(),
        mark: z.enum(wordmarkIds).nullable(),
        href: optionalLink,
        visible: z.boolean(),
        scale: z.number().min(PARTNER_SCALE.min, `At least ${PARTNER_SCALE.min}%`).max(PARTNER_SCALE.max, `At most ${PARTNER_SCALE.max}%`),
      }),
    )
    .max(60, "At most 60 entries")
    .refine((l) => new Set(l.map((p) => p.id)).size === l.length, "Each entry needs a unique id"),
  phone: z
    .object({
      rows: z.object({ top: z.array(z.string().max(80)).max(60), bottom: z.array(z.string().max(80)).max(60) }).nullable(),
      drift: z.number().min(PHONE_SPEED.drift.min, `At least ${PHONE_SPEED.drift.min}`).max(PHONE_SPEED.drift.max, `At most ${PHONE_SPEED.drift.max}`),
      faster: z.number().min(PHONE_SPEED.faster.min, `At least ${PHONE_SPEED.faster.min}`).max(PHONE_SPEED.faster.max, `At most ${PHONE_SPEED.faster.max}`),
      hold: z.boolean(),
    })
    .optional(),
}) as z.ZodType<CollaborationsContent>;

/** Contact form section: the words around the form. */
export const contactSchema: z.ZodType<ContactContent> = z.object({
  kicker: required("Small label"),
  headingLead: required("Heading"),
  headingEmphasis: text,
  nameLabel: required("Name label"),
  nameHint: text,
  emailLabel: required("Email label"),
  emailHint: text,
  emailError: text,
  companyLabel: required("Company label"),
  companyOptional: text,
  messageLabel: required("Message label"),
  messageHint: text,
  buttonLabel: required("Button text"),
  sendingLabel: required("Sending text"),
  sentLabel: required("Thank-you text"),
  mailPrefix: text,
  email: required("Email address").refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email address"),
});

/** Footer (closing sequence). Every field is rendered by the footer; `placeholderNote` may be empty (then nothing is shown). */
const timeZone = z.string().trim().min(1, "Time zone is required").refine((v) => {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: v });
    return true;
  } catch {
    return false;
  }
}, "Use an IANA time zone such as Africa/Cairo");
const footerLink = z.object({ label: required("Label"), href: linkSchema });
export const footerSchema: z.ZodType<FooterContent> = z.object({
  label: required("Label"),
  place: required("Place"),
  timeZone,
  headlineLines: z.tuple([text, text]),
  headlineEmphasis: text,
  cta: z.object({ top: required("Top word"), bottom: required("Bottom word"), href: linkSchema }),
  email: z.string().trim().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter an email address"),
  studio: z.object({ heading: required("Heading"), body: text }),
  explore: z.object({ heading: required("Heading"), links: z.array(footerLink).max(10) }),
  services: z.object({ heading: required("Heading"), items: z.array(required("Item")).max(12) }),
  elsewhere: z.object({ heading: required("Heading"), links: z.array(z.object({ label: required("Label"), href: z.union([z.literal(""), linkSchema]) })).max(10) }),
  copyright: text,
  placeholderNote: text,
  toTop: required("Back-to-top text"),
  careersLink: text.max(40).optional(),
});

/** Careers page (/careers), its job pages (/careers/[id]) and the application forms. Job ids are the addresses, so they must be unique. */
/** "Senior Art Director" → "senior-art-director": the address is tidied rather than refused. */
const toAddress = (v: unknown) =>
  typeof v === "string"
    ? v
        .trim()
        .toLowerCase()
        .replace(/&/g, " and ")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
    : v;
const jobIdText = z
  .string()
  .trim()
  .min(1, "Address is required")
  .max(80, "At most 80 characters")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lower-case letters, digits and single hyphens, e.g. senior-art-director")
  .refine((v) => v !== "apply", "\"apply\" is reserved: choose another address");
const jobId = z.preprocess(toAddress, jobIdText);
/** A list of lines; a line left empty (just added with "+ Add") is skipped instead of blocking the draft. */
const lines = (what: string, max: number) =>
  z.preprocess((v) => (Array.isArray(v) ? v.filter((x) => !(typeof x === "string" && x.trim() === "")) : v), z.array(required(what).max(400)).max(max));
export const careersSchema: z.ZodType<CareersContent> = z.object({
  label: text.max(80),
  headingLead: required("Heading").max(60),
  headingEmphasis: text.max(60),
  intro: text.max(600),
  positionsHeading: required("Heading").max(60),
  jobs: z
    .array(
      z.object({
        id: jobId,
        visible: z.boolean(),
        title: required("Job title").max(120),
        discipline: required("Discipline").max(60),
        location: required("Location").max(80),
        type: required("Employment type").max(40),
        workplace: text.max(40),
        posted: text.max(40),
        summary: text.max(400),
        role: text.max(2000),
        responsibilities: lines("Line", 12),
        requirements: lines("Line", 12),
        niceToHave: lines("Line", 8),
      }),
    )
    .max(30)
    .superRefine((jobs, ctx) => {
      const seen = new Set<string>();
      jobs.forEach((j, i) => {
        if (seen.has(j.id)) ctx.addIssue({ code: "custom", path: [i, "id"], message: "Two roles have this address: each needs its own" });
        seen.add(j.id);
      });
    }),
  noRoles: z
    .object({
      intro: text.max(600),
      showStatus: z.boolean().optional(),
      status: text.max(200),
      label: text.max(80),
      headingLead: required("Heading").max(60),
      headingEmphasis: text.max(60),
      body: text.max(600),
    })
    .optional(),
  open: z.object({
    label: text.max(80),
    headingLead: required("Heading").max(60),
    headingEmphasis: text.max(60),
    body: text.max(600),
    checklist: lines("Line", 5),
    button: required("Button text").max(40),
  }),
  offer: lines("Line", 10),
  process: z.array(z.object({ title: required("Step name").max(60), body: text.max(240) })).max(6),
  email: z.string().trim().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter an email address"),
});
