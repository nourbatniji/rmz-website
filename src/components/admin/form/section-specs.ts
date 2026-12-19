import { COPY_STATUS_FULL, type Field, type Obj } from "./spec";
import { MINDS_MAX } from "@/content/types";
import type { SectionKey } from "@/lib/admin/section-meta";
import { CALIBRATION_OVERVIEW, CALIBRATION_VIEWS, FALLBACK_VIEW, WORLD_ZOOM } from "@/content/lens-world-defaults";
import { DEFAULT_SELECTION_COUNT } from "@/lib/work-selection";
import { PHONE_DEFAULTS, PHONE_SPEED } from "@/content/collab-types";
import { DEFAULT_NO_ROLES } from "@/content/dev/careers";

const cs = (values: string[]) => COPY_STATUS_FULL.filter((o) => values.includes(o.value));

const headline = (label = "Headline"): Field => ({
  kind: "group",
  name: "headline",
  label,
  fields: [
    { kind: "text", name: "lead", label: "First line" },
    { kind: "text", name: "emphasis", label: "Italic yellow line", help: "Shown in the italic accent style." },
  ],
});

const str = (o: Obj, k: string, fallback: string) => (typeof o[k] === "string" && o[k] ? (o[k] as string) : fallback);

/** Form layout for every editable section. Layout, animation and design tokens stay in code. */
export const SECTION_FIELDS: Record<SectionKey, Field[]> = {
  site: [
    {
      kind: "group",
      name: "brand",
      label: "Brand",
      fields: [
        { kind: "text", name: "name", label: "Brand name" },
        { kind: "image", name: "logo", label: "Logo", help: "SVG preferred. Without a logo the header shows the name as text." },
      ],
    },
    {
      kind: "list",
      name: "nav",
      label: "Header links",
      help: "The link named Contact (or, if there is none, the last one) is shown as the button on the right of the header; the others sit in the centre and in the menu.",
      min: 1,
      max: 6,
      title: (it) => str(it, "label", "Link"),
      blank: () => ({ label: "New link", href: "#" }),
      item: [
        { kind: "text", name: "label", label: "Label" },
        { kind: "text", name: "href", label: "Link", help: "#services for a section, /path for a page, https://… for another site." },
      ],
    },
    {
      kind: "group",
      name: "squares",
      label: "Logo squares",
      help: "The logo's three squares travel through the homepage: they come out from under the header logo, wander between sections and land on a spot in each one. Visitors who ask for reduced motion never see them.",
      fallback: () => ({ enabled: true, speed: "fast" }),
      fields: [
        { kind: "toggle", name: "enabled", label: "Show on the homepage", onLabel: "On", offLabel: "Off" },
        {
          kind: "select",
          name: "speed",
          label: "Speed",
          options: [
            { value: "fast", label: "Fast (lively, the first version)" },
            { value: "slow", label: "Slow (a calm glide)" },
          ],
        },
      ],
    },
  ],
  // Hero: only what HeroThreeWorlds actually renders. Not shown (kept untouched in the saved content): `headline` (old fallback if a banner has no headline pair), `intro` and `scrollHint`
  // (no longer displayed), and each banner's `number` (only used by the empty-artwork placeholder).
  hero: [
    {
      kind: "group",
      label: "Shared by all banners",
      help: "Appears inside the picture, under the headline of whichever banner is showing.",
      fields: [
        { kind: "text", name: "tagline", label: "Tagline (under the headline)", multiline: true, rows: 2 },
        { kind: "text", name: "ctaLabel", label: "Link text", help: "The link under the tagline." },
        { kind: "text", name: "ctaHref", label: "Link target", help: "#work for a section, /path for a page, https://… for another site." },
      ],
    },
    {
      kind: "list",
      name: "banners",
      label: "Banners (in homepage order)",
      help: "Banner 1 is the first one visitors see. Its poster is also the picture inside the word of the opening animation. Open a banner to see it in the preview.",
      fixed: true,
      fixedOrder: true,
      min: 1,
      thumb: (it) => (it.poster && typeof (it.poster as Obj).src === "string" ? ((it.poster as Obj).src as string) : null),
      title: (it, i) => `Banner ${i + 1} · ${str(it, "phraseEmphasis", str(it, "label", "Banner"))}`,
      item: [
        {
          kind: "group",
          label: "Headline",
          fields: [
            { kind: "text", name: "phraseLead", label: "First line (bold, cream)", help: "e.g. A DIFFERENT" },
            { kind: "text", name: "phraseEmphasis", label: "Second line (red italic)", help: "e.g. perspective." },
          ],
        },
        {
          kind: "group",
          label: "Selector",
          fields: [
            { kind: "text", name: "label", label: "Selector label", help: "The word at the bottom-left that switches to this banner, e.g. Identity." },
            { kind: "color", name: "accent", label: "Selector underline colour" },
          ],
        },
        {
          kind: "group",
          label: "Artwork",
          fields: [
            { kind: "image", name: "poster", label: "Poster (first frame)", help: "Shown immediately and as the fallback. For banner 1 it is also the image inside the opening animation." },
            { kind: "sequence", name: "sequence", label: "Image sequence", help: "The frames that play as the page scrolls (forwards and in reverse)." },
          ],
        },
        {
          kind: "group",
          label: "Mobile artwork (phones, portrait)",
          help: "Optional. Used instead of the desktop artwork on phones (screens under 768 px wide). Leave empty to keep the desktop artwork on phones. If you add only a poster, phones show that still picture without the scroll frames.",
          fields: [
            { kind: "image", name: "mobilePoster", label: "Mobile poster (first frame, portrait)", help: "Portrait picture (about 9:16), e.g. 1080 × 1920 or 720 × 1276 WebP. Shown immediately on phones." },
            { kind: "sequence", name: "mobileSequence", label: "Mobile image sequence (portrait)", help: "The portrait frames that play as the page scrolls on phones (forwards and in reverse). Select all frames at once; WebP, about 720 px wide. The frame count may differ from the desktop sequence." },
          ],
        },
        { kind: "text", name: "description", label: "Description for screen readers", multiline: true, rows: 2, help: "Not visible. Describe what the artwork shows." },
      ],
    },
    headline("Fallback headline (not normally shown)"),
    { kind: "text", name: "intro", label: "Intro paragraph (not shown on the page)", multiline: true, rows: 3, help: "Kept for the content record; the Top banner no longer displays it." },
    { kind: "text", name: "scrollHint", label: "Scroll hint (not shown on the page)", help: "Kept for the content record; the Top banner no longer displays it." },
  ],
  corridor: [
    { kind: "text", name: "kicker", label: "Kicker" },
    headline("Approach headline"),
    { kind: "text", name: "intro", label: "Approach paragraph", multiline: true, rows: 3 },
    { kind: "text", name: "arrivalHeadline", label: "Arrival headline", help: "Shown above the video once the walk ends." },
    { kind: "text", name: "arrivalDescription", label: "Arrival paragraph", multiline: true, rows: 3 },
    { kind: "video", name: "video", label: "Showreel video", help: "One 2.4:1 master (e.g. 3840 × 1600) fills all three walls. Other ratios are centre-cropped." },
    { kind: "image", name: "poster", label: "Poster still (2.4:1)" },
    { kind: "text", name: "accessibleDescription", label: "Describe the film for screen readers", multiline: true, rows: 3 },
  ],
  statement: [
    { kind: "strings", name: "lead", label: "First line (fixed words)", placeholder: "RMZ,", help: "Words shown on the first line, in order." },
    { kind: "strings", name: "connector", label: "Words before the rotating word", placeholder: "are" },
    { kind: "strings", name: "words", label: "Rotating words", min: 2, max: 10, placeholder: "broken", help: "The last word swaps through this list." },
  ],
  featured: [
    { kind: "text", name: "label", label: "Section label", help: "Shown above the steps and used as the section's accessible heading." },
    {
      kind: "list",
      name: "items",
      label: "About steps",
      help: "The steps of the scroll-linked About Us section, in order. Each step has a title, a heading, a description and an image.",
      min: 3,
      max: 12,
      title: (it) => `${str(it, "number", "··")} · ${str(it, "name", "Step")}`,
      blank: () => ({
        id: `about-${Date.now().toString(36)}`,
        number: "00",
        name: "New step",
        category: "",
        description: "Two or three sentences about the studio.",
        copyStatus: "approved",
        image: null,
        imagePosition: "50% 50%",
        placeholderColor: "#F86015",
      }),
      item: [
        { kind: "text", name: "number", label: "Step number", help: "Two digits, e.g. 01. Renumber after reordering." },
        { kind: "text", name: "name", label: "Heading", help: "The large heading of the step. It is also the title in the step list on the left." },
        { kind: "text", name: "description", label: "Description", multiline: true, rows: 4, help: "Two or three short sentences about the studio." },
        { kind: "image", name: "image", label: "Image", help: "Upload a new image or choose one from the media library. Add alt text for screen readers." },
        { kind: "text", name: "imagePosition", label: "Image crop focus", placeholder: "50% 50%", help: "x% y% — which part of the image stays visible when cropped." },
      ],
    },
  ],
  services: [
    {
      kind: "list",
      name: "items",
      label: "Services",
      fixed: true,
      title: (it, i) => `${i + 1} · ${str(it, "name", "Service")}`,
      item: [
        { kind: "text", name: "id", label: "Id (fixed)", readOnly: true, help: "Other content refers to this id, so it cannot change." },
        { kind: "text", name: "name", label: "Name" },
      ],
    },
  ],
  lens: [
    { kind: "text", name: "kicker", label: "Kicker" },
    {
      kind: "group",
      name: "heading",
      label: "Heading",
      fields: [
        { kind: "text", name: "lead", label: "First part" },
        { kind: "text", name: "emphasis", label: "Italic part" },
      ],
    },
    {
      kind: "image",
      name: "overview",
      label: "Overview image (all seven services)",
      noAlt: true,
      help: "ONE image that shows all seven services together. The lens opens on it and returns to it between services. Square, about 3200 × 3200 px, works best.",
    },
    {
      kind: "list",
      name: "items",
      label: "Services",
      fixed: true,
      fixedOrder: true,
      title: (it, _i, names) => `${str(it, "focal", "")} · ${names?.[str(it, "serviceId", "")] ?? str(it, "serviceId", "service")}`,
      item: [
        { kind: "text", name: "serviceId", label: "Service (fixed)", readOnly: true },
        { kind: "text", name: "focal", label: "Focal label", placeholder: "24mm" },
        { kind: "text", name: "ringMark", label: "Ring mark", placeholder: "24" },
        { kind: "text", name: "description", label: "Description", multiline: true, rows: 3 },
        { kind: "strings", name: "details", label: "Three bullet points", fixed: true },
        {
          kind: "group",
          name: "world",
          label: "Image in the shared world",
          help: "How the lens arrives at this service: it zooms into the overview at the target point, then shows this service's own image.",
          fallback: (it, root) => {
            const v = CALIBRATION_VIEWS[String(it.serviceId)] ?? FALLBACK_VIEW;
            return { ...v, image: (root.overview as Obj | null | undefined)?.src ? null : v.image } as Obj;
          },
          fields: [
            { kind: "image", name: "image", label: "Service image", noAlt: true, help: "Shown full size once the lens has zoomed in. It must show the same scene as the highlighted window on the overview, only in more detail. Square works best." },
            { kind: "range", name: "zoom", label: "Zoom into the overview", min: WORLD_ZOOM.min, max: WORLD_ZOOM.max, step: 0.01, unit: "×", def: 3, help: "How far the lens zooms in before showing the service image. Higher = a smaller part of the overview. 1× shows the whole overview (use it when the service image is the full overview)." },
            { kind: "point", name: "target", role: "target", zoomKey: "zoom", label: "Target on the overview", help: "Click the overview where this service lives. The yellow frame is what the lens will show at the chosen zoom.", image: (root) => (root.overview as Obj | null | undefined)?.src as string | undefined ?? CALIBRATION_OVERVIEW.src },
            { kind: "point", name: "focal", role: "focal", label: "Focal point of the service image", help: "Only used if the image is not square: the part that stays visible when it is cropped.", image: (_root, local) => ((local.image as Obj | null | undefined)?.src as string | undefined) ?? null },
          ],
        },
        { kind: "text", name: "href", label: "Service page link", nullable: true, help: "Leave empty until a service page exists; the “Explore service” link is then hidden." },
        { kind: "select", name: "copyStatus", label: "Copy status", options: cs(["approved", "provisional"]) },
      ],
    },
  ],
  minds: [
    { kind: "text", name: "label", label: "Accessible heading", help: "Hidden visually, read by screen readers." },
    {
      kind: "select",
      name: "initialOpenId",
      label: "Column open on load",
      help: "If that member is removed, the first member opens.",
      options: (v) => [
        { value: "", label: "First in the list" },
        ...(Array.isArray(v.items) ? (v.items as Obj[]) : []).map((it, i) => ({ value: str(it, "id", ""), label: `${str(it, "number", String(i + 1))} · ${str(it, "name", "Mind")}` })),
      ],
    },
    {
      kind: "list",
      name: "items",
      label: "Minds",
      min: 0,
      max: MINDS_MAX,
      help: "Any number. The first eight fill the width; more continue to the side (visitors swipe or use the arrows). Order here = order on the page.",
      title: (it, i) => `${str(it, "number", String(i + 1))} · ${str(it, "name", "Mind")}`,
      blank: (items) => {
        const last = items.reduce((m, it) => Math.max(m, parseInt(str(it, "number", "0"), 10) || 0), 0);
        const n = String(last + 1).padStart(2, "0");
        return {
          id: `mind-${Date.now().toString(36)}`,
          number: n,
          name: `Mind ${n}`,
          role: "Role to be confirmed",
          bio: "Placeholder: name, role and short biography to be supplied.",
          copyStatus: "placeholder",
          image: null,
          imagePosition: "50% 30%",
        };
      },
      item: [
        { kind: "text", name: "number", label: "Number label", help: "Two digits, e.g. 09. Renumber after reordering if you want them in sequence." },
        { kind: "text", name: "name", label: "Name" },
        { kind: "text", name: "role", label: "Role" },
        { kind: "text", name: "bio", label: "Short biography", multiline: true, rows: 4 },
        { kind: "select", name: "copyStatus", label: "Copy status", options: cs(["approved", "placeholder"]) },
        { kind: "image", name: "image", label: "Portrait", help: "At least 1040 × 760." },
        { kind: "text", name: "imagePosition", label: "Portrait crop focus", placeholder: "50% 30%" },
      ],
    },
  ],
  collaborations: [
    { kind: "toggle", name: "visible", label: "Show this section on the website", onLabel: "Shown", offLabel: "Hidden" },
    {
      kind: "group",
      label: "Heading",
      fields: [
        { kind: "text", name: "label", label: "Small label above the heading" },
        { kind: "text", name: "headingLead", label: "Heading — first part" },
        { kind: "text", name: "headingEmphasis", label: "Heading — red italic part" },
      ],
    },
    {
      kind: "group",
      name: "magnet",
      label: "Central RMZ square",
      help: "The red square people move, tap or press. Uploading artwork replaces the default RMZ lettering; every behaviour stays the same.",
      fields: [
        { kind: "image", name: "artwork", label: "Artwork", noAlt: true, help: "Optional. SVG or PNG with a transparent background works best. Leave empty to keep the RMZ lettering." },
        { kind: "text", name: "label", label: "Accessible label", help: "Announced by screen readers for the square, e.g. “RMZ — gather the collaborations”." },
        { kind: "range", name: "artworkScale", label: "Artwork size inside the square", min: 30, max: 100, unit: "%", def: 100, preview: "magnet" },
        { kind: "color", name: "background", label: "Square colour", help: "Default #D52518 (RMZ red)." },
        { kind: "color", name: "artworkColor", label: "Lettering colour", help: "Colours the default RMZ lettering. Uploaded artwork keeps its own colours unless “Paint artwork in one colour” is on." },
        {
          kind: "toggle",
          name: "tint",
          label: "Paint uploaded artwork in one colour",
          onLabel: "Single colour (uses the lettering colour)",
          offLabel: "Keep original colours",
          help: "Only suits single-colour artwork with a transparent background: its shape is filled with the colour above. Multicolour or photographic artwork should stay on “Keep original colours”.",
        },
      ],
    },
    {
      kind: "list",
      name: "partners",
      label: "Partner logos",
      help: "Drag to reorder, or use the arrows. Hidden logos stay here but are left off the website. On tablets and desktops the arrangement is calculated automatically from the visible logos; with many logos the section grows taller. On phones the logos run in the two rows set under “On phones”.",
      max: 60,
      hideKey: "visible",
      thumb: (it) => (it.logo && typeof (it.logo as Obj).src === "string" ? ((it.logo as Obj).src as string) : null),
      title: (it) => str(it, "name", "Logo"),
      blank: () => ({ id: `p-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: "New partner", alt: "", logo: null, mark: null, href: null, visible: true, scale: 100 }),
      item: [
        { kind: "image", name: "logo", label: "Logo artwork", noAlt: true, help: "SVG or PNG with a transparent background. Proportions and transparency are kept. Without artwork the website shows the name as text." },
        { kind: "text", name: "name", label: "Name" },
        { kind: "text", name: "alt", label: "Accessible alternative text", help: "Describe the logo for screen readers, e.g. “Northwind logo”. If empty, the name is used." },
        { kind: "text", name: "href", label: "Destination link (optional)", nullable: true, placeholder: "https://…", help: "When set, the logo is a real link. Leave empty for a plain logo." },
        { kind: "toggle", name: "visible", label: "Show on the website", onLabel: "Shown", offLabel: "Hidden" },
        { kind: "range", name: "scale", label: "Visual size", min: 50, max: 160, unit: "%", def: 100, preview: "partner", help: "Relative to the automatic size that balances all logos. The layout keeps logos apart whatever you choose." },
      ],
    },
    {
      kind: "group",
      name: "phone",
      label: "On phones",
      help: "Phones show the logos as two rows drifting in opposite directions, with the red square between them. Visitors can swipe the rows, and a tap on the square spins them. See it with the preview’s Mobile button.",
      fallback: () => ({ ...PHONE_DEFAULTS }),
      fields: [
        {
          kind: "rows",
          name: "rows",
          label: "The two rows",
          help: "Drag a logo along its row or into the other row. Hidden logos are left out.",
          lanes: ["Top row (drifts left)", "Bottom row (drifts right)"],
          items: (root) =>
            (Array.isArray(root.partners) ? (root.partners as Obj[]) : [])
              .filter((p) => p.visible !== false && typeof p.id === "string")
              .map((p) => ({ id: p.id as string, name: str(p, "name", "Logo"), thumb: p.logo && typeof (p.logo as Obj).src === "string" ? ((p.logo as Obj).src as string) : null })),
        },
        {
          kind: "toggle",
          name: "hold",
          label: "Scrolling past the logos",
          onLabel: "Hold the section: the first scroll speeds the logos up, the next one moves on to the contact form",
          offLabel: "Scroll past normally",
          help: "With the hold on, the section fills the screen when it is reached. Scrolling up while it holds goes back. Visitors who ask for reduced motion always scroll past normally.",
        },
        { kind: "range", name: "drift", label: "Normal speed", min: PHONE_SPEED.drift.min, max: PHONE_SPEED.drift.max, unit: " px/s", def: PHONE_SPEED.drift.def, help: "How fast the rows drift on their own. 0 = still." },
        { kind: "range", name: "faster", label: "Speed after the first scroll", min: PHONE_SPEED.faster.min, max: PHONE_SPEED.faster.max, unit: " px/s", def: PHONE_SPEED.faster.def, help: "Used while the section holds, after the visitor’s first scroll." },
      ],
    },
  ],
  contact: [
    {
      kind: "group",
      label: "Heading",
      fields: [
        { kind: "text", name: "kicker", label: "Small label above the heading", help: "Default: Start a project." },
        { kind: "text", name: "headingLead", label: "Heading: first part" },
        { kind: "text", name: "headingEmphasis", label: "Heading: italic part" },
      ],
    },
    {
      kind: "group",
      label: "Form fields",
      fields: [
        { kind: "text", name: "nameLabel", label: "Name: label" },
        { kind: "text", name: "nameHint", label: "Name: hint under the field" },
        { kind: "text", name: "emailLabel", label: "Email: label" },
        { kind: "text", name: "emailHint", label: "Email: hint under the field" },
        { kind: "text", name: "emailError", label: "Email: message when it is missing or invalid" },
        { kind: "text", name: "companyLabel", label: "Company: label" },
        { kind: "text", name: "companyOptional", label: "Company: small tag", help: "Shown next to the label, e.g. optional." },
        { kind: "text", name: "messageLabel", label: "Message: label" },
        { kind: "text", name: "messageHint", label: "Message: hint under the field" },
      ],
    },
    {
      kind: "group",
      label: "Button and messages",
      fields: [
        { kind: "text", name: "buttonLabel", label: "Send button" },
        { kind: "text", name: "sendingLabel", label: "Button while sending" },
        { kind: "text", name: "sentLabel", label: "Button after it was sent" },
      ],
    },
    {
      kind: "group",
      label: "Email link under the form",
      fields: [
        { kind: "text", name: "mailPrefix", label: "Text before the address", help: "Default: or write." },
        { kind: "text", name: "email", label: "Email address", help: "Shown under the form and used for the mailto link." },
      ],
    },
  ],
  footer: [
    {
      kind: "group",
      label: "Headline",
      fields: [
        { kind: "text", name: "label", label: "Small label (e.g. Contact)", help: "Also the footer's accessible name." },
        { kind: "strings", name: "headlineLines", label: "Headline lines (the second line is followed by the red italic word)", fixed: true },
        { kind: "text", name: "headlineEmphasis", label: "Red italic word" },
      ],
    },
    {
      kind: "group",
      name: "cta",
      label: "Big contact link",
      fields: [
        { kind: "text", name: "top", label: "Top word", help: "e.g. Say" },
        { kind: "text", name: "bottom", label: "Bottom word", help: "e.g. hello" },
        { kind: "text", name: "href", label: "Link target", help: "mailto:you@example.com, /path or https://…" },
      ],
    },
    { kind: "text", name: "email", label: "Email address", help: "Shown as a link in the footer." },
    {
      kind: "group",
      label: "Place and clock",
      fields: [
        { kind: "text", name: "place", label: "Place", help: "e.g. Cairo, Egypt. Shown with a live clock." },
        { kind: "text", name: "timeZone", label: "Clock time zone", help: "An IANA name such as Africa/Cairo." },
      ],
    },
    {
      kind: "group",
      name: "studio",
      label: "Studio text",
      fields: [
        { kind: "text", name: "heading", label: "Heading" },
        { kind: "text", name: "body", label: "Text", multiline: true, rows: 4 },
      ],
    },
    {
      kind: "group",
      name: "explore",
      label: "Link list: Explore",
      fields: [
        { kind: "text", name: "heading", label: "Heading" },
        {
          kind: "list",
          name: "links",
          label: "Links",
          max: 10,
          title: (it) => str(it, "label", "Link"),
          blank: () => ({ label: "New link", href: "/#work" }),
          item: [
            { kind: "text", name: "label", label: "Label" },
            { kind: "text", name: "href", label: "Link", help: "/#work for a homepage section, /path for a page, https://… for another site." },
          ],
        },
      ],
    },
    { kind: "text", name: "careersLink", label: "Careers link (end of the Explore list)", placeholder: "Careers", help: "Opens the Careers page (/careers) as its own page. Leave empty to hide the link." },
    {
      kind: "group",
      name: "services",
      label: "List: What we do",
      help: "A plain list of words. It is separate from the “Service names” section.",
      fields: [
        { kind: "text", name: "heading", label: "Heading" },
        { kind: "strings", name: "items", label: "Items", max: 12 },
      ],
    },
    {
      kind: "group",
      name: "elsewhere",
      label: "Link list: Elsewhere (social)",
      fields: [
        { kind: "text", name: "heading", label: "Heading" },
        {
          kind: "list",
          name: "links",
          label: "Links",
          max: 10,
          title: (it) => str(it, "label", "Link"),
          blank: () => ({ label: "New profile", href: "" }),
          item: [
            { kind: "text", name: "label", label: "Label" },
            { kind: "text", name: "href", label: "Link", help: "The full profile address, https://… Leave empty until you have it: a profile without an address is not shown on the website." },
          ],
        },
      ],
    },
    {
      kind: "group",
      label: "Small print",
      fields: [
        { kind: "text", name: "copyright", label: "Copyright line" },
        { kind: "text", name: "placeholderNote", label: "Small note under the social links", help: "Optional. Empty by default: nothing is shown." },
        { kind: "text", name: "toTop", label: "Back-to-top text" },
      ],
    },
  ],
  workIntro: [
    {
      kind: "projects",
      name: "selection",
      label: "Projects on the homepage",
      help: "Selected work is a curated choice; the All Work page (/work) lists every published project. Only published projects can be chosen.",
      max: 50,
      defaultCount: DEFAULT_SELECTION_COUNT,
    },
    { kind: "text", name: "label", label: "Section label", help: "The small red line above the heading. The number of projects is added after it." },
    { kind: "text", name: "headingLead", label: "Heading: first part" },
    { kind: "text", name: "headingEmphasis", label: "Heading: italic part", help: "Shown in red italics, on its own line." },
    { kind: "text", name: "intro", label: "Intro", multiline: true, rows: 3, help: "Under the red line, above “View all work”." },
    {
      kind: "group",
      label: "After the last project",
      help: "The line's last stop, before Collaborations. In the text, {count} becomes the number of published projects. Leave a field empty for none.",
      fields: [
        { kind: "text", name: "closingLabel", label: "Small label", placeholder: "End of the selection" },
        { kind: "text", name: "closingLead", label: "Heading: first part", placeholder: "The full" },
        { kind: "text", name: "closingEmphasis", label: "Heading: italic part", placeholder: "archive.", help: "Shown in red italics, on its own line." },
        { kind: "text", name: "closingText", label: "Text", multiline: true, rows: 2, placeholder: "{count} projects across identity, campaigns, digital and production." },
      ],
    },
    {
      kind: "list",
      name: "categories",
      label: "Filters",
      help: "Not shown on the homepage. They name and order the All Work page's filters, where a filter is only shown while it has published projects.",
      fixed: true,
      fixedOrder: true,
      title: (it) => str(it, "label", "Filter"),
      item: [{ kind: "text", name: "label", label: "Label" }],
    },
    { kind: "text", name: "emptyTitle", label: "Empty-state title" },
    { kind: "text", name: "emptyBody", label: "Empty-state text", multiline: true, rows: 2 },
    {
      kind: "group",
      name: "contact",
      label: "Contact link",
      fields: [
        { kind: "text", name: "label", label: "Label" },
        { kind: "text", name: "href", label: "Link" },
      ],
    },
  ],
  allWork: [
    { kind: "text", name: "label", label: "Small label above the heading", placeholder: "Work · Index", help: "The small red line above the heading. Leave empty for none." },
    { kind: "text", name: "headingLead", label: "Heading: first part", placeholder: "All" },
    { kind: "text", name: "headingEmphasis", label: "Heading: italic part", placeholder: "work.", help: "Shown in the italic accent style." },
    { kind: "text", name: "intro", label: "Introduction (optional)", multiline: true, rows: 3, help: "A short line under the heading. Leave empty for none. The project count, the category boxes, the categories and the cards come from Projects; the categories' names and order come from Selected work → Filters." },
  ],  careers: [
    {
      kind: "group",
      label: "Top of the page",
      fields: [
        { kind: "text", name: "label", label: "Small red label above the heading", placeholder: "Careers · Cairo, Egypt", help: "Leave empty for none." },
        { kind: "text", name: "headingLead", label: "Heading: first part", placeholder: "Work" },
        { kind: "text", name: "headingEmphasis", label: "Heading: italic part", placeholder: "with us." },
        { kind: "text", name: "intro", label: "Introduction", multiline: true, rows: 3 },
      ],
    },
    {
      kind: "group",
      label: "Open positions",
      fields: [
        { kind: "text", name: "positionsHeading", label: "Heading", placeholder: "Open positions", help: "The number of visible roles is added beside it." },
        {
          kind: "list",
          name: "jobs",
          label: "Roles",
          help: "Each role gets its own page at /careers/<address> that can be shared. Hidden roles stay here but are not listed and their page is not found. The filter boxes on the page are made from the disciplines in use.",
          max: 30,
          hideKey: "visible",
          title: (it) => `${str(it, "title", "New role")} · ${str(it, "type", "")}`.replace(/ · $/, ""),
          blank: (items) => ({
            id: (() => {
              const used = new Set(items.map((x) => x.id));
              let n = items.length + 1;
              while (used.has(`new-role-${n}`)) n += 1;
              return `new-role-${n}`;
            })(),
            visible: false,
            title: "New role",
            discipline: "Design",
            location: "Cairo, Egypt",
            type: "Full-time",
            workplace: "On-site",
            posted: "",
            summary: "",
            role: "",
            responsibilities: [],
            requirements: [],
            niceToHave: [],
          }),
          item: [
            { kind: "toggle", name: "visible", label: "Listed on the site", onLabel: "Listed", offLabel: "Hidden" },
            { kind: "text", name: "title", label: "Job title", placeholder: "Senior Art Director" },
            { kind: "text", name: "id", label: "Address", placeholder: "senior-art-director", help: "The end of the link: rmz.solutions/careers/<address>. Saved in lower case with hyphens (\"Senior Art Director\" becomes senior-art-director). Changing it breaks links already shared." },
            { kind: "text", name: "discipline", label: "Discipline", placeholder: "Design" },
            { kind: "text", name: "location", label: "Location", placeholder: "Cairo, Egypt" },
            { kind: "text", name: "type", label: "Employment type", placeholder: "Full-time" },
            { kind: "text", name: "workplace", label: "Workplace", placeholder: "On-site, Hybrid or Remote" },
            { kind: "text", name: "posted", label: "Posted", placeholder: "2 Dec 2026", help: "Shown as written." },
            { kind: "text", name: "summary", label: "Summary", multiline: true, rows: 2, help: "One or two sentences under the title on the role's page." },
            { kind: "text", name: "role", label: "The role", multiline: true, rows: 4 },
            { kind: "strings", name: "responsibilities", label: "What you will do", max: 12 },
            { kind: "strings", name: "requirements", label: "What you will bring", max: 12 },
            { kind: "strings", name: "niceToHave", label: "Nice to have", max: 8 },
          ],
        },
      ],
    },
    {
      kind: "group",
      name: "noRoles",
      label: "When no role is open",
      help: "With no listed role the page changes: this introduction, one line under Open positions, and the open-application form right on the page under this heading.",
      fallback: () => ({ ...DEFAULT_NO_ROLES }),
      fields: [
        { kind: "text", name: "intro", label: "Introduction at the top", multiline: true, rows: 3 },
        { kind: "toggle", name: "showStatus", label: "Open positions section", onLabel: "Shown", offLabel: "Hidden", help: "The section with one line where the list would be. Hidden = it is removed and the form follows the introduction." },
        { kind: "text", name: "status", label: "Its line", placeholder: "No open roles right now. New roles are posted here first." },
        { kind: "text", name: "label", label: "Small red label above the form", placeholder: "Open application" },
        { kind: "text", name: "headingLead", label: "Heading: first part", placeholder: "Introduce" },
        { kind: "text", name: "headingEmphasis", label: "Heading: italic part", placeholder: "yourself." },
        { kind: "text", name: "body", label: "Text beside the form", multiline: true, rows: 3 },
      ],
    },
    {
      kind: "group",
      name: "open",
      label: "Open applications (when roles are listed)",
      fields: [
        { kind: "text", name: "label", label: "Small red label", placeholder: "Open applications" },
        { kind: "text", name: "headingLead", label: "Heading: first part", placeholder: "Not on" },
        { kind: "text", name: "headingEmphasis", label: "Heading: italic part", placeholder: "the list?" },
        { kind: "text", name: "body", label: "Text", multiline: true, rows: 3 },
        { kind: "strings", name: "checklist", label: "What to send (numbered list)", max: 5 },
        { kind: "text", name: "button", label: "Button", placeholder: "Introduce yourself" },
      ],
    },
    { kind: "strings", name: "offer", label: "What we offer (on every role's page)", max: 10 },
    {
      kind: "list",
      name: "process",
      label: "How we hire (role pages and the thank-you screen)",
      max: 6,
      title: (it, i) => `${String(i + 1).padStart(2, "0")} · ${str(it, "title", "Step")}`,
      blank: () => ({ title: "New step", body: "" }),
      item: [
        { kind: "text", name: "title", label: "Step name" },
        { kind: "text", name: "body", label: "Text", multiline: true, rows: 2 },
      ],
    },
    { kind: "text", name: "email", label: "Email for questions", help: "Shown as \"or write to …\" and on every role's page." },
  ],
};

export const PROJECT_CATEGORIES = [
  { value: "brand", label: "Brand identity" },
  { value: "camp", label: "Campaign" },
  { value: "dig", label: "Digital" },
  { value: "photo", label: "Photography" },
  { value: "cont", label: "Video production" },
];

export const PROJECT_FIELDS: Field[] = [
  { kind: "text", name: "discipline", label: "Discipline label", placeholder: "Brand identity", help: "Shown under the project name." },
  { kind: "text", name: "year", label: "Year", placeholder: "2026" },
  { kind: "text", name: "client", label: "Client", nullable: true, help: "Leave empty if not supplied yet." },
  { kind: "image", name: "image", label: "Hero image", help: "21:10 works best." },
  {
    kind: "point",
    name: "coverFocus",
    role: "focal",
    label: "Cover focal point",
    help: "The part of the cover that stays in view wherever it has to be cropped: on the All Work page on phones (covers taller than 4:5) and on the homepage's Selected work cards. Not set = the centre.",
    image: (_root, local) => {
      const im = local.image as { src?: unknown } | null | undefined;
      return typeof im?.src === "string" && im.src ? im.src : null;
    },
  },
  {
    kind: "image",
    name: "nextImage",
    label: "Next-project picture",
    help: "Optional. Shown only on the next-project card at the end of the previous project's page, instead of the cover (on desktop that card is 16:10; 1920 × 1344 works best). Empty = the cover is used. The All Work page and the homepage keep the cover.",
  },
  { kind: "strings", name: "palette", label: "Palette (ground, deep, signal, ink)", fixed: true, color: true },
  {
    kind: "list",
    name: "colours",
    label: "Colours",
    help: "Each one is shown as a panel with its name, HEX and RGB. With no colours the block stays off the page.",
    title: (it) => str(it, "name", "Colour"),
    max: 8,
    blank: () => ({ name: "", hex: "#000000" }),
    item: [
      { kind: "text", name: "name", label: "Name", placeholder: "Win red" },
      { kind: "color", name: "hex", label: "Colour" },
    ],
  },
  { kind: "text", name: "about", label: "Summary", multiline: true, rows: 3, help: "Shown on the archive card and in search results." },
  { kind: "text", name: "services", label: "Services line", placeholder: "Identity, typography, guidelines" },
  { kind: "text", name: "brief", label: "Brief", multiline: true, rows: 4 },
  { kind: "text", name: "idea", label: "Idea", multiline: true, rows: 2 },
  { kind: "strings", name: "keys", label: "Key points", placeholder: "One mark that survives every scale" },
  { kind: "strings", name: "deliverables", label: "Deliverables", placeholder: "Logo system and usage rules" },
  {
    kind: "list",
    name: "credits",
    label: "Credits",
    title: (it) => str(it, "role", "Credit"),
    blank: () => ({ role: "Role", name: null }),
    item: [
      { kind: "text", name: "role", label: "Role" },
      { kind: "text", name: "name", label: "Name", nullable: true, help: "Leave empty if not supplied yet." },
    ],
  },
  { kind: "select", name: "copyStatus", label: "Copy status", options: cs(["approved", "placeholder"]).map((o) => (o.value === "placeholder" ? { value: "placeholder", label: "Placeholder (demo copy)" } : o)) },
];
