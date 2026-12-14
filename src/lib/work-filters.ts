import type { WorkCategory, WorkContent } from "@/content/work-types";

export type CategoryFilter = { id: "all" | WorkCategory; label: string; count: number };
type Label = WorkContent["categories"][number];

const ORDER: WorkCategory[] = ["brand", "camp", "dig", "photo", "cont"];
const FALLBACK: Record<"all" | WorkCategory, string> = { all: "All", brand: "Branding & Identity", camp: "Campaigns", dig: "Digital", photo: "Photography", cont: "Video Production" };

/**
 * The saved filter labels plus every category they do not list yet, each with its default label and placed where it belongs in the built-in
 * order (so "Photography", added after content was first saved, lands just before the production category). Saved labels and their order
 * are kept as they are. Pure.
 */
export function withAllCategories(labels: Label[]): Label[] {
  const out = [...labels];
  for (const id of ORDER) {
    if (out.some((c) => c.id === id)) continue;
    const later = ORDER.slice(ORDER.indexOf(id) + 1);
    const at = out.findIndex((c) => c.id !== "all" && later.includes(c.id));
    out.splice(at < 0 ? out.length : at, 0, { id, label: FALLBACK[id] });
  }
  return out;
}

/**
 * The All Work filters, derived from the projects themselves: "All", then each category that has at least one of the given (published) projects,
 * in the order and with the labels of the Selected work filters (dashboard → Website → Selected work → Filters). Pure.
 */
export function categoryFilters(projects: { category: WorkCategory }[], labels: WorkContent["categories"]): CategoryFilter[] {
  const all = withAllCategories(labels);
  const label = (id: "all" | WorkCategory) => all.find((c) => c.id === id)?.label.trim() || FALLBACK[id];
  const count = new Map<WorkCategory, number>();
  for (const p of projects) count.set(p.category, (count.get(p.category) ?? 0) + 1);
  const order = all.map((c) => c.id).filter((id): id is WorkCategory => id !== "all");
  return [{ id: "all", label: label("all"), count: projects.length }, ...order.filter((id) => (count.get(id) ?? 0) > 0).map((id) => ({ id, label: label(id), count: count.get(id) ?? 0 }))];
}
