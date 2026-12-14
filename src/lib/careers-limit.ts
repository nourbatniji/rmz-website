import "server-only";

/**
 * A small per-address limit for the public Careers endpoints (applications and CV upload tokens), so one visitor cannot flood the inbox
 * or Blob storage. Same honest limit as lib/admin/rate-limit.ts: the counter lives in each server's memory, so on Vercel it slows abuse
 * down but is not airtight (add a Firewall rate-limit rule for /api/careers for more).
 */
const MAX_TRACKED = 5_000;
const hits = new Map<string, number[]>();

export function clientKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
}

/** Records one hit for `key` and says whether it is over `max` hits in the last `windowMs`. */
export function tooMany(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  if (hits.size >= MAX_TRACKED) hits.clear();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > max;
}
