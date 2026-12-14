import { coerceWebsite } from "@/content/website-presentation";
import type { ImageRef } from "@/content/types";
import type { PageBlock, WorkCategory, WorkProject } from "@/content/work-types";

type Obj = Record<string, unknown>;
const CATEGORIES: WorkCategory[] = ["brand", "camp", "dig", "photo", "cont"];
const DEFAULT_PALETTE: WorkProject["palette"] = ["#0F0F0E", "#2A2A28", "#FFCA26", "#F3E8CC"];
const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);
/** A saved list of pictures (gallery, moodboard) → the ones that have a file, in order. */
const pictures = (v: unknown) =>
  Array.isArray(v)
    ? (v as unknown[])
        .filter((im): im is Obj => !!im && typeof im === "object" && typeof (im as Obj).src === "string" && !!(im as Obj).src)
        .map((im) => ({ src: im.src as string, alt: str(im.alt), width: typeof im.width === "number" ? im.width : undefined, height: typeof im.height === "number" ? im.height : undefined }))
    : undefined;

/** Editor form values → a project the page component can draw. Forgiving on purpose: half-typed values still preview. */
export function toPreviewProject(v: { name: string; slug: string; category: string; body: Obj }): WorkProject {
  const b = v.body ?? {};
  const palette = Array.isArray(b.palette) && b.palette.length >= 4 && b.palette.slice(0, 4).every((c) => typeof c === "string" && c) ? (b.palette.slice(0, 4) as WorkProject["palette"]) : DEFAULT_PALETTE;
  const img = b.image as Partial<ImageRef> | null | undefined;
  const image: ImageRef | null = img && typeof img === "object" && typeof img.src === "string" && img.src ? { src: img.src, alt: str(img.alt), width: img.width, height: img.height } : null;
  const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string" && s.length > 0) : []);
  const credits = Array.isArray(b.credits)
    ? (b.credits as Obj[]).filter((c) => c && typeof c.role === "string").map((c) => ({ role: str(c.role), name: typeof c.name === "string" && c.name ? c.name : null }))
    : [];
  const category = CATEGORIES.includes(v.category as WorkCategory) ? (v.category as WorkCategory) : "brand";
  return {
    slug: v.slug || "preview",
    number: "01",
    name: v.name || "Project name",
    category,
    discipline: str(b.discipline),
    year: str(b.year),
    client: typeof b.client === "string" && b.client ? b.client : null,
    palette,
    image,
    ...(b.coverFocus && typeof b.coverFocus === "object" && typeof (b.coverFocus as Obj).x === "number" && typeof (b.coverFocus as Obj).y === "number"
      ? { coverFocus: { x: (b.coverFocus as Obj).x as number, y: (b.coverFocus as Obj).y as number } }
      : {}),
    about: str(b.about),
    services: str(b.services),
    brief: str(b.brief),
    idea: str(b.idea),
    keys: strings(b.keys),
    deliverables: strings(b.deliverables),
    credits,
    copyStatus: b.copyStatus === "approved" ? "approved" : "placeholder",
    layout: Array.isArray(b.layout) ? (b.layout as { id: string; show: boolean }[]) : undefined,
    hidden: strings(b.hidden),
    texts: b.texts && typeof b.texts === "object" ? (Object.fromEntries(Object.entries(b.texts as Obj).filter(([, t]) => typeof t === "string" && t.trim())) as Record<string, string>) : undefined,
    video: b.video && typeof b.video === "object" && typeof (b.video as Obj).src === "string" && (b.video as Obj).src
      ? {
          src: (b.video as Obj).src as string,
          ...(typeof (b.video as Obj).width === "number" ? { width: (b.video as Obj).width as number } : {}),
          ...(typeof (b.video as Obj).height === "number" ? { height: (b.video as Obj).height as number } : {}),
          ...((b.video as Obj).autoplay === true ? { autoplay: true } : {}),
        }
      : null,
    images: b.images && typeof b.images === "object" ? (Object.fromEntries(Object.entries(b.images as Obj).filter(([, im]) => im && typeof (im as Obj).src === "string" && (im as Obj).src)) as WorkProject["images"]) : undefined,
    frames: b.frames === "picture" ? "picture" : undefined,
    films: Array.isArray(b.films)
      ? (b.films as unknown[])
          .filter((f): f is Obj => !!f && typeof f === "object" && ((typeof (f as Obj).src === "string" && !!(f as Obj).src) || (typeof (f as Obj).poster === "string" && !!(f as Obj).poster)))
          .map((f) => ({
            ...(typeof f.src === "string" && f.src ? { src: f.src } : {}),
            ...(typeof f.poster === "string" && f.poster ? { poster: f.poster } : {}),
            ...(typeof f.width === "number" ? { width: f.width } : {}),
            ...(typeof f.height === "number" ? { height: f.height } : {}),
          }))
      : undefined,
    filmsAutoplay: b.filmsAutoplay === true ? true : undefined,
    gallery: pictures(b.gallery),
    moodboard: pictures(b.moodboard),
    colours: Array.isArray(b.colours)
      ? (b.colours as unknown[])
          .filter((c): c is Obj => !!c && typeof c === "object" && typeof (c as Obj).hex === "string" && /^#[0-9a-f]{6}$/i.test((c as Obj).hex as string))
          .map((c) => ({ name: str(c.name), hex: c.hex as string }))
      : undefined,
    page: pageOfBody(b.page),
  };
}

/** The page's blocks as the editor holds them, made safe to draw: anything that isn't a block is dropped, lists are always lists. */
function pageOfBody(v: unknown): WorkProject["page"] {
  const pg = v as { v?: unknown; blocks?: unknown } | null | undefined;
  if (!pg || pg.v !== 2 || !Array.isArray(pg.blocks)) return undefined;
  const blocks = (pg.blocks as Obj[])
    .filter((x) => !!x && typeof x === "object" && typeof x.id === "string" && typeof x.type === "string")
    .map((x) => {
      const out = { ...x } as Obj;
      for (const k of ["cells", "items"]) if (k in out && !Array.isArray(out[k])) out[k] = [];
      if ((out.type === "row" || out.type === "gallery") && !Array.isArray(out[out.type === "row" ? "cells" : "items"])) out[out.type === "row" ? "cells" : "items"] = [];
      if ((out.type === "facts" || out.type === "colours" || out.type === "credits") && !Array.isArray(out.items)) out.items = [];
      if (out.type === "website") Object.assign(out, coerceWebsite(out));
      return out as unknown as PageBlock;
    });
  return { v: 2, blocks };
}
