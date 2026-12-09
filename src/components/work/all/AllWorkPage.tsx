import { FooterUnfold } from "@/components/home/footer/FooterUnfold";
import { getFooterContent } from "@/lib/content/closing";
import { getAllWorkContent, getWorkContent } from "@/lib/content/work";
import { categoryFilters } from "@/lib/work-filters";
import { tagOf } from "@/lib/work-page";
import { AllWork, type AllWorkCard } from "./AllWork";

const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

/**
 * The All Work page body + the shared footer, for /work and its dashboard preview. Every PUBLISHED project, grouped by category (in the
 * order and with the labels of the Selected work filters), each category in the Projects order (drafts never appear, also in the preview). `draft` = the admin preview: the page's own words and the footer are read from the drafts.
 */
export async function AllWorkPage({ draft = false }: { draft?: boolean }) {
  const [content, work, footer] = await Promise.all([getAllWorkContent({ draft }), getWorkContent(), getFooterContent({ draft })]);
  const categories = categoryFilters(work.projects, work.categories);
  const cards: AllWorkCard[] = work.projects.map((p) => ({
    slug: p.slug,
    name: p.name,
    category: p.category,
    line: tagOf(p).trim() || p.discipline,
    cover: p.image ? { src: p.image.src, width: p.image.width, height: p.image.height } : null,
    focus: p.coverFocus ? `${pct(p.coverFocus.x)} ${pct(p.coverFocus.y)}` : undefined,
  }));
  return (
    <>
      <AllWork content={content} categories={categories} cards={cards} empty={{ title: work.emptyTitle, body: work.emptyBody, contact: work.contact }} />
      <FooterUnfold solo content={footer} />
    </>
  );
}
