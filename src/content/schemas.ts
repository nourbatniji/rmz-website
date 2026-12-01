import { z } from "zod";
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
import type { WorkContent, WorkProject } from "./work-types";
import type { ContactContent, FooterContent } from "./closing-types";
import { MAGNET_SCALE, PARTNER_SCALE, type CollaborationsContent } from "./collab-types";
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
  z.object({ frames: z.array(mediaUrl).min(1, "Add at least one frame") }),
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
  initialOpenId: required("Open column"),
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
    .length(8, "The Minds design has exactly 8 columns"),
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
  categories: z.array(z.object({ id: z.enum(["all", "brand", "camp", "dig", "cont"]), label: required("Label") })).min(1),
  emptyTitle: text,
  emptyBody: text,
  contact: z.object({ label: required("Label"), href: linkSchema }),
});
// Compile-time check: the schema output must satisfy the contract (minus projects).
type _WorkIntro = Omit<WorkContent, "projects">;
const _workIntroCheck: z.ZodType<_WorkIntro> = workIntroSchema;
void _workIntroCheck;

/** "Website — Viewport Machine" (src/content/website-presentation.ts). Every field is optional so older projects keep validating. */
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
export const websitePresentationSchema: z.ZodType<WebsitePresentation> = z.object({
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
});

/** Everything of a WorkProject except the columns the database keeps itself (slug, name, category, number). */
export const projectBodySchema = z.object({
  discipline: required("Discipline"),
  year: required("Year"),
  client: text.nullable(),
  palette: z.tuple([color, color, color, color]),
  image: imageRefSchema.nullable(),
  about: text,
  services: text,
  brief: text,
  idea: text,
  keys: z.array(required("Key")),
  deliverables: z.array(required("Deliverable")),
  credits: z.array(z.object({ role: required("Role"), name: text.nullable() })),
  copyStatus: z.enum(["placeholder", "approved"]),
  /** Which page blocks are shown, and in what order. Missing = the original page. */
  layout: z.array(z.object({ id: z.enum(["meta", "hero", "brief", "idea", "execution", "showcase", "strip", "outcome", "credits"]), show: z.boolean() })).max(20).optional(),
  /** Single images / paragraphs deleted from the page, by element id. */
  hidden: z.array(z.string().regex(/^[a-z]+\.[a-z0-9]+$/)).max(60).optional(),
  /** Replacement pictures for the demo art, by element id. */
  images: z.record(z.string().regex(/^[a-z]+\.[a-z0-9]+$/), imageRefSchema).optional(),
  /** The film shown in the showcase of campaign and content projects (uploaded in the dashboard). Missing = the labelled placeholder. */
  video: z.object({ src: mediaUrl }).nullable().optional(),
  /** Editor-written replacements for the page's fixed wording (captions, headings, labels), by id. Missing = the built-in wording. */
  texts: z.record(z.string().regex(/^[a-z]+\.[a-zA-Z0-9]+$/), z.string().max(600)).optional(),
  /** How the page presents the work. Missing = "standard" (the original page). */
  presentation: z.enum(["standard", "website-viewport"]).optional(),
  /** Content of the "Website — Viewport Machine" presentation. Kept when switching back to standard, so nothing is lost. */
  website: websitePresentationSchema.optional(),
});
export type ProjectBody = z.infer<typeof projectBodySchema>;

export const projectSlugSchema = z
  .string()
  .trim()
  .min(2, "Slug is required")
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, numbers and single dashes only");

export const projectCategorySchema = z.enum(["brand", "camp", "dig", "cont"]);

export function toWorkProject(
  row: { slug: string; name: string; category: string; body: unknown },
  number: string,
): WorkProject | null {
  const body = projectBodySchema.safeParse(row.body);
  const category = projectCategorySchema.safeParse(row.category);
  if (!body.success || !category.success) return null;
  return { slug: row.slug, number, name: row.name, category: category.data, ...body.data };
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
});
