"use client";

import { useId, useState } from "react";
import type { PageBlock } from "@/content/work-types";
import { BLOCK_PRESETS, blockTitle, makeBlock, spansOf } from "@/lib/work-blocks";
import { inputCls } from "./form/FormFields";

/** A small drawing of what a preset makes. */
function PresetIcon({ presetId }: { presetId: string }) {
  const b = BLOCK_PRESETS.find((p) => p.id === presetId)?.make();
  if (!b) return null;
  if (b.type === "row") {
    const tall = b.ratio === "9:16" || b.ratio === "4:5";
    return (
      <span aria-hidden className={`flex w-full gap-0.5 ${tall ? "h-9" : "h-6 self-center"}`}>
        {spansOf(b.columns).map((s, i) => (
          <span key={i} className={`rounded-sm ${b.cells[i]?.kind === "empty" ? "" : "bg-fg/30"}`} style={{ flex: s }} />
        ))}
      </span>
    );
  }
  const lines: Record<string, string[]> = {
    title: ["h-3 w-4/5 bg-fg/45", "h-1 w-1/3 bg-accent/60"],
    facts: ["h-1 w-full bg-fg/25", "h-1.5 w-3/4 bg-fg/40"],
    split: [],
    text: ["h-1.5 w-1/3 bg-accent/70", "h-1 w-full bg-fg/25", "h-1 w-4/5 bg-fg/25"],
    gallery: [],
    colours: [],
    credits: ["h-1 w-1/2 bg-fg/25", "h-1 w-2/3 bg-fg/25", "h-1 w-1/3 bg-fg/25"],
    brand: [],
  };
  if (b.type === "split")
    return (
      <span aria-hidden className="flex h-9 w-full gap-1">
        <span className="w-2/5 rounded-sm bg-fg/30" />
        <span className="grid flex-1 content-center gap-1"><span className="h-1.5 w-1/2 rounded-sm bg-accent/70" /><span className="h-1 rounded-sm bg-fg/25" /></span>
      </span>
    );
  if (b.type === "gallery")
    return (
      <span aria-hidden className="grid h-9 w-full grid-cols-3 gap-0.5">
        <span className="col-span-3 rounded-sm bg-fg/30" /><span className="rounded-sm bg-fg/30" /><span className="rounded-sm bg-fg/30" /><span className="rounded-sm bg-fg/30" />
      </span>
    );
  if (b.type === "colours" || b.type === "brand")
    return (
      <span aria-hidden className="flex h-9 w-full gap-0.5">
        {b.type === "brand" && <span className="w-1/2 rounded-sm bg-[#F3E8CC] ring-1 ring-fg/15" />}
        <span className="flex-1 rounded-sm bg-[#FFCA26]" /><span className="flex-1 rounded-sm bg-[#D52518]" /><span className="flex-1 rounded-sm bg-fg/70" />
      </span>
    );
  return (
    <span aria-hidden className="grid h-9 w-full content-center gap-1">
      {(lines[b.type] ?? []).map((c, i) => <span key={i} className={`rounded-sm ${c}`} />)}
    </span>
  );
}

/**
 * "Add a block": every kind of block the page is made of, each a starting point (columns, shapes and sizes can all be changed afterwards).
 * `after` = the block it goes after (null = at the end); without `fixedAfter` the editor chooses it.
 */
export function AddBlockMenu({ blocks, onInsert, fixedAfter, onClose }: { blocks: PageBlock[]; onInsert: (block: PageBlock, after: string | null) => void; fixedAfter?: string | null; onClose?: () => void }) {
  const selectId = useId();
  const [after, setAfter] = useState<string>("@end");
  const groups = [...new Set(BLOCK_PRESETS.map((p) => p.group))];
  const add = (presetId: string) => {
    const b = makeBlock(presetId, blocks.map((x) => x.id));
    if (!b) return;
    onInsert(b, fixedAfter !== undefined ? fixedAfter : after === "@end" ? null : after);
  };
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border border-dashed border-accent/40 bg-accent/[0.03] p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">Add a block</p>
          <p className="text-xs text-fg/55">Each one is a starting point: its columns, shapes, width and spacing can all be changed afterwards.</p>
        </div>
        {onClose && (
          <button type="button" className="text-xs font-semibold text-fg/60 hover:text-fg" onClick={onClose}>
            Close
          </button>
        )}
      </div>
      {fixedAfter === undefined && (
        <div className="grid gap-1.5">
          <label htmlFor={selectId} className="text-[13px] font-semibold">
            Put it after
          </label>
          <select id={selectId} className={inputCls} value={after} onChange={(e) => setAfter(e.target.value)}>
            <option value="">The top of the page</option>
            {blocks.map((b, i) => (
              <option key={b.id} value={b.id}>
                {i + 1}. {blockTitle(b)}
                {b.hidden ? " (hidden)" : ""}
              </option>
            ))}
            <option value="@end">The end of the page</option>
          </select>
        </div>
      )}
      {groups.map((g) => (
        <div key={g} className="grid gap-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-fg/50">{g}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {BLOCK_PRESETS.filter((p) => p.group === g).map((p) => (
              <button key={p.id} type="button" onClick={() => add(p.id)} className="grid min-h-[88px] content-start gap-1.5 rounded-lg border border-fg/15 bg-white p-2.5 text-left hover:border-accent hover:bg-accent/[0.04]">
                <PresetIcon presetId={p.id} />
                <span className="text-sm font-semibold leading-tight">{p.label}</span>
                <span className="text-xs leading-snug text-fg/55">{p.about}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
