import type { WorkProject } from "@/content/work-types";

/** How many projects the homepage Selected work shows while no selection has been saved in the dashboard. */
export const DEFAULT_SELECTION_COUNT = 6;

/**
 * Homepage Selected work: which published projects it shows, in which order. Pure (shared by the site and the dashboard).
 *
 * - `selection` missing or null = not chosen yet → the first {@link DEFAULT_SELECTION_COUNT} published projects, in the Projects order.
 * - `[]` = chosen to be empty → nothing (the section shows its empty state). It never falls back to the default.
 * - Otherwise the chosen ids in the chosen order. An id that no longer matches a published project (deleted, or unpublished) is skipped.
 *
 * `published` must be the published projects only, in the Projects order. The result is numbered 01, 02… in its own order.
 */
export function selectWork<P extends Pick<WorkProject, "id" | "number">>(published: P[], selection: readonly string[] | null | undefined): P[] {
  const picked = selection == null ? published.slice(0, DEFAULT_SELECTION_COUNT) : resolveIds(published, selection);
  return picked.map((p, i) => ({ ...p, number: String(i + 1).padStart(2, "0") }));
}

function resolveIds<P extends Pick<WorkProject, "id">>(published: P[], ids: readonly string[]): P[] {
  const byId = new Map<string, P>();
  for (const p of published) if (p.id) byId.set(p.id, p);
  const out: P[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    const p = byId.get(id);
    if (p && !seen.has(id)) {
      seen.add(id);
      out.push(p);
    }
  }
  return out;
}
