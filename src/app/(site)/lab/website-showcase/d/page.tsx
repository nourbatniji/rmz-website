import type { Metadata } from "next";
import { WebsiteShowcaseLab } from "@/components/lab/website-showcase/WebsiteShowcaseLab";

/** LAB ONLY — website-showcase prototype D (The Rebel Cut). Not linked from the site, not indexed, no database reads. */
export const metadata: Metadata = { title: "RMZ LAB — Website showcase D · The Rebel Cut", robots: { index: false, follow: false } };

export default function Page() {
  return <WebsiteShowcaseLab direction="d" />;
}
