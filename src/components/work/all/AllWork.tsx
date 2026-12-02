"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import type { AllWorkContent, WorkCategory } from "@/content/work-types";
import type { CategoryFilter } from "@/lib/work-filters";
import "./all-work.css";

/** One card: what the page needs of a published project. */
export type AllWorkCard = {
  slug: string;
  name: string;
  category: WorkCategory;
  categoryLabel: string;
  cover: { src: string; width?: number; height?: number } | null;
  /** CSS object-position of the cover's focal point (used where the cover is cropped: very tall covers on phones). */
  focus?: string;
};

type Props = {
  content: AllWorkContent;
  filters: CategoryFilter[];
  cards: AllWorkCard[];
  empty: { title: string; body: string; contact: { label: string; href: string } };
};

/** Shape of a card without a usable cover (missing, no size, or failed to load): a plain 4:3 frame. */
const NO_COVER = 4 / 3;
/** Cards above the fold load straight away; the rest load as they come near the screen. */
const EAGER = 6;

const ratioOf = (c: AllWorkCard["cover"]) => (c && c.width && c.height ? c.width / c.height : NO_COVER);
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * All Work (/work), approved proposal "C — Natural Rows".
 * Desktop and tablet: rows of equal height in which every cover keeps its own shape (nothing is cropped) — each card grows in proportion to its
 * cover's width:height, so a full row is justified edge to edge and the last row keeps the target height. Phones: one column, covers taller than
 * 4:5 are cropped to 4:5 around the cover's focal point. Name below the picture, category under it in the italic accent; on hover / focus the
 * category line changes to "View project ↗" (both lines share one place, so nothing moves, and the category stays readable by assistive technology).
 * Every card is one link to /work/[slug]. Filters and counts are derived from the published projects.
 */
export function AllWork({ content, filters, cards, empty }: Props) {
  const [filter, setFilter] = useState<"all" | WorkCategory>("all");
  const shown = filter === "all" ? cards : cards.filter((c) => c.category === filter);
  const total = cards.length;
  const current = filters.find((f) => f.id === filter);
  const title = (
    <>
      {content.headingLead} {content.headingEmphasis && <span className="t-italic">{content.headingEmphasis}</span>}
    </>
  );

  return (
    <main id="top" className="aw">
      <header className="aw-head">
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
          <div role="group" aria-label="Filter projects by category" className="aw-filters">
            {filters.map((f) => (
              <button key={f.id} type="button" className={`aw-pill ${filter === f.id ? "is-on" : ""}`} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}
                <span className="aw-count">{f.count}</span>
              </button>
            ))}
          </div>
          <p className="sr-only" aria-live="polite">
            {filter === "all" ? `Showing all ${shown.length} projects` : `Showing ${shown.length} ${shown.length === 1 ? "project" : "projects"} in ${current?.label ?? ""}`}
          </p>

          <ul className="aw-grid">
            {shown.map((c, i) => (
              <Card key={c.slug} card={c} eager={i < EAGER} />
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

function Card({ card: c, eager }: { card: AllWorkCard; eager: boolean }) {
  const [failed, setFailed] = useState(false);
  const cover = failed ? null : c.cover;
  const r = ratioOf(cover);
  const style = {
    "--r": r3(r),
    "--ar": cover?.width && cover.height ? `${cover.width} / ${cover.height}` : "4 / 3",
    // Phones: anything taller than 4:5 is cropped to 4:5.
    "--arm": r < 0.8 ? "4 / 5" : cover?.width && cover.height ? `${cover.width} / ${cover.height}` : "4 / 3",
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
          <span className="aw-cat">{c.categoryLabel}</span>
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
