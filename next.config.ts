import type { NextConfig } from "next";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { IMAGE_RESIZE, RESIZE_CACHE_SECONDS, RESIZE_HOSTS, RESIZE_QUALITY, RESIZE_SMALL_WIDTHS, RESIZE_WIDTHS } from "./src/lib/media/resize-config";

/**
 * Content hashes of the site's own long-lived media (public/media/showreel): the code links them as `<file>?v=<hash>` (src/lib/media/versioned.ts),
 * so they can be cached for a year as immutable — a replaced file gets a new address.
 */
const LONG_CACHE_DIR = "media/showreel";
function mediaVersions(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (const f of readdirSync(join(process.cwd(), "public", LONG_CACHE_DIR))) {
      if (f.startsWith(".")) continue;
      out[`/${LONG_CACHE_DIR}/${f}`] = createHash("sha256").update(readFileSync(join(process.cwd(), "public", LONG_CACHE_DIR, f))).digest("hex").slice(0, 12);
    }
  } catch { /* no such folder: nothing to version */ }
  return out;
}

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_MEDIA_VERSIONS: JSON.stringify(mediaVersions()) },
  // Picture resizing by Vercel's optimizer: only with NEXT_PUBLIC_IMAGE_RESIZE=1 (see src/lib/media/resize-config.ts). Off = no image settings at all.
  ...(IMAGE_RESIZE
    ? {
        images: {
          remotePatterns: RESIZE_HOSTS.map((hostname) => ({ protocol: "https" as const, hostname, pathname: "/media/**" })),
          deviceSizes: RESIZE_WIDTHS,
          imageSizes: RESIZE_SMALL_WIDTHS,
          qualities: [RESIZE_QUALITY],
          formats: ["image/webp" as const],
          minimumCacheTTL: RESIZE_CACHE_SECONDS,
        },
      }
    : {}),
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
      {
        // The admin may only be framed by itself (the live preview), never by other sites; and is never stored in shared caches.
        source: "/admin/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      // Showreel video + poster: linked with a content hash (?v=…), so a year-long immutable cache is safe (src/lib/media/versioned.ts).
      { source: `/${LONG_CACHE_DIR}/:file*`, headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
