import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ApplyPage } from "@/components/careers/ApplyPage";
import { careersStaticParams, getCareersJob } from "@/lib/content/careers";

type Params = { slug: string };

export function generateStaticParams(): Promise<Params[]> {
  return careersStaticParams();
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const found = await getCareersJob(slug);
  return { title: found ? `Apply: ${found.job.title} — Rebel Mind Zone` : "Careers — Rebel Mind Zone", robots: { index: false } };
}

/** The application form for one listed role. */
export default async function CareersApplyRoute({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const found = await getCareersJob(slug);
  if (!found) notFound();
  return <ApplyPage job={found.job} />;
}
