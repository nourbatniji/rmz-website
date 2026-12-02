"use client";

import { useState } from "react";
import { phoneRows } from "@/content/collab-types";
import { btnCls, FieldShell, iconBtnCls } from "./FormFields";

type Rows = { top: string[]; bottom: string[] };
type Item = { id: string; name: string; thumb: string | null };

/**
 * Two lanes of entries (the phone rows of the Collaborations logos): drag a logo along its row or into the other one. The arrow buttons on each logo
 * do the same without a mouse. `value: null` = automatic (the first half of the list on top); the first move saves the arrangement shown.
 */
export function RowsField({ label, help, error, lanes, items, value, onChange }: { label: string; help?: string; error?: string; lanes: [string, string]; items: Item[]; value: Rows | null; onChange: (v: Rows | null) => void }) {
  const [top, bottom] = phoneRows(items.map((i) => i.id), value);
  const rows = [top, bottom];
  const byId = new Map(items.map((i) => [i.id, i]));
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ lane: number; at: number } | null>(null);

  /** Put `id` at position `at` of `lane` (positions counted before the move). */
  const move = (id: string, lane: number, at: number) => {
    const from = rows[lane].indexOf(id);
    const next = rows.map((r) => r.filter((x) => x !== id));
    const i = from !== -1 && from < at ? at - 1 : at;
    next[lane].splice(Math.max(0, Math.min(i, next[lane].length)), 0, id);
    onChange({ top: next[0], bottom: next[1] });
  };
  const end = () => {
    setDragId(null);
    setDrop(null);
  };

  return (
    <FieldShell label={label} help={help} error={error}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {rows.map((ids, lane) => (
          <div key={lane} className="grid gap-1.5">
            <p className="text-xs font-semibold text-fg/70">{lanes[lane]}</p>
            <ol
              aria-label={lanes[lane]}
              className={`flex min-h-[104px] flex-wrap content-start items-stretch gap-2 rounded-lg border-2 border-dashed p-2 transition-colors ${dragId ? "border-accent/50 bg-accent/[0.04]" : "border-fg/15 bg-fg/[0.02]"}`}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                if (e.target === e.currentTarget) setDrop({ lane, at: ids.length });
              }}
              onDrop={(e) => {
                e.preventDefault();
                const id = dragId ?? e.dataTransfer.getData("text/plain");
                if (id && drop) move(id, drop.lane, drop.at);
                end();
              }}
            >
              {ids.map((id, i) => {
                const it = byId.get(id);
                if (!it) return null;
                const marker = drop && drop.lane === lane && drop.at === i && dragId !== id;
                return (
                  <li
                    key={id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", id);
                      e.dataTransfer.effectAllowed = "move";
                      setDragId(id);
                    }}
                    onDragEnd={end}
                    onDragOver={(e) => {
                      if (!dragId) return;
                      e.preventDefault();
                      e.stopPropagation();
                      const r = e.currentTarget.getBoundingClientRect();
                      setDrop({ lane, at: i + (e.clientX > r.left + r.width / 2 ? 1 : 0) });
                    }}
                    className={`relative grid w-[112px] cursor-grab gap-1 rounded-md border bg-white p-1.5 active:cursor-grabbing ${dragId === id ? "border-accent opacity-40" : "border-fg/15"}`}
                  >
                    {marker && <span aria-hidden className="absolute -left-[7px] bottom-1 top-1 w-[3px] rounded-full bg-accent" />}
                    {drop && drop.lane === lane && drop.at === i + 1 && i === ids.length - 1 && dragId !== id && <span aria-hidden className="absolute -right-[7px] bottom-1 top-1 w-[3px] rounded-full bg-accent" />}
                    <span className="flex h-10 items-center justify-center overflow-hidden rounded bg-ink px-1.5">
                      {it.thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element -- the partner's own artwork, small
                        <img src={it.thumb} alt="" draggable={false} className="max-h-8 max-w-full object-contain" />
                      ) : (
                        <span className="truncate text-[11px] font-semibold text-cream">{it.name}</span>
                      )}
                    </span>
                    <span className="truncate text-[11px] font-medium text-fg/75" title={it.name}>
                      {it.name}
                    </span>
                    <span className="flex justify-between gap-1">
                      <button type="button" className={`${iconBtnCls} h-6 w-6`} aria-label={`Move ${it.name} earlier in the ${lanes[lane]}`} disabled={i === 0} onClick={() => move(id, lane, i - 1)}>
                        ←
                      </button>
                      <button type="button" className={`${iconBtnCls} h-6 w-6`} aria-label={`Move ${it.name} to the ${lanes[1 - lane]}`} onClick={() => move(id, 1 - lane, rows[1 - lane].length)}>
                        {lane === 0 ? "↓" : "↑"}
                      </button>
                      <button type="button" className={`${iconBtnCls} h-6 w-6`} aria-label={`Move ${it.name} later in the ${lanes[lane]}`} disabled={i === ids.length - 1} onClick={() => move(id, lane, i + 2)}>
                        →
                      </button>
                    </span>
                  </li>
                );
              })}
              {!ids.length && <li className="self-center px-2 text-xs text-fg/45">Drop logos here</li>}
            </ol>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-fg/55">{value ? "Arranged by hand. Logos you add later join the shorter row." : "Automatic: the first half of the logo list on top, the rest below."}</p>
          <button type="button" className={btnCls} disabled={!value} onClick={() => onChange(null)}>
            Arrange automatically
          </button>
        </div>
      </div>
    </FieldShell>
  );
}
