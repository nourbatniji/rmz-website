import "server-only";
import { cache } from "react";
import type { CareersContent, CareersJob, CareersNoRoles } from "@/content/careers-types";
import { DEFAULT_NO_ROLES } from "@/content/dev/careers";
import { defaultSection, sectionSchemas } from "./sections";
import { readSections } from "./store";

/**
 * The ONLY way UI code reads the Careers content: the published section from Postgres (the draft in the admin preview), falling back to
 * the built-in content when the section is missing or invalid. Jobs switched off in the dashboard are never returned to visitors.
 */
const load = cache(async (draft: boolean): Promise<CareersContent> => {
  const rows = await readSections(draft);
  const parsed = sectionSchemas.careers.safeParse(rows.careers);
  return (parsed.success ? parsed.data : defaultSection("careers")) as CareersContent;
});

export function getCareersContent(opts?: { draft?: boolean }): Promise<CareersContent> {
  return load(!!opts?.draft);
}

/** The words for the page with no listed role (the built-in ones when saved content predates them). */
export function noRolesOf(content: CareersContent): CareersNoRoles {
  return { ...DEFAULT_NO_ROLES, ...content.noRoles };
}

/** The roles visitors see, in the dashboard's order. */
export function listedJobs(content: CareersContent): CareersJob[] {
  return content.jobs.filter((j) => j.visible);
}

/** One listed role by its address, or null (hidden, removed or never existed). */
export async function getCareersJob(id: string): Promise<{ content: CareersContent; job: CareersJob; others: CareersJob[] } | null> {
  const content = await getCareersContent();
  const jobs = listedJobs(content);
  const job = jobs.find((j) => j.id === id);
  if (!job) return null;
  return { content, job, others: jobs.filter((j) => j.id !== id).slice(0, 3) };
}

/** Addresses to prerender. Cache Components needs at least one, so with no listed role a placeholder is returned (its page is a 404). */
export async function careersStaticParams(): Promise<{ slug: string }[]> {
  const jobs = listedJobs(await getCareersContent());
  return jobs.length ? jobs.map((j) => ({ slug: j.id })) : [{ slug: "none" }];
}
