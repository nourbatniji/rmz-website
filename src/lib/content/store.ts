import "server-only";
import { cacheTag } from "next/cache";
import { db } from "@/lib/db";

/** Cache tag for everything the public site reads from the database. Publishing calls updateTag(CONTENT_TAG). */
export const CONTENT_TAG = "content";

/** Pause before the single retry of a failed database read. */
const RETRY_DELAY_MS = 1500;

/**
 * Runs a database read; if it fails, waits RETRY_DELAY_MS and tries exactly once more. If the retry fails too, its error
 * is thrown. A failure is never cached and never replaced by fallback content: a build stops instead of saving pages
 * without their data, and a failed background refresh leaves the last good page in place.
 */
async function readWithRetry<T>(label: string, read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    console.warn(`[content] ${label} failed, retrying once in ${RETRY_DELAY_MS} ms:`, error instanceof Error ? error.message : error);
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    return read();
  }
}

/**
 * Raw section JSON from the database: the published copy for visitors, the draft copy for the admin preview.
 * Cached and tagged. With no DATABASE_URL configured it yields {}, so the site uses the built-in content.
 * A database error is retried once, then thrown (see readWithRetry).
 */
export async function readSections(draft: boolean): Promise<Record<string, unknown>> {
  "use cache";
  cacheTag(CONTENT_TAG);
  if (!process.env.DATABASE_URL) return {};
  const rows = await readWithRetry("readSections", () =>
    db.siteSection.findMany({ select: { key: true, draft: true, published: true } }),
  );
  const out: Record<string, unknown> = {};
  for (const r of rows) {
    const v = draft ? r.draft : r.published;
    if (v !== null && v !== undefined) out[r.key] = v;
  }
  return out;
}

export type ProjectRow = { id: string; slug: string; name: string; category: string; body: unknown };

/**
 * Project rows in display order, or null when the table is empty or no DATABASE_URL is configured (then the built-in
 * demo projects are used). A database error is retried once, then thrown (see readWithRetry).
 */
export async function readProjects(draft: boolean): Promise<ProjectRow[] | null> {
  "use cache";
  cacheTag(CONTENT_TAG);
  if (!process.env.DATABASE_URL) return null;
  return readWithRetry("readProjects", async () => {
    const total = await db.project.count();
    if (total === 0) return null;
    const rows = await db.project.findMany({
      where: draft ? {} : { status: "published" },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      select: { id: true, slug: true, name: true, category: true, body: true },
    });
    return rows;
  });
}
