import type { Metadata } from "next";
import { WebsiteShowcaseLab } from "@/components/lab/website-showcase/WebsiteShowcaseLab";

/** LAB ONLY — website-showcase prototype C (The Live Exhibit). Not linked from the site, not indexed, no database reads. */
export const metadata: Metadata = { title: "RMZ LAB — Website showcase C · The Live Exhibit", robots: { index: false, follow: false } };

export default function Page() {
  return <WebsiteShowcaseLab direction="c" />;
}
