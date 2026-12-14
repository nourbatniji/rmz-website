"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

/** What the list needs of a role. */
export type PositionRow = { id: string; title: string; discipline: string; location: string; type: string };

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * /careers → Open positions: the discipline boxes (only when roles span more than one discipline) and one row per role. Each row is one
 * link to the role's page. Desktop: role, discipline, location and type in columns; the row's rule turns red on hover. Phones: the title
 * with one line of details under it. Used only when at least one role is listed (CareersPage shows the no-roles layout otherwise).
 */
export function OpenPositions({ heading, jobs }: { heading: string; jobs: PositionRow[] }) {
  const disciplines = useMemo(() => {
    const counts = new Map<string, number>();
    for (const j of jobs) counts.set(j.discipline, (counts.get(j.discipline) ?? 0) + 1);
    return [...counts.entries()].map(([name, count]) => ({ name, count }));
  }, [jobs]);
  const [filter, setFilter] = useState<string | null>(null);
  const shown = filter ? jobs.filter((j) => j.discipline === filter) : jobs;

  return (
    <section className="cr-pos" id="positions" aria-labelledby="cr-pos-title">
      <div className="cr-pos-hd">
        <h2 id="cr-pos-title" className="cr-h2">
          {heading}
          {jobs.length > 0 && (
            <span className="cr-h2-n">
              <span className="cr-sr">, </span>
              {pad(jobs.length)}
            </span>
          )}
        </h2>
        {disciplines.length > 1 && (
          <div className="cr-chips" role="group" aria-label="Show roles by discipline">
            <button type="button" className="cr-chip" aria-pressed={filter === null} onClick={() => setFilter(null)}>
              All <span>{pad(jobs.length)}</span>
            </button>
            {disciplines.map((d) => (
              <button key={d.name} type="button" className="cr-chip" aria-pressed={filter === d.name} onClick={() => setFilter(filter === d.name ? null : d.name)}>
                {d.name} <span>{pad(d.count)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="cr-cols" aria-hidden="true">
        <span className="cr-lb">Role</span>
        <span className="cr-lb">Discipline</span>
        <span className="cr-lb">Location</span>
        <span className="cr-lb">Type</span>
        <span />
      </div>
      <ul className="cr-list">
        {shown.map((j) => (
          <li key={j.id}>
            <Link className="cr-row" href={`/careers/${j.id}`}>
              <b>{j.title}</b>
              <span className="cr-c">{j.discipline}</span>
              <span className="cr-c">{j.location}</span>
              <span className="cr-c">{j.type}</span>
              <span className="cr-m">{[j.discipline, j.location, j.type].filter(Boolean).join(" · ")}</span>
              <span className="cr-go">
                <span>View</span>
                <i aria-hidden="true">→</i>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
