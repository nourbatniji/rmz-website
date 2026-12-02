import type { WorkCategory, WorkContent } from "@/content/work-types";

export type CategoryFilter = { id: "all" | WorkCategory; label: string; count: number };

const ORDER: WorkCategory[] = ["brand", "camp", "dig", "cont"];
const FALLBACK: Record<"all" | WorkCategory, string> = { all: "All", brand: "Branding & Identity", camp: "Campaigns", dig: "Digital", cont: "Content & Production" };

/**
 * The All Work filters, derived from the projects themselves: "All", then each category that has at least one of the given (published) projects,
 * in the order and with the labels of the Selected work filters (dashboard → Website → Selected work → Filters). Pure.
 */
export function categoryFilters(projects: { category: WorkCategory }[], labels: WorkContent["categories"]): CategoryFilter[] {
  const label = (id: "all" | WorkCategory) => labels.find((c) => c.id === id)?.label.trim() || FALLBACK[id];
  const count = new Map<WorkCategory, number>();
  for (const p of projects) count.set(p.category, (count.get(p.category) ?? 0) + 1);
  const listed = labels.map((c) => c.id).filter((id): id is WorkCategory => id !== "all");
  const order = [...listed, ...ORDER.filter((id) => !listed.includes(id))];
  return [{ id: "all", label: label("all"), count: projects.length }, ...order.filter((id) => (count.get(id) ?? 0) > 0).map((id) => ({ id, label: label(id), count: count.get(id) ?? 0 }))];
}
