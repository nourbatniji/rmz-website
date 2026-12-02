import { Suspense } from "react";
import { PreviewHighlight } from "@/components/admin/PreviewHighlight";
import { AllWorkPage } from "@/components/work/all/AllWorkPage";
import { requireAdmin } from "@/lib/admin/session";

/** Admin preview of the All Work page with its DRAFT words (dashboard → Website → All Work page). The cards are the published projects, as visitors see them. */
export default function AllWorkPreview() {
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
      <AllWorkPage draft />
      <PreviewHighlight />
    </>
  );
}
