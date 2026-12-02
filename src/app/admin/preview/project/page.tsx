import { Suspense } from "react";
import { ProjectLivePreview } from "@/components/admin/ProjectLivePreview";
import { ProjectMotionPreview } from "@/components/admin/ProjectMotionPreview";
import { requireAdmin } from "@/lib/admin/session";

/** Admin-only frame that shows a project page from the editor's CURRENT (even unsaved) form values, sent over postMessage. `?motion=1`: with the page's real motion. */
export default function ProjectPreviewPage({ searchParams }: { searchParams: Promise<{ motion?: string }> }) {
  return (
    <Suspense fallback={null}>
      <Gate searchParams={searchParams} />
    </Suspense>
  );
}

async function Gate({ searchParams }: { searchParams: Promise<{ motion?: string }> }) {
  await requireAdmin();
  const { motion } = await searchParams;
  return motion === "1" ? <ProjectMotionPreview /> : <ProjectLivePreview />;
}
