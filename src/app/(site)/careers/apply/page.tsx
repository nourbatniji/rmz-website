import type { Metadata } from "next";
import { ApplyPage } from "@/components/careers/ApplyPage";

export const metadata: Metadata = {
  title: "Open application — Careers — Rebel Mind Zone",
  description: "No vacancy needed: introduce yourself to Rebel Mind Zone and share your work.",
};

/** Open application: for people who want to work with RMZ when no listed role fits. */
export default function OpenApplicationRoute() {
  return <ApplyPage job={null} />;
}
