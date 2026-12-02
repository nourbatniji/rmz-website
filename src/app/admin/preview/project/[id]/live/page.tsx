import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DraftMotionPreview } from "@/components/admin/DraftMotionPreview";
import { toWorkProject } from "@/content/schemas";
import { requireAdmin } from "@/lib/admin/session";
import { db } from "@/lib/db";

export const metadata = { title: "Project preview (animated, unsaved changes)", robots: { index: false, follow: false } };

/**
 * Admin-only, full size, with all motion: the project page drawn from the editor's CURRENT (unsaved) form values while that
 * project's editor is open in another tab; otherwise the saved version. Nothing is written anywhere.
 */
export default function LiveProjectPreview({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      <Preview params={params} />
    </Suspense>
  );
}

async function Preview({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const row = await db.project.findUnique({ where: { id }, select: { slug: true, name: true, category: true, body: true, status: true } });
  if (!row) notFound();
  const saved = toWorkProject(row, "01");
  if (!saved) notFound();
  return <DraftMotionPreview id={id} saved={saved} status={row.status === "published" ? "published" : "draft"} />;
}
