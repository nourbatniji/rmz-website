import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JobPage } from "@/components/careers/JobPage";
import { careersStaticParams, getCareersJob } from "@/lib/content/careers";

type Params = { slug: string };

export function generateStaticParams(): Promise<Params[]> {
  return careersStaticParams();
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const found = await getCareersJob(slug);
  if (!found) return { title: "Careers — Rebel Mind Zone" };
  return { title: `${found.job.title} — Careers — Rebel Mind Zone`, description: found.job.summary || undefined };
}

/** One role, shareable at /careers/[id]. Hidden or removed roles answer 404. */
export default async function CareersJobRoute({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const found = await getCareersJob(slug);
  if (!found) notFound();
  return <JobPage content={found.content} job={found.job} others={found.others} />;
}
