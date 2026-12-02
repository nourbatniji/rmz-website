import type { Metadata } from "next";
import { AllWorkPage } from "@/components/work/all/AllWorkPage";
import { getAllWorkContent } from "@/lib/content/work";

/** All Work: every published project as a card linking to its page (/work/[slug]). The homepage's Selected work (/#work) stays a curated selection. */
export async function generateMetadata(): Promise<Metadata> {
  const { intro } = await getAllWorkContent();
  return {
    title: "All work — Rebel Mind Zone",
    description: intro || "Every published project by Rebel Mind Zone: brand identities, campaigns, content and digital work.",
  };
}

export default function AllWorkRoute() {
  return <AllWorkPage />;
}
