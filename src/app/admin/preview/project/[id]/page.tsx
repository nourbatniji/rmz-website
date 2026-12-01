import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProjectCase } from "@/components/work/ProjectCase";
import { toWorkProject } from "@/content/schemas";
import { requireAdmin } from "@/lib/admin/session";
import { db } from "@/lib/db";

export const metadata = { title: "Project preview (saved version)", robots: { index: false, follow: false } };

/**
 * Admin-only: the SAVED version of one project (draft or published) exactly as the public page draws it, with all its motion.
 * The editor's live preview shows every stage still; this is where the full scroll sequence is checked before publishing.
 */
export default function SavedProjectPreview({ params }: { params: Promise<{ id: string }> }) {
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
  const project = toWorkProject(row, "01");
  if (!project) notFound();
  return (
    <>
      <p style={{ position: "fixed", zIndex: 80, left: 12, bottom: 12, margin: 0, padding: "6px 10px", background: "#FFCA26", color: "#0F0F0E", font: "700 11px var(--font-sans)", letterSpacing: "0.12em", textTransform: "uppercase" }}>
        Saved version · {row.status === "published" ? "published" : "draft, not public"}
      </p>
      <ProjectCase project={project} prev={project} next={project} contact={{ label: "Contact", href: "#" }} seed={0} />
    </>
  );
}
