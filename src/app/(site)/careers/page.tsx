import type { Metadata } from "next";
import { CareersPage } from "@/components/careers/CareersPage";
import { getCareersContent } from "@/lib/content/careers";

/** Careers: the open roles (each with its own page at /careers/[id]) and the invitation to send an open application. */
export async function generateMetadata(): Promise<Metadata> {
  const { intro } = await getCareersContent();
  return {
    title: "Careers — Rebel Mind Zone",
    description: intro || "Open positions at Rebel Mind Zone, a creative identity house in Cairo, and open applications for people who want to work with us.",
  };
}

export default function CareersRoute() {
  return <CareersPage />;
}
