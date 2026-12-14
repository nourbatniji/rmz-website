/**
 * Long-lived caching for the site's own large media files (public/media/showreel): next.config.ts serves them with
 * `Cache-Control: public, max-age=31536000, immutable` and hands their content hashes to the bundle at build time. Every reference goes through
 * this helper, which appends `?v=<hash>`, so a replaced file gets a new address and returning visitors never keep a stale copy.
 * Any other address (Vercel Blob URLs already carry a unique name) is returned unchanged.
 */
const VERSIONS: Record<string, string> = (() => {
  try {
    return JSON.parse(process.env.NEXT_PUBLIC_MEDIA_VERSIONS || "{}") as Record<string, string>;
  } catch {
    return {};
  }
})();

export function versionedMedia(src: string): string {
  const v = VERSIONS[src];
  return v ? `${src}${src.includes("?") ? "&" : "?"}v=${v}` : src;
}
