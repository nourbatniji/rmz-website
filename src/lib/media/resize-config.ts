/**
 * Optional resizing of uploaded pictures by Vercel's image optimizer (the /_next/image endpoint), so phones and small frames download
 * a smaller copy instead of the full-size upload. OFF unless the build has NEXT_PUBLIC_IMAGE_RESIZE=1: with it off, next.config adds no
 * `images` settings and every <img> keeps loading its original file, exactly as before.
 *
 * Vercel bills each new resized copy (a "transformation"); copies are cached for RESIZE_CACHE_SECONDS. Only these image stores are allowed,
 * so nobody can use the endpoint to resize other people's files on this site's account.
 * Used by next.config.ts (what the endpoint accepts) and src/lib/media/responsive.ts (the srcset links): keep both in sync through this file.
 */
export const IMAGE_RESIZE = process.env.NEXT_PUBLIC_IMAGE_RESIZE === "1";

/** The site's Vercel Blob stores: production, and the dev store used locally. */
export const RESIZE_HOSTS = ["1uelliqkr7ol5sw9.public.blob.vercel-storage.com", "p5h5fxfn3mdotizo.public.blob.vercel-storage.com"];

/** Widths offered in srcset: small ones for logos, larger ones for photos and covers. The optimizer never enlarges a picture. */
export const RESIZE_SMALL_WIDTHS = [96, 160, 320];
export const RESIZE_WIDTHS = [640, 960, 1280, 1920, 2560];

/** Same quality as the WebP conversion the site's pictures get. */
export const RESIZE_QUALITY = 90;

export const RESIZE_CACHE_SECONDS = 60 * 60 * 24 * 31;
