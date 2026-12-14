import { Suspense } from "react";
import { PreviewHighlight } from "@/components/admin/PreviewHighlight";
import { CareersPage } from "@/components/careers/CareersPage";
import { requireAdmin } from "@/lib/admin/session";

/** Admin preview of the Careers page with its DRAFT words and roles (dashboard → Website → Careers page). Role links open the published pages. */
export default function CareersPreview() {
  return (
    <Suspense fallback={null}>
      <Draft />
    </Suspense>
  );
}

async function Draft() {
  await requireAdmin();
  return (
    <>
      <CareersPage draft />
      <PreviewHighlight />
    </>
  );
}
