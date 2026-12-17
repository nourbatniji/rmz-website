"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import type { AllWorkContent, WorkCategory } from "@/content/work-types";
import type { CategoryFilter } from "@/lib/work-filters";
import { responsiveImg } from "@/lib/media/responsive";
import "./all-work.css";

/** One card: what the page needs of a published project. */
export type AllWorkCard = {
  slug: string;
  name: string;
  category: WorkCategory;
  /** The small line under the name: the project's tag (e.g. "Photo shoot"), or its discipline when it has none. The category itself is the section heading. */
  line: string;
  cover: { src: string; width?: number; height?: number } | null;
  /** CSS object-position of the cover's focal point (used where the cover is cropped: very tall covers on phones). */
  focus?: string;
};

type Props = {
  content: AllWorkContent;
  /** The categories in page order, with their labels (from categoryFilters; "all" is skipped). */
  categories: CategoryFilter[];
  cards: AllWorkCard[];
  empty: { title: string; body: string; contact: { label: string; href: string } };
};

/** Shape of a card without a usable cover (missing, no size, or failed to load): a plain 4:3 frame. */
const NO_COVER = 4 / 3;
/** Cards above the fold load straight away; the rest load as they come near the screen. Counted across the categories. */
const EAGER = 6;
/** A cover narrower than this (width:height) is a reel (upright video cover, about 9:16). 4:5 posts stay ordinary cards. */
const REEL = 0.7;
/** The category whose natural rows are taller, so about four covers fit across (covers keep their own shape; phones keep one column). */
const FOUR_ACROSS: WorkCategory = "photo";

const ratioOf = (c: AllWorkCard["cover"]) => (c && c.width && c.height ? c.width / c.height : NO_COVER);
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const isReel = (c: AllWorkCard) => ratioOf(c.cover) < REEL;

/** A card and its position on the whole page (for EAGER). */
type Item = { card: AllWorkCard; i: number };
/** Part of a category: covers in natural rows, or a run of reels that takes a whole row. */
type Segment = { kind: "rows" | "reels"; items: Item[] };
/** A category on the page: its anchor (/work#campaigns), label, count and projects. */
type Group = { id: WorkCategory; anchor: string; label: string; count: number; segments: Segment[] };

/** A category's cards in order: every run of two or more reels becomes a full row of its own; everything else (a lone reel included) flows in natural rows. */
function segmentsOf(cards: AllWorkCard[], start: number): Segment[] {
  const out: Segment[] = [];
  let run: Item[] = [];
  const add = (kind: Segment["kind"], items: Item[]) => {
    const last = out[out.length - 1];
    if (kind === "rows" && last?.kind === "rows") last.items.push(...items);
    else out.push({ kind, items });
  };
  const flush = () => {
    if (run.length > 1) add("reels", run);
    else if (run.length === 1) add("rows", run);
    run = [];
  };
  cards.forEach((card, k) => {
    const item = { card, i: start + k };
    if (isReel(card)) run.push(item);
    else {
      flush();
      add("rows", [item]);
    }
  });
  flush();
  return out;
}

/** "Branding & Identity" → "branding-identity" (the category id when the label has no letters or digits). */
const anchorOf = (label: string, id: string) =>
  label
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || id;

/** The categories that have projects, in page order, each with its projects in the Projects order. */
function groupsOf(categories: CategoryFilter[], cards: AllWorkCard[]): Group[] {
  const out: Group[] = [];
  let start = 0;
  for (const c of categories) {
    if (c.id === "all") continue;
    const list = cards.filter((x) => x.category === c.id);
    if (list.length === 0) continue;
    out.push({ id: c.id, anchor: anchorOf(c.label, c.id), label: c.label, count: list.length, segments: segmentsOf(list, start) });
    start += list.length;
  }
  return out;
}

const projects = (n: number) => (n === 1 ? "project" : "projects");

/**
 * All Work (/work), approved design "G — Categories" (Dec 2026): every published project, grouped by category.
 * Header: the small red label, the big heading and one square box per category that jumps to its section (/work#campaigns…). The categories
 * come in the order and with the labels of the Selected work filters (dashboard → Website → Selected work → Filters); a category with no
 * published project is left out. Each category: its name and count, then its projects.
 * Covers keep their own shape, as in "C — Natural Rows": rows of equal height in which each card grows in proportion to its cover's
 * width:height, so a full row is justified edge to edge and a category's last row keeps the target height. Reels (upright ~9:16 covers) that
 * follow one another are gathered into one full row instead; on phones and tablets that row swipes sideways. Phones: one column, covers taller
 * than 4:5 are cropped to 4:5 around the cover's focal point.
 * Name below the picture, the project's tag under it; on hover / focus that line changes to "View project ↗" (both lines share one place, so
 * nothing moves, and the tag stays readable by assistive technology). Every card is one link to /work/[slug].
 */
export function AllWork({ content, categories, cards, empty }: Props) {
  const groups = groupsOf(categories, cards);
  const total = cards.length;
  const kicker = content.label?.trim();
  const title = (
    <>
      {content.headingLead} {content.headingEmphasis && <span className="t-italic">{content.headingEmphasis}</span>}
    </>
  );

  return (
    <main id="top" className="aw">
      <header className="aw-head">
        {kicker && <p className="aw-kicker">{kicker}</p>}
        <h1 className="t-display aw-h1">
          {title}
          {total > 0 && (
            <sup className="aw-total">
              <span className="sr-only">, </span>
              {total}
              <span className="sr-only"> projects</span>
            </sup>
          )}
        </h1>
        {content.intro && <p className="t-body aw-intro">{content.intro}</p>}
      </header>

      {total === 0 ? (
        <section className="aw-empty" aria-label={empty.title}>
          <p className="t-display aw-empty-t">{empty.title}</p>
          {empty.body && <p className="t-body aw-intro">{empty.body}</p>}
          <a className="aw-pill is-on" href={empty.contact.href}>
            {empty.contact.label}
          </a>
        </section>
      ) : (
        <>
          <nav aria-label="Project categories" className="aw-cats">
            {groups.map((g) => (
              <a key={g.id} href={`#${g.anchor}`} className="aw-cat-link">
                {g.label}
                <span className="aw-cat-n">
                  <span className="sr-only">, </span>
                  {g.count}
                  <span className="sr-only"> {projects(g.count)}</span>
                </span>
              </a>
            ))}
          </nav>

          {groups.map((g) => (
            <section key={g.id} id={g.anchor} className="aw-sec" aria-labelledby={`${g.anchor}-title`}>
              <h2 id={`${g.anchor}-title`} className="aw-h2">
                {g.label}
                <span className="aw-h2-n">
                  <span className="sr-only">, </span>
                  {g.count}
                  <span className="sr-only"> {projects(g.count)}</span>
                </span>
              </h2>
              <div className="aw-segs">
                {g.segments.map((s) =>
                  s.kind === "rows" ? (
                    <ul key={s.items[0].card.slug} className={g.id === FOUR_ACROSS ? "aw-grid aw-four" : "aw-grid"}>
                      {s.items.map(({ card, i }) => (
                        <Card key={card.slug} card={card} eager={i < EAGER} four={g.id === FOUR_ACROSS} />
                      ))}
                    </ul>
                  ) : (
                    <ul key={`reels-${s.items[0].card.slug}`} className="aw-reels">
                      {s.items.map(({ card, i }) => (
                        <Card key={card.slug} card={card} eager={i < EAGER} />
                      ))}
                    </ul>
                  ),
                )}
              </div>
            </section>
          ))}
        </>
      )}
    </main>
  );
}

function Card({ card: c, eager, four }: { card: AllWorkCard; eager: boolean; four?: boolean }) {
  const [failed, setFailed] = useState(false);
  const cover = failed ? null : c.cover;
  const r = ratioOf(cover);
  const ar = cover?.width && cover.height ? `${cover.width} / ${cover.height}` : "4 / 3";
  const style = {
    "--r": r3(r),
    "--ar": ar,
    // Phones: anything taller than 4:5 is cropped to 4:5 (reels in their own row keep their shape).
    "--arm": r < 0.8 ? "4 / 5" : ar,
  } as CSSProperties;
  return (
    <li className="aw-item" style={style}>
      <Link href={`/work/${c.slug}`} className="aw-card">
        <span className={`aw-cover ${cover ? "" : "is-empty"}`}>
          {cover && (
            // eslint-disable-next-line @next/next/no-img-element -- uploaded covers of any shape; the frame reserves the space (aspect-ratio)
            <img
              src={cover.src}
              alt=""
              {...responsiveImg(cover.src, `(max-width: 767px) 100vw, ${Math.min(100, Math.ceil((four ? 23 : 15.5) * r * 1.5))}vw`, cover.width)}
              width={cover.width}
              height={cover.height}
              loading={eager ? "eager" : "lazy"}
              fetchPriority={eager ? "high" : undefined}
              decoding="async"
              style={c.focus ? { objectPosition: c.focus } : undefined}
              onError={() => setFailed(true)}
            />
          )}
        </span>
        <span className="aw-name">{c.name}</span>
        <span className="aw-meta">
          <span className="aw-line">{c.line}</span>
          <span className="aw-go" aria-hidden="true">
            View project
            <svg width="9" height="9" viewBox="0 0 9 9" aria-hidden="true">
              <path d="M1 8 8 1M2.5 1H8v5.5" fill="none" stroke="currentColor" strokeWidth="1.1" />
            </svg>
          </span>
        </span>
      </Link>
    </li>
  );
}
