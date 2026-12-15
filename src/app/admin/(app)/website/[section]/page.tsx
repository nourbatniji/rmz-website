import { notFound } from "next/navigation";
import { DEFAULT_NO_ROLES } from "@/content/dev/careers";
import { SectionEditor } from "@/components/admin/SectionEditor";
import { stableStringify, type Obj } from "@/components/admin/form/spec";
import { defaultSection, isSectionKey, withWorkIntroDefaults } from "@/lib/content/sections";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import type { ProjectOption } from "@/components/admin/form/ProjectSelectionField";
import { PROJECT_CATEGORIES } from "@/components/admin/form/section-specs";

/** Every project in the Projects order (drafts included, so a chosen project that was unpublished can be shown as such), for the Selected work picker. */
async function projectOptions(): Promise<ProjectOption[]> {
  const rows = await db.project.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, category: true, status: true, body: true } });
  const label = (c: string) => PROJECT_CATEGORIES.find((x) => x.value === c)?.label ?? c;
  return rows.map((r) => {
    const src = (r.body as { image?: { src?: unknown } | null } | null)?.image?.src;
    return { id: r.id, name: r.name, category: label(r.category), status: r.status, cover: typeof src === "string" ? src : null };
  });
}

const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

/** Older saved Top banner content has no description / link / per-banner headlines (the site shows built-in text for those). The editor shows what the site shows, so it can be edited. */
function withHeroDefaults(initial: Obj): Obj {
  const d = defaultSection("hero") as Obj;
  const out: Obj = { ...initial };
  for (const k of ["tagline", "ctaLabel", "ctaHref"] as const) if (blank(out[k])) out[k] = d[k];
  const defBanners = (Array.isArray(d.banners) ? d.banners : []) as Obj[];
  if (Array.isArray(out.banners)) {
    out.banners = (out.banners as Obj[]).map((b) => {
      const def = defBanners.find((x) => x.id === b.id);
      if (!def) return b;
      const nb: Obj = { ...b };
      for (const k of ["phraseLead", "phraseEmphasis"] as const) if (blank(nb[k])) nb[k] = def[k];
      return nb;
    });
  }
  return out;
}

/** Service id → name from the Service names section (the saved draft, so a rename shows before it is published; the built-in names if it was never edited). */
async function serviceNameMap(): Promise<Record<string, string>> {
  const row = await db.siteSection.findUnique({ where: { key: "services" } });
  const content = (row ? row.draft : defaultSection("services")) as { items?: { id?: unknown; name?: unknown }[] } | null;
  const out: Record<string, string> = {};
  for (const it of content?.items ?? []) if (typeof it.id === "string" && typeof it.name === "string" && it.name.trim()) out[it.id] = it.name;
  return out;
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  await requireAdmin();
  const { section } = await params;
  if (!isSectionKey(section)) notFound();
  const [row, projects, serviceNames] = await Promise.all([db.siteSection.findUnique({ where: { key: section } }), section === "workIntro" ? projectOptions() : Promise.resolve(undefined), section === "lens" ? serviceNameMap() : Promise.resolve(undefined)]);
  const base = (row ? row.draft : defaultSection(section)) as Obj;
  // The All Work page's small label and Selected work's closing line were added later: content saved before them gets the defaults in the form too.
  const initial = section === "hero" ? withHeroDefaults(base) : section === "workIntro" ? withWorkIntroDefaults(base) : section === "allWork" && base.label === undefined ? { ...base, label: (defaultSection("allWork") as Obj).label } : section === "footer" && base.careersLink === undefined ? { ...base, careersLink: "Careers" } : section === "careers" ? { ...base, noRoles: { ...DEFAULT_NO_ROLES, ...(base.noRoles as Obj | undefined) } } : base;
  return (
    <SectionEditor
      key={section}
      sectionKey={section}
      initial={initial}
      projects={projects}
      serviceNames={serviceNames}
      status={{
        publishedSnapshot: row?.published ? stableStringify(row.published) : null,
        updatedAt: row?.updatedAt.toISOString() ?? null,
        updatedBy: row?.updatedBy ?? null,
        publishedAt: row?.publishedAt?.toISOString() ?? null,
        fromDefault: !row,
      }}
    />
  );
}
