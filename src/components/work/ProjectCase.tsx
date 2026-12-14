import Link from "next/link";
import type { CSSProperties } from "react";
import type { WorkContent, WorkProject } from "@/content/work-types";
import { blockRenders, pageOf, sectionNumbers, tagOf } from "@/lib/work-page";
import { PageBlockView, wordEm } from "./CustomBlock";
import { NextCover } from "./NextCover";
import { ProjectMotion } from "./ProjectMotion";
import "./work.css";

/**
 * Work project page (canvas "A · Project page" editorial case study, desktop 1440 + mobile 390), built entirely from blocks:
 * title, facts, rows of pictures and videos, picture + text, text, gallery, colours, credits, logo panel — in the order, sizes and
 * spacing set per project in the dashboard (src/content/work-types.ts › PageBlock). Projects saved before the page was built from
 * blocks are shown through the equivalent blocks (src/lib/work-page.ts › legacyPage), so they look the same.
 * Fixed: the back link at the top and the previous / next project strip at the bottom.
 */

type Props = {
  project: WorkProject;
  prev: WorkProject;
  next: WorkProject;
  contact: WorkContent["contact"];
  seed: number;
  /** Dashboard preview only: tag every block and picture so the editor can outline them and link them to their fields. */
  editing?: boolean;
  /** Dashboard previews: the website-block stage the editor has open ("<section id>:<stage>"). */
  websiteFocus?: string | null;
};

const col = (v: string): CSSProperties => ({ gridColumn: v });

export function ProjectCase({ project: p, prev, next, contact, editing, websiteFocus = null }: Props) {
  // Hidden blocks are left off everywhere. The dashboard preview also draws empty blocks (as a dashed note), so they can be found and filled.
  const blocks = pageOf(p).blocks.filter((b) => (editing ? !b.hidden : blockRenders(b)));
  const nums = sectionNumbers(blocks);
  const hasTitle = blocks.some((b) => b.type === "title");
  // A page with a website presentation carries a large picture of its own, so the next-project name sits a size down (.wk-nk-sm).
  const nextSmall = blocks.some((b) => b.type === "website");
  // The next-project card shows the next project's own next-project picture when it has one (set in its dashboard), otherwise its cover.
  // Either keeps its own shape, so the whole picture shows (NextCover measures pictures saved without a size).
  const nextPic = next.nextImage?.src ? next.nextImage : next.image;
  const nr = nextPic?.width && nextPic?.height ? nextPic.width / nextPic.height : null;
  // Only the first block that shows pictures or video stills loads them at once (high priority); every later picture loads as the visitor nears it.
  const firstMedia = blocks.findIndex((b) => /"(src|poster)":"[^"]+"/.test(JSON.stringify(b)));

  return (
    <div className="wk">
      {/* The dashboard preview shows the final layout: scroll-triggered motion measures the page once and would leave later parts hidden while the editor changes it. */}
      {!editing && <ProjectMotion />}
      <main className="wk-in">
        <section className="wk-top wk-px">
          <Link href="/work" className="t-meta wk-nm wk-back">← All work</Link>
          {!hasTitle && <h1 className="wk-vh">{p.name}</h1>}
        </section>

        {blocks.map((b, i) => (
          <PageBlockView key={b.id} b={b} p={p} num={nums.get(b.id)} editing={editing} websiteFocus={websiteFocus} eager={i === firstMedia} />
        ))}

        <section className="wk-px wk-end">
          <div className="wk-rule wk-end-bar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, paddingTop: 20 }}>
            <Link href={`/work/${prev.slug}`} className="wk-chip">← Previous · {prev.name}</Link>
            <Link href="/work" className="wk-chip">Back to all work</Link>
            <a className="wk-cta" href={contact.href}>{contact.label}</a>
          </div>
          <Link href={`/work/${next.slug}`} className="wk-g12 wk-next" style={{ marginTop: 32 }} aria-label={`Next project ${next.number} ${next.name}`}>
            <div style={col("1 / span 6")}>
              <p className="t-meta wk-nm" style={{ color: "var(--color-red)" }}>Next project · {next.number}</p>
              <p className={`t-display wk-nk${nextSmall ? " wk-nk-sm" : ""}`} style={{ "--wk-nem": wordEm(next.name).toFixed(3), marginTop: 16 } as CSSProperties}>{next.name}</p>
              <p className="t-meta wk-nm" style={{ marginTop: 16, fontSize: 11 }}>{[next.discipline, tagOf(next)].filter((s) => s.trim()).join(" · ")}{"\u00a0→"}</p>
            </div>
            {nextPic ? (
              <NextCover src={nextPic.src} ratio={nr} />
            ) : (
              <div className="wk-ph flat" style={{ ...col("7 / span 6"), aspectRatio: "16 / 10" }} />
            )}
          </Link>
        </section>
      </main>
    </div>
  );
}
