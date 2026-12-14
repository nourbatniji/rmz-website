import { LogoSquares } from "@/components/brand/logo-squares/LogoSquares";
// Styles of the sections that are code-split (lazy-sections.tsx). Their components load later, so their stylesheets are imported here, with the page,
// in the order the page had before: the server HTML of every section is styled from the first paint (no unstyled flash, no height change).
import { SiteHeader } from "@/components/shell/SiteHeader";
import { AnchorNavigator } from "@/components/shell/AnchorNavigator";
import type { SectionKey } from "@/lib/admin/section-meta";
import { FooterCompact } from "@/components/home/footer/FooterCompact";
import "@/components/home/footer/footer-unfold.css";
import { HeroThreeWorlds } from "@/components/home/hero/HeroThreeWorlds";
import { toRedLineContent, toRedLineProject } from "@/components/work/red-line/red-line-data";
import { getContactContent } from "@/lib/content/closing";
import { getCollaborationsContent, getFooterSection, getHomepageContent } from "@/lib/content/homepage";
import { getSelectedWork, getWorkContent } from "@/lib/content/work";
import { resolveWorld } from "@/components/lens-orbit/world/world-config";
import "./home-sections.css";
import "@/components/home/lens/services-lens.css";
import "@/components/lens-orbit/orbit.css";
import { LazySection } from "@/components/home/lazy/LazySection";
import { LazyAbout, LazyClosing, LazyCollaborations, LazyCorridor, LazyContact, LazyMinds, LazyOrbit, LazyRedLine, LazyStatement } from "@/components/home/lazy/lazy-sections";

/**
 * Homepage in the approved canvas order:
 * hero → showreel corridor → statement → About (scroll-linked scrubber, Journey V2 layout) → services (orbital lens) → Minds → Selected work (the red line through the projects chosen in the dashboard; links to /work/[slug] and to /work) → collaborations → contact form (C01-D aperture reveal, the footer's curtain) → footer.
 * Sections not built yet are compact dev markers (DevSectionPlaceholder, currently none).
 * Over the whole page: the logo's three squares (LogoSquares, docs/logo-squares.md), full page only — never in the one-section previews.
 *
 * Below the first view, each section is server-rendered in full but hydrated only on approach (LazySection + code-split chunks), so the first view's
 * main thread is not spent on sections the visitor has not reached. Only the hero hydrates immediately.
 *
 * `draft` = admin preview: reads the unpublished draft content instead of the published content.
 * `only` = admin preview of ONE section on its own (the editor shows just the section being edited). Never used by the public site.
 */
export async function HomePage({ draft = false, only }: { draft?: boolean; only?: SectionKey }) {
  const { site, hero, corridor, statement, services, lens, minds, featured } = await getHomepageContent({ draft });
  // Selected work shows the projects chosen in the dashboard (default: the first six published), not the whole archive; /work lists them all.
  const { projects: _all, selection: _selection, ...work } = await getWorkContent({ draft });
  void _all;
  void _selection;
  // `published` = how many projects All Work lists: the closing line's {count} (published ones, also in the draft preview).
  const [selected, published, collaborations, footer, contact] = await Promise.all([getSelectedWork({ draft }), getWorkContent().then((w) => w.projects.length), getCollaborationsContent({ draft }), getFooterSection({ draft }), getContactContent({ draft })]);
  const archive = <LazyRedLine content={toRedLineContent(work, published)} projects={selected.map((p) => toRedLineProject(p))} />;
  const orbit = <LazyOrbit content={lens} services={services} variant="A" id="services" world={resolveWorld(lens, services.map((s) => s.id))} />;
  if (only) {
    // The pinned (scroll-driven) sections leave room for the fixed header, so they get it in the preview as on the real site.
    const header = <SiteHeader brand={site.brand} nav={site.nav} />;
    const one = {
      site: <div className="h-[130px] bg-black"><SiteHeader brand={site.brand} nav={site.nav} /></div>,
      hero: <HeroThreeWorlds hero={hero} />,
      corridor: <>{header}<LazyCorridor content={corridor} /></>,
      statement: <LazyStatement statement={statement} />,
      featured: <>{header}<LazyAbout content={featured} /></>,
      services: <>{header}{orbit}</>,
      lens: <>{header}{orbit}</>,
      minds: <LazyMinds content={minds} />,
      workIntro: <>{header}{archive}</>,
      collaborations: <LazyCollaborations content={collaborations} />,
      contact: <LazyContact content={contact} />,
      footer: <FooterCompact content={footer} />,
      allWork: null, // not a homepage section: its preview is /admin/preview/work
      careers: null, // not a homepage section: its preview is /admin/preview/careers
    }[only];
    return <main id="top"><AnchorNavigator />{one}</main>;
  }
  return (
    <main id="top">
      <AnchorNavigator />
      <HeroThreeWorlds hero={hero} />
      <LazySection name="corridor" margin="-1px 0px"><LazyCorridor content={corridor} /></LazySection>
      <LazySection name="statement"><LazyStatement statement={statement} /></LazySection>
      <LazySection name="about"><LazyAbout content={featured} /></LazySection>
      <LazySection name="services">{orbit}</LazySection>
      <LazySection name="minds"><LazyMinds content={minds} /></LazySection>
      <LazySection name="work">{archive}</LazySection>
      <LazySection name="closing"><LazyClosing collaborations={collaborations} contact={contact} footer={footer} /></LazySection>
      <LogoSquares settings={site.squares} />
    </main>
  );
}
