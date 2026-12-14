import { Collaborations } from "@/components/home/collaborations/Collaborations";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { AnchorNavigator } from "@/components/shell/AnchorNavigator";
import type { SectionKey } from "@/lib/admin/section-meta";
import { ContactReveal } from "@/components/home/contact/ContactReveal";
import { ClosingCover } from "@/components/home/footer/ClosingCover";
import { FooterCompact } from "@/components/home/footer/FooterCompact";
import { FooterUnfold } from "@/components/home/footer/FooterUnfold";
import { AboutScrubber } from "@/components/home/about/AboutScrubber";
import { ShowreelCorridor } from "@/components/home/corridor/ShowreelCorridor";
import { HeroThreeWorlds } from "@/components/home/hero/HeroThreeWorlds";
import { ServicesOrbit } from "@/components/home/services-orbit/ServicesOrbit";
import { Minds } from "@/components/home/minds/Minds";
import { StatementRotator } from "@/components/home/statement/StatementRotator";
import { WorkArchive } from "@/components/work/WorkArchive";
import { getContactContent } from "@/lib/content/closing";
import { getCollaborationsContent, getFooterSection, getHomepageContent } from "@/lib/content/homepage";
import { getSelectedWork, getWorkContent } from "@/lib/content/work";

/**
 * Homepage in the approved canvas order:
 * hero → showreel corridor → statement → About (scroll-linked scrubber, Journey V2 layout) → services (orbital lens) → Minds → Selected work (the projects chosen in the dashboard; links to /work/[slug] and to /work) → collaborations → contact form (C01-D aperture reveal, the footer's curtain) → footer.
 * Sections not built yet are compact dev markers (DevSectionPlaceholder, currently none).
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
  const [selected, collaborations, footer, contact] = await Promise.all([getSelectedWork({ draft }), getCollaborationsContent({ draft }), getFooterSection({ draft }), getContactContent({ draft })]);
  const archive = (
    <WorkArchive
      {...work}
      projects={selected.map(({ slug, number, name, category, discipline, year, client, services, palette, image, coverFocus }) => ({ slug, number, name, category, discipline, year, client, services, palette, image, coverFocus }))}
    />
  );
  if (only) {
    // The pinned (scroll-driven) sections leave room for the fixed header, so they get it in the preview as on the real site.
    const header = <SiteHeader brand={site.brand} nav={site.nav} />;
    const one = {
      site: <div className="h-[130px] bg-black"><SiteHeader brand={site.brand} nav={site.nav} /></div>,
      hero: <HeroThreeWorlds hero={hero} />,
      corridor: <>{header}<ShowreelCorridor content={corridor} /></>,
      statement: <StatementRotator statement={statement} />,
      featured: <>{header}<AboutScrubber content={featured} /></>,
      services: <>{header}<ServicesOrbit content={lens} services={services} /></>,
      lens: <>{header}<ServicesOrbit content={lens} services={services} /></>,
      minds: <Minds content={minds} />,
      workIntro: <>{header}{archive}</>,
      collaborations: <Collaborations content={collaborations} />,
      contact: <ContactReveal content={contact} />,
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
      <ShowreelCorridor content={corridor} />
      <StatementRotator statement={statement} />
      <AboutScrubber content={featured} />
      <ServicesOrbit content={lens} services={services} />
      <Minds content={minds} />
      {archive}
      <FooterUnfold cover={<ClosingCover logos={<Collaborations content={collaborations} anchorId={null} />} form={<ContactReveal content={contact} anchorId={null} />} />} coverAnchor="collaborations" formAnchor="contact" content={footer} />
    </main>
  );
}
