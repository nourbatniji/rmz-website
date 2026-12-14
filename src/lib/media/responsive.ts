import { IMAGE_RESIZE, RESIZE_HOSTS, RESIZE_QUALITY, RESIZE_SMALL_WIDTHS, RESIZE_WIDTHS } from "./resize-config";

/**
 * srcset for pictures, so each screen downloads a copy close to the size it shows. Two sources, checked in this order:
 *
 * 1. Files made by scripts/images/optimize.mjs:  …/media/opt/<name>-<hash>-o<width>.webp  with variants  …-o<width>-w<variant>.webp
 *    for every width of LADDER clearly below the full width. The names alone say which variants exist. Keep LADDER and the 0.9 rule in
 *    sync with scripts/images/encode.mjs.
 * 2. Any other uploaded picture, when resizing is switched on (NEXT_PUBLIC_IMAGE_RESIZE=1, see resize-config.ts): copies made by Vercel's
 *    image optimizer (/_next/image) at standard widths, never wider than the original when its width is known.
 * Everything else (resizing off, an SVG or GIF, a /media/ site file, a link to another site) gets no srcset and loads its file as before.
 */
const LADDER = [320, 640, 960, 1280, 1920, 2560];
const OPT = /\/media\/opt\/[^/?#]+-o(\d+)\.webp$/;
const RESIZABLE = /\.(png|jpe?g|webp|avif)$/i;

function optimizedSet(src: string): string | undefined {
  const m = OPT.exec(src);
  if (!m) return undefined;
  const full = Number(m[1]);
  const widths = LADDER.filter((w) => w < full * 0.9);
  if (!widths.length) return undefined;
  return [...widths.map((w) => `${src.replace(/\.webp$/, `-w${w}.webp`)} ${w}w`), `${src} ${full}w`].join(", ");
}

function resizedSet(src: string, width?: number | null): string | undefined {
  if (!IMAGE_RESIZE) return undefined;
  let u: URL;
  try {
    u = new URL(src);
  } catch {
    return undefined;
  }
  if (u.protocol !== "https:" || !RESIZE_HOSTS.includes(u.hostname) || !RESIZABLE.test(u.pathname)) return undefined;
  const full = width && width > 0 ? width : null;
  const widths = [...RESIZE_SMALL_WIDTHS, ...RESIZE_WIDTHS].filter((w) => !full || w < full * 0.9);
  if (!widths.length) return undefined;
  const at = (w: number) => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=${RESIZE_QUALITY}`;
  // The original is the largest choice when its width is known (only screens that need every pixel take it); otherwise the largest copy is.
  return [...widths.map((w) => `${at(w)} ${w}w`), ...(full ? [`${src} ${full}w`] : [])].join(", ");
}

/** "url 320w, …" for a picture that has smaller copies, else undefined. `width` = the picture's own width when known (no larger copy is listed). */
export function srcSetOf(src: string | null | undefined, width?: number | null): string | undefined {
  if (!src) return undefined;
  return optimizedSet(src) ?? resizedSet(src, width);
}

/** Props to spread on an <img>: srcSet + sizes when the picture has smaller copies, nothing otherwise (the browser then just loads src). */
export function responsiveImg(src: string | null | undefined, sizes: string, width?: number | null): { srcSet?: string; sizes?: string } {
  const srcSet = srcSetOf(src, width);
  return srcSet ? { srcSet, sizes } : {};
}

/** Columns a CSS grid-column value spans on the 12-column page grid ("span 6", "7 / span 6", "1 / -1", "3 / 9"); 12 when unknown. */
export function gridCols(gridColumn: unknown): number {
  if (typeof gridColumn !== "string") return 12;
  const span = /span\s+(\d+)/.exec(gridColumn);
  if (span) return Math.min(12, Number(span[1]));
  const ab = /^\s*(-?\d+)\s*\/\s*(-?\d+)\s*$/.exec(gridColumn);
  if (ab) {
    const a = Number(ab[1]);
    const b = Number(ab[2]);
    if (b === -1) return 13 - a;
    if (b > a) return Math.min(12, b - a);
  }
  return 12;
}

/** `sizes` for a picture on the project grid: full width below 1024 px (the grid stacks), its share of the page above. */
export const gridSizes = (cols: number) => `(max-width: 1023px) 100vw, ${Math.ceil((Math.min(12, Math.max(1, cols)) / 12) * 100)}vw`;
