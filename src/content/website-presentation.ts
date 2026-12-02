/**
 * "Website — Viewport Machine": the presentation for website projects (approved prototype B).
 * One project = an ordered list of website sections; each section has its own desktop, tablet and mobile screenshots.
 * The page runs every visible section through the viewports that actually have a screenshot, then (optionally) shows
 * them side by side at their true relative widths.
 *
 * Stored inside the project body (`presentation` + `website`), so no database migration is needed.
 * Pure and client-safe: used by the public page, the dashboard editor and its preview.
 */

export type Device = "desktop" | "tablet" | "mobile";
export const DEVICES: readonly Device[] = ["desktop", "tablet", "mobile"];
export const DEVICE_LABEL: Record<Device, string> = { desktop: "Desktop", tablet: "Tablet", mobile: "Mobile" };

export type PresentationType = "standard" | "website-viewport";
export const PRESENTATIONS: { value: PresentationType; label: string; about: string }[] = [
  { value: "standard", label: "Standard (pictures and film)", about: "The original project page: main image, execution pictures, category showcase and image strip." },
  { value: "website-viewport", label: "Website — Viewport Machine", about: "One website shown through real desktop, tablet and mobile screenshots, section by section." },
];

/** A screenshot of one section at one viewport. `fit`/`x`/`y` decide how it sits in the viewport frame; proportions are never changed. */
export type WebsiteShot = {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  /** cover = fill the viewport and crop (default; right for full-page captures), contain = show the whole screenshot. */
  fit?: "cover" | "contain";
  /** Crop position in % (0 = left/top). Default 50 / 0: centred, from the top of the page. */
  x?: number;
  y?: number;
};

export type WebsiteSection = {
  id: string;
  name: string;
  note?: string;
  hidden?: boolean;
  shots: Partial<Record<Device, WebsiteShot | null>>;
};

export type WebsiteSettings = {
  /** Show the tablet stage (when a section has a tablet screenshot). */
  tablet: boolean;
  /** End each section with the side-by-side comparison (when it has at least two screenshots). */
  comparison: boolean;
  /** Width in CSS px that each viewport stands for: shown on the ruler and used for the true relative widths of the comparison. */
  widths: Record<Device, number>;
  motion: {
    /** Scroll distance of each transition (desktop → tablet, tablet → mobile, → side by side, → next section), in % of the screen height. */
    transitionSvh: number;
    /** Scroll distance each settled stage holds completely still for inspection, in % of the screen height. */
    holdSvh: number;
    /** Smoothing only: how long the drawing takes to catch up with the scroll position, in ms. 0 = locked to the scroll. It never changes how much scrolling a transition takes. */
    smoothingMs: number;
  };
};

export type WebsitePresentation = {
  url?: string;
  visitLabel?: string;
  sections: WebsiteSection[];
  /** Missing = the approved defaults. "Reset presentation settings" removes it. */
  settings?: WebsiteSettings;
};

/** The approved prototype B values. */
export const WEBSITE_DEFAULTS: WebsiteSettings = {
  tablet: true,
  comparison: true,
  widths: { desktop: 1440, tablet: 834, mobile: 390 },
  // Prototype B: 110 svh per stage with ±0.3 of it held still → 44 svh of transition and 66 svh of stillness per stage.
  motion: { transitionSvh: 44, holdSvh: 66, smoothingMs: 0 },
};

export const WIDTH_LIMITS: Record<Device, readonly [number, number]> = { desktop: [1024, 2560], tablet: [600, 1199], mobile: [320, 480] };
export const MOTION_LIMITS = {
  transitionSvh: [20, 150],
  holdSvh: [20, 150],
  smoothingMs: [0, 600],
} as const satisfies Record<keyof WebsiteSettings["motion"], readonly [number, number]>;

/** Viewport height per px of width, from the approved screens (1440×900, 834×1194, 390×844). Frames keep this shape at any configured width. */
export const VIEW_RATIO: Record<Device, number> = { desktop: 900 / 1440, tablet: 1194 / 834, mobile: 844 / 390 };

export const DEFAULT_VISIT_LABEL = "Visit website";
export const SECTION_LIMIT = 24;

const clampInt = (v: unknown, [lo, hi]: readonly [number, number], def: number) => {
  const n = typeof v === "number" && Number.isFinite(v) ? Math.round(v) : def;
  return Math.min(hi, Math.max(lo, n));
};

/** Saved (or missing / partly invalid) settings → complete, bounded settings. Widths that are out of order fall back to the defaults. */
export function resolveSettings(saved: unknown): WebsiteSettings {
  const s = (saved && typeof saved === "object" ? saved : {}) as Partial<WebsiteSettings>;
  const w = (s.widths && typeof s.widths === "object" ? s.widths : {}) as Partial<Record<Device, number>>;
  const m = (s.motion && typeof s.motion === "object" ? s.motion : {}) as Partial<WebsiteSettings["motion"]>;
  let widths = {
    desktop: clampInt(w.desktop, WIDTH_LIMITS.desktop, WEBSITE_DEFAULTS.widths.desktop),
    tablet: clampInt(w.tablet, WIDTH_LIMITS.tablet, WEBSITE_DEFAULTS.widths.tablet),
    mobile: clampInt(w.mobile, WIDTH_LIMITS.mobile, WEBSITE_DEFAULTS.widths.mobile),
  };
  if (!(widths.desktop > widths.tablet && widths.tablet > widths.mobile)) widths = { ...WEBSITE_DEFAULTS.widths };
  return {
    tablet: typeof s.tablet === "boolean" ? s.tablet : WEBSITE_DEFAULTS.tablet,
    comparison: typeof s.comparison === "boolean" ? s.comparison : WEBSITE_DEFAULTS.comparison,
    widths,
    motion: {
      transitionSvh: clampInt(m.transitionSvh, MOTION_LIMITS.transitionSvh, WEBSITE_DEFAULTS.motion.transitionSvh),
      holdSvh: clampInt(m.holdSvh, MOTION_LIMITS.holdSvh, WEBSITE_DEFAULTS.motion.holdSvh),
      smoothingMs: clampInt(m.smoothingMs, MOTION_LIMITS.smoothingMs, WEBSITE_DEFAULTS.motion.smoothingMs),
    },
  };
}

/**
 * Scroll geometry of the sequence. Each step between two stages is `hold/2 + transition + hold/2` long, so every stage
 * (inside the sequence) holds still for exactly `holdSvh` and every transition takes exactly `transitionSvh` of scrolling.
 * `holdShare` is the part of one step, at each end, that is still.
 */
export function motionGeometry(motion: WebsiteSettings["motion"]) {
  const stepSvh = motion.holdSvh + motion.transitionSvh;
  return { stepSvh, holdShare: motion.holdSvh / 2 / stepSvh };
}

/** A usable public website address (http/https with a real host name), normalised; anything else = null (no Visit action). */
export function safeWebsiteUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t || t.length > 500) return null;
  try {
    const u = new URL(t);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(u.hostname) || u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export const websiteHost = (url: string) => new URL(url).hostname.replace(/^www\./, "");

export const hasShot = (s: WebsiteShot | null | undefined): s is WebsiteShot => !!s && typeof s.src === "string" && s.src.trim().length > 0;

/** The viewports a section is shown at, in order: the ones that have a screenshot (tablet only when the tablet stage is on). */
export function sectionDevices(section: WebsiteSection, settings: WebsiteSettings): Device[] {
  return DEVICES.filter((d) => (d !== "tablet" || settings.tablet) && hasShot(section.shots?.[d]));
}

export type Step = { kind: "device"; sec: number; device: Device } | { kind: "compare"; sec: number };
export type PlannedSection = { section: WebsiteSection; devices: Device[] };

/** The whole sequence, derived from the sections: hidden sections and sections without any screenshot are left out. */
export function planSequence(website: Pick<WebsitePresentation, "sections"> | null | undefined, settings: WebsiteSettings): { sections: PlannedSection[]; steps: Step[] } {
  const sections: PlannedSection[] = [];
  const steps: Step[] = [];
  for (const section of website?.sections ?? []) {
    if (!section || section.hidden) continue;
    const devices = sectionDevices(section, settings);
    if (!devices.length) continue;
    const sec = sections.length;
    sections.push({ section, devices });
    for (const device of devices) steps.push({ kind: "device", sec, device });
    if (settings.comparison && devices.length >= 2) steps.push({ kind: "compare", sec });
  }
  return { sections, steps };
}

/** Stable id of one stage, used by the dashboard to open it in the preview. */
export const stageKey = (sectionId: string, stage: Device | "compare") => `${sectionId}:${stage}`;

export type WebsiteWarning = { sectionId?: string; text: string };

/** What the page will leave out, in words an editor understands. Nothing here blocks saving. */
export function websiteWarnings(website: WebsitePresentation | null | undefined, settings: WebsiteSettings): WebsiteWarning[] {
  const out: WebsiteWarning[] = [];
  const list = website?.sections ?? [];
  if (website?.url && !safeWebsiteUrl(website.url)) out.push({ text: "The website address isn't a valid http(s) address, so the Visit website button is hidden." });
  if (!website?.url?.trim()) out.push({ text: "No website address: the Visit website button is hidden." });
  if (!list.length) out.push({ text: "No sections yet: the presentation is left off the page until a section has a screenshot." });
  for (const s of list) {
    const name = s.name?.trim() || "Untitled section";
    if (s.hidden) continue;
    const present = DEVICES.filter((d) => hasShot(s.shots?.[d]));
    if (!present.length) {
      out.push({ sectionId: s.id, text: `“${name}” has no screenshots, so it is left out.` });
      continue;
    }
    for (const d of DEVICES) {
      if (d === "tablet" && !settings.tablet) continue;
      if (!present.includes(d)) out.push({ sectionId: s.id, text: `“${name}”: no ${DEVICE_LABEL[d].toLowerCase()} screenshot, so the ${DEVICE_LABEL[d].toLowerCase()} stage is skipped.` });
    }
    if (settings.comparison && sectionDevices(s, settings).length < 2) out.push({ sectionId: s.id, text: `“${name}”: the comparison needs at least two screenshots, so it is skipped.` });
    for (const d of present) if (!s.shots?.[d]?.alt?.trim()) out.push({ sectionId: s.id, text: `“${name}”: the ${DEVICE_LABEL[d].toLowerCase()} screenshot has no alt text.` });
  }
  if (list.length && !planSequence({ sections: list }, settings).steps.length) out.push({ text: "No visible section has a screenshot, so nothing is shown on the page yet." });
  return out;
}

/** A fresh, empty section. */
export function newSection(n: number): WebsiteSection {
  const id = `s-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return { id, name: `Section ${n}`, note: "", hidden: false, shots: { desktop: null, tablet: null, mobile: null } };
}

/** Editor form values (possibly half-typed) → a presentation the page can draw. Drops anything malformed instead of failing. */
export function coerceWebsite(raw: unknown): WebsitePresentation {
  const w = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  const shot = (v: unknown): WebsiteShot | null => {
    if (!v || typeof v !== "object") return null;
    const o = v as Record<string, unknown>;
    if (typeof o.src !== "string" || !o.src.trim()) return null;
    return {
      src: o.src.trim(),
      alt: typeof o.alt === "string" ? o.alt : "",
      width: num(o.width),
      height: num(o.height),
      fit: o.fit === "contain" ? "contain" : "cover",
      x: num(o.x),
      y: num(o.y),
    };
  };
  const sections = (Array.isArray(w.sections) ? w.sections : []).flatMap((s): WebsiteSection[] => {
    if (!s || typeof s !== "object") return [];
    const o = s as Record<string, unknown>;
    if (typeof o.id !== "string") return [];
    const shots = (o.shots && typeof o.shots === "object" ? o.shots : {}) as Record<string, unknown>;
    return [{ id: o.id, name: typeof o.name === "string" && o.name.trim() ? o.name : "Untitled section", note: typeof o.note === "string" ? o.note : "", hidden: o.hidden === true, shots: { desktop: shot(shots.desktop), tablet: shot(shots.tablet), mobile: shot(shots.mobile) } }];
  });
  return {
    url: typeof w.url === "string" ? w.url : "",
    visitLabel: typeof w.visitLabel === "string" ? w.visitLabel : "",
    sections,
    settings: w.settings && typeof w.settings === "object" ? resolveSettings(w.settings) : undefined,
  };
}
