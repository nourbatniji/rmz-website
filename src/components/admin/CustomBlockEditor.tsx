"use client";

import { useId, useState } from "react";
import type { ImageRef } from "@/content/types";
import type { BlockRatio, PageBlock, PageCell, TextParts } from "@/content/work-types";
import { naturalSort, uploadFile } from "@/lib/admin/upload-client";
import { BACKGROUNDS, cellKind, COLUMN_PRESETS, PHONE_SPACES, RATIOS, SPACES, spansOf, TOKENS_HELP, WIDTHS, withoutOwnShape } from "@/lib/work-blocks";
import { btnCls, inputCls } from "./form/FormFields";
import { ImageField } from "./form/ImageField";
import type { Errors, Obj } from "./form/spec";
import { VideoField } from "./form/VideoField";
import type { WebsitePresentation } from "@/content/website-presentation";
import { WebsiteEditor } from "./website/WebsiteEditor";

/**
 * Everything about one block of the project page: what is in it (pictures, videos, words) and how it sits on the page
 * (columns, frame shapes, width, spacing, band colour, phones, motion). Every size is a choice from a fixed list, never a typed pixel value.
 */

type Patch = Partial<Record<string, unknown>>;
type SetFn = (patch: Patch) => void;

/** A row of buttons, one pressed. */
function Choice<T extends string | number>({ label, hint, value, options, onPick }: { label: string; hint?: string; value: T; options: { value: T; label: string; hint?: string }[]; onPick: (v: T) => void }) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <p id={id} className="text-[13px] font-semibold">
        {label}
      </p>
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={value === o.value}
            title={o.hint}
            onClick={() => onPick(o.value)}
            className={`min-h-8 rounded-md border px-2.5 py-1 text-xs font-semibold ${value === o.value ? "border-accent bg-accent text-white" : "border-fg/20 bg-white hover:border-fg/50"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      {hint && <p className="text-xs text-fg/55">{hint}</p>}
    </div>
  );
}

function Text({ label, value, onChange, placeholder, help, rows, max }: { label: string; value: string | undefined; onChange: (v: string) => void; placeholder?: string; help?: string; rows?: number; max?: number }) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </label>
      {rows ? (
        <textarea id={id} rows={rows} maxLength={max} className={inputCls} value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} type="text" maxLength={max} className={inputCls} value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
      {help && <p className="text-xs text-fg/55">{help}</p>}
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function RatioPicker({ label, value, onPick, inherit, hint }: { label: string; value: BlockRatio | undefined; onPick: (v: BlockRatio | undefined) => void; inherit?: string; hint?: string }) {
  return (
    <div className="grid gap-1.5">
      <p className="text-[13px] font-semibold">{label}</p>
      <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
        {inherit && (
          <button type="button" aria-pressed={value === undefined} onClick={() => onPick(undefined)} className={`min-h-8 rounded-md border px-2.5 py-1 text-xs font-semibold ${value === undefined ? "border-accent bg-accent text-white" : "border-fg/20 bg-white hover:border-fg/50"}`}>
            {inherit}
          </button>
        )}
        {RATIOS.map((r) => {
          const on = value === r.value;
          const shape = r.value === "auto" ? undefined : r.value.replace(":", " / ");
          return (
            <button key={r.value} type="button" aria-pressed={on} title={r.hint} onClick={() => onPick(r.value)} className={`grid min-w-[54px] justify-items-center gap-1 rounded-md border px-1.5 py-1.5 ${on ? "border-accent bg-accent/10" : "border-fg/20 bg-white hover:border-fg/50"}`}>
              <span aria-hidden className={`block h-5 max-w-[42px] rounded-[2px] border-2 ${on ? "border-accent" : "border-fg/45"} ${shape ? "" : "w-4 border-dashed"}`} style={shape ? { aspectRatio: shape } : undefined} />
              <span className="text-[11px] font-semibold">{r.label}</span>
            </button>
          );
        })}
      </div>
      {hint && <p className="text-xs text-fg/55">{hint}</p>}
    </div>
  );
}

/** Column spans of a row: a preset, or each cell's span set by hand (at most 12 in all, up to 6 cells). */
function ColumnsEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const spans = spansOf(value);
  const used = spans.reduce((a, b) => a + b, 0);
  const setSpan = (i: number, s: number) => {
    const next = spans.map((x, j) => (j === i ? s : x));
    if (s >= 1 && next.reduce((a, b) => a + b, 0) <= 12) onChange(next.join("-"));
  };
  return (
    <div className="grid gap-2">
      <p className="text-[13px] font-semibold">Columns</p>
      <div role="group" aria-label="Column presets" className="flex flex-wrap gap-1.5">
        {COLUMN_PRESETS.map((c) => {
          const on = value === c.value;
          return (
            <button key={c.value} type="button" aria-pressed={on} aria-label={`${c.value.replace(/-/g, " / ")}: ${c.hint}`} title={c.hint} onClick={() => onChange(c.value)} className={`grid w-[74px] gap-1 rounded-md border p-1.5 ${on ? "border-accent bg-accent/10" : "border-fg/20 bg-white hover:border-fg/50"}`}>
              <span aria-hidden className="flex h-4 gap-0.5">
                {c.value.split("-").map((s, i) => (
                  <span key={i} className={`rounded-sm ${on ? "bg-accent" : "bg-fg/30"}`} style={{ flex: Number(s) }} />
                ))}
              </span>
              <span className="text-[11px] font-semibold">{c.value.replace(/-/g, "/")}</span>
            </button>
          );
        })}
      </div>
      <div className="grid gap-1.5 rounded-lg border border-fg/10 bg-fg/[0.02] p-2">
        <p className="text-xs text-fg/60">Or set each column by hand · {used} of 12 used</p>
        <div className="flex flex-wrap items-center gap-2">
          {spans.map((s, i) => (
            <span key={i} className="inline-flex items-center gap-1 rounded-md border border-fg/20 bg-white px-1.5 py-1 text-xs">
              <span className="font-semibold">#{i + 1}</span>
              <button type="button" className="h-6 w-6 rounded border border-fg/20" aria-label={`Column ${i + 1} narrower`} disabled={s <= 1} onClick={() => setSpan(i, s - 1)}>
                −
              </button>
              <span className="w-5 text-center font-semibold">{s}</span>
              <button type="button" className="h-6 w-6 rounded border border-fg/20" aria-label={`Column ${i + 1} wider`} disabled={used >= 12} onClick={() => setSpan(i, s + 1)}>
                +
              </button>
            </span>
          ))}
          <button type="button" className={btnCls} disabled={used >= 12 || spans.length >= 6} onClick={() => onChange([...spans, Math.min(12 - used, 3)].join("-"))}>
            + Column
          </button>
          <button type="button" className={btnCls} disabled={spans.length <= 1} onClick={() => onChange(spans.slice(0, -1).join("-"))}>
            − Last column
          </button>
        </div>
      </div>
    </div>
  );
}

const POSITIONS = [
  { value: "50% 50%", label: "Centre" },
  { value: "50% 15%", label: "Top" },
  { value: "50% 85%", label: "Bottom" },
  { value: "15% 50%", label: "Left" },
  { value: "85% 50%", label: "Right" },
];
const KIND_LABEL = { image: "Picture", video: "Video", text: "Text", empty: "Empty" } as const;

/** One picture / video / paragraph / empty space, with the same tag ("4.2") as in the live preview. */
function CellEditor({ cell, onChange, sid, tag, fallback, kinds, allowBelow, allowDrop, onActive, flashId }: { cell: PageCell; onChange: (c: PageCell) => void; sid: string; tag: string; fallback: BlockRatio; kinds: (keyof typeof KIND_LABEL)[]; allowBelow?: boolean; allowDrop?: boolean; onActive?: (id: string | null) => void; flashId?: string | null }) {
  const kind = cellKind(cell);
  const set = (patch: Partial<PageCell>) => {
    const next: PageCell = { ...cell, ...patch };
    for (const k of Object.keys(next) as (keyof PageCell)[]) if (next[k] === undefined || next[k] === null || next[k] === "") delete next[k];
    onChange(next);
  };
  const crop = (cell.ratio ?? fallback) !== "auto";
  return (
    <div
      id={`slot-${sid}`}
      onMouseEnter={() => onActive?.(sid)}
      onMouseLeave={() => onActive?.(null)}
      onFocusCapture={() => onActive?.(sid)}
      onBlurCapture={() => onActive?.(null)}
      className={`grid min-w-0 scroll-mt-44 grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border border-fg/15 bg-white p-3 transition-shadow ${flashId === sid ? "ring-4 ring-accent/60" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span aria-hidden className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full bg-accent px-2 text-sm font-bold text-white">
          {tag}
        </span>
        {cell.ratio && (kind === "image" || kind === "video") && (
          <span className="rounded bg-fg/8 px-1.5 py-0.5 text-[11px] font-semibold text-fg/70">{cell.ratio === "auto" ? "Own shape: uncropped" : `Own shape ${RATIOS.find((r) => r.value === cell.ratio)?.label ?? cell.ratio}`}</span>
        )}
        <div role="group" aria-label={`${tag}: what it holds`} className="ml-auto flex flex-wrap rounded-md border border-fg/20 p-0.5">
          {kinds.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => onChange(k === kind ? cell : { kind: k, ...(cell.ratio ? { ratio: cell.ratio } : {}), ...(cell.drop ? { drop: true } : {}) })} className={`rounded px-2.5 py-1 text-xs font-semibold ${kind === k ? "bg-fg text-white" : "text-fg/70 hover:bg-fg/5"}`}>
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
      </div>
      {kind === "image" && <ImageField label={`Picture ${tag}`} value={(cell.image as Obj | undefined) ?? null} onChange={(v) => set({ kind: "image", image: v ? (v as ImageRef) : null })} removeLabel="Clear" emptyText="Drop a picture here" />}
      {kind === "video" && (
        <>
          <VideoField label={`Video ${tag}`} help="MP4 or WebM, up to 100 MB. Its own size is saved, so “Own shape” shows it uncropped." value={cell.video?.src ? (cell.video as Obj) : null} onChange={(v) => set({ kind: "video", video: v ? { ...(v as { src: string; width?: number; height?: number }), ...(cell.video?.poster ? { poster: cell.video.poster } : {}) } : cell.video?.poster ? { poster: cell.video.poster } : null })} />
          <ImageField
            label={`Cover picture for ${tag} (optional)`}
            help="Shown before the video plays, or in its place until the video is uploaded."
            value={cell.video?.poster ? { src: cell.video.poster, alt: "" } : null}
            noAlt
            removeLabel="Remove cover"
            onChange={(v) => {
              const src = v && typeof v.src === "string" ? v.src : "";
              const { poster: _old, ...rest } = cell.video ?? {};
              void _old;
              const video = src ? { ...rest, poster: src } : rest;
              set({ kind: "video", video: Object.keys(video).length ? video : null });
            }}
          />
          {!cell.video?.src && <Text label="Label while the video is missing" value={cell.label} onChange={(v) => set({ label: v })} placeholder="Video placeholder" max={600} />}
        </>
      )}
      {kind === "text" && (
        <>
          <Text label={`Text ${tag}`} rows={4} value={cell.text} onChange={(v) => set({ kind: "text", text: v })} help={TOKENS_HELP} max={4000} />
          <Choice label="Text size" value={cell.textSize ?? "m"} options={[{ value: "s", label: "Small" }, { value: "m", label: "Normal" }, { value: "l", label: "Large" }, { value: "xl", label: "Extra large" }]} onPick={(v) => set({ textSize: v === "m" ? undefined : v })} />
          <Choice label="Text align" value={cell.textAlign ?? "left"} options={[{ value: "left", label: "Left" }, { value: "center", label: "Centre" }, { value: "right", label: "Right" }]} onPick={(v) => set({ textAlign: v === "left" ? undefined : v })} />
        </>
      )}
      {kind === "empty" && <p className="text-xs text-fg/55">These columns stay empty (on phones nothing is shown).</p>}
      {(kind === "image" || kind === "video") && (
        <details className="rounded-lg border border-fg/10 px-3 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-fg/70">Shape, frame and position</summary>
          <div className="mt-3 grid gap-3">
            <RatioPicker label="Frame shape" value={cell.ratio} inherit="Same as the block" onPick={(v) => set({ ratio: v })} />
            {kind === "image" && <Choice label="Shown inside" value={cell.device ?? "none"} options={[{ value: "none", label: "Nothing" }, { value: "browser", label: "Browser window" }, { value: "phone", label: "Phone" }]} onPick={(v) => set({ device: v === "none" ? undefined : v })} />}
            {cell.device === "browser" && <Text label="Browser window label" value={cell.label} onChange={(v) => set({ label: v })} max={600} />}
            {kind === "image" && crop && cell.image?.src && <Choice label="Keep in the frame" hint="The frame crops this picture; choose what must stay visible." value={cell.position ?? "50% 50%"} options={POSITIONS} onPick={(v) => set({ position: v === "50% 50%" ? undefined : v })} />}
            {allowDrop && <Check label="Push it down (staggered row)" checked={!!cell.drop} onChange={(v) => set({ drop: v || undefined })} />}
          </div>
        </details>
      )}
      {allowBelow && kind !== "empty" && (
        <div className="grid gap-2 border-t border-fg/10 pt-2">
          {cell.below ? (
            <>
              <CellEditor cell={cell.below} onChange={(b) => set({ below: b })} sid={`${sid}b`} tag={`${tag}b`} fallback={fallback} kinds={["image", "video", "text"]} onActive={onActive} flashId={flashId} />
              <button type="button" className={`${btnCls} justify-self-start`} onClick={() => set({ below: undefined })}>
                Remove the one under it
              </button>
            </>
          ) : (
            <button type="button" className={`${btnCls} justify-self-start`} onClick={() => set({ below: { kind: "image" } })}>
              + Add one under it (same columns)
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** A list of small rows (facts, colours, credits) with add, remove and move. */
function Rows<T>({ items, onChange, blank, max, noun, render }: { items: T[]; onChange: (v: T[]) => void; blank: () => T; max: number; noun: string; render: (it: T, set: (v: T) => void, i: number) => React.ReactNode }) {
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div className="grid gap-2">
      {items.map((it, i) => (
        <div key={i} className="grid gap-2 rounded-lg border border-fg/15 bg-white p-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="grid min-w-0 gap-2">{render(it, (v) => onChange(items.map((x, j) => (j === i ? v : x))), i)}</div>
          <div className="flex items-start gap-1">
            <button type="button" className={btnCls} aria-label={`Move ${noun} ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>
              ↑
            </button>
            <button type="button" className={btnCls} aria-label={`Move ${noun} ${i + 1} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
              ↓
            </button>
            <button type="button" className={btnCls} aria-label={`Remove ${noun} ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))}>
              ✕
            </button>
          </div>
        </div>
      ))}
      <button type="button" className={`${btnCls} justify-self-start`} disabled={items.length >= max} onClick={() => onChange([...items, blank()])}>
        + Add {noun}
      </button>
    </div>
  );
}

function WordsEditor({ b, set }: { b: TextParts; set: SetFn }) {
  return (
    <>
      <Text label="Big line (optional)" rows={2} value={b.display} onChange={(v) => set({ display: v })} help="Set in the big display type; the last word gets the italic accent." max={4000} />
      <Text label="Large text (optional)" rows={4} value={b.lead} onChange={(v) => set({ lead: v })} help={`Light, large type, like The brief. Leave an empty line between paragraphs. ${TOKENS_HELP}`} max={20000} />
      <Text label="Body text (optional)" rows={4} value={b.body} onChange={(v) => set({ body: v })} help="Normal size. Leave an empty line between paragraphs." max={20000} />
      <Text label="Numbered list (optional)" rows={4} value={(b.items ?? []).join("\n")} onChange={(v) => set({ items: v.split("\n") })} help="One item per line." />
      <Text label="Small note (optional)" value={b.note} onChange={(v) => set({ note: v })} max={600} />
    </>
  );
}

function GalleryItems({ items, onChange, blockId, n, onActive, flashId }: { items: PageCell[]; onChange: (v: PageCell[]) => void; blockId: string; n: number; onActive?: (id: string | null) => void; flashId?: string | null }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function add(files: File[]) {
    const list = naturalSort(files).slice(0, Math.max(80 - items.length, 0));
    const added: PageCell[] = [];
    setError(null);
    try {
      for (const [k, f] of list.entries()) {
        setBusy(`Uploading ${k + 1} of ${list.length}…`);
        const m = await uploadFile(f, (pct) => setBusy(`Uploading ${k + 1} of ${list.length} · ${pct}%`));
        const size = { ...(m.width ? { width: m.width } : {}), ...(m.height ? { height: m.height } : {}) };
        added.push(f.type.startsWith("video/") ? { kind: "video", video: { src: m.url, ...size } } : { kind: "image", image: { src: m.url, alt: m.alt ?? "", ...size } });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(null);
      if (added.length) onChange([...items, ...added]);
    }
  }
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className={`${btnCls} ${busy ? "pointer-events-none opacity-60" : "cursor-pointer"}`}>
          {busy ?? "Add pictures or videos"}
          <input type="file" multiple accept="image/*,video/mp4,video/webm" className="sr-only" disabled={!!busy} onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ""; void add(f); }} />
        </label>
        <button type="button" className={btnCls} onClick={() => onChange([...items, { kind: "video", label: "Reel · video placeholder" }])}>
          + Empty video spot
        </button>
        <p className="text-xs text-fg/55">{items.length} item{items.length === 1 ? "" : "s"}, shown in this order. You can pick several files at once.</p>
      </div>
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <Rows<PageCell>
        items={items}
        onChange={onChange}
        blank={() => ({ kind: "image" })}
        max={80}
        noun="item"
        render={(c, setC, i) => <CellEditor cell={c} onChange={setC} sid={`${blockId}.g${i}`} tag={`${n}.${i + 1}`} fallback="auto" kinds={["image", "video"]} onActive={onActive} flashId={flashId} />}
      />
    </div>
  );
}

/** The editor for one block: its content first, then "Size and layout". */
export type BlockTab = "content" | "size" | "more";
const TABS: { id: BlockTab; label: string }[] = [
  { id: "content", label: "Content" },
  { id: "size", label: "Size and layout" },
  { id: "more", label: "Colour, phones, motion" },
];

/** One block's settings, in three tabs: what is in it; its size and layout; its colour band, phones and motion. `tab` / `onTab` let the list keep the same tab from block to block. */
export function BlockEditor({ block: b, n, onChange, onActive, flashId, errors, fieldErrors, palette, tab: tabIn, onTab, websiteFocus = null, onWebsiteFocus }: { block: PageBlock; n: number; onChange: (next: PageBlock) => void; onActive?: (id: string | null) => void; flashId?: string | null; errors?: string[]; /** This block's save errors keyed by field ("url", "sections.0.name"…). */ fieldErrors?: Errors; palette?: string[]; tab?: BlockTab; onTab?: (t: BlockTab) => void; /** Website block: the stage opened for inspection in the preview. */ websiteFocus?: string | null; onWebsiteFocus?: (key: string | null) => void }) {
  const [ownTab, setOwnTab] = useState<BlockTab>("content");
  const tab = tabIn ?? ownTab;
  const pick = onTab ?? setOwnTab;
  const set: SetFn = (patch) => onChange({ ...b, ...patch } as PageBlock);
  const withHeading = b.type !== "title" && b.type !== "facts" && b.type !== "brand";
  const roomy = b.type === "row" || b.type === "gallery" || b.type === "split" || b.type === "website";

  let content: React.ReactNode = null;
  let look: React.ReactNode = null;
  switch (b.type) {
    case "title":
      content = (
        <>
          <p className="text-xs text-fg/55">The title is the project name (Project details). The small line above it reads number · discipline · tag.</p>
          <Text label="Tag (after the discipline)" value={b.tag} onChange={(v) => set({ tag: v })} placeholder="Demo project" max={600} />
          <Check label="Show the project number" checked={b.showNumber !== false} onChange={(v) => set({ showNumber: v ? undefined : false })} />
          <Check label="Show the discipline" checked={b.showDiscipline !== false} onChange={(v) => set({ showDiscipline: v ? undefined : false })} />
          <Text label="Summary" rows={3} value={b.summary} onChange={(v) => set({ summary: v || undefined })} help="Leave empty to use the project's summary (Project details)." max={4000} />
        </>
      );
      look = <Choice label="Summary" value={b.summaryPlace ?? "beside"} options={[{ value: "beside", label: "Beside the title" }, { value: "below", label: "Under the title" }, { value: "none", label: "None (title across)" }]} onPick={(v) => set({ summaryPlace: v })} />;
      break;
    case "facts": {
      const listed = (b.columns ?? "").split("-").map(Number).filter((x) => x >= 1 && x <= 12);
      const even = Math.max(2, Math.floor(12 / Math.max(1, b.items.length)));
      const spanOf = (i: number) => listed[i] ?? even;
      const withSpans = (items: typeof b.items, spans: number[]) => set({ items, columns: spans.length ? spans.join("-") : undefined });
      content = (
        <>
          <p className="text-xs text-fg/55">{TOKENS_HELP}</p>
          <Rows<{ label: string; value: string; accent?: boolean }>
            items={b.items}
            onChange={(items) => withSpans(items, listed.length ? items.map((_, i) => listed[i] ?? even) : [])}
            blank={() => ({ label: "Label", value: "" })}
            max={12}
            noun="fact"
            render={(f, setF, i) => (
              <div className="grid gap-2 sm:grid-cols-2">
                <Text label="Label" value={f.label} onChange={(v) => setF({ ...f, label: v })} max={60} />
                <Text label="Value" value={f.value} onChange={(v) => setF({ ...f, value: v })} max={600} />
                <Check label="Accent colour" checked={!!f.accent} onChange={(v) => setF({ ...f, accent: v || undefined })} />
                <label className="flex items-center gap-2 text-sm">
                  Width
                  <select className={`${inputCls} w-24`} value={spanOf(i)} onChange={(e) => withSpans(b.items, b.items.map((_, j) => (j === i ? Number(e.target.value) : spanOf(j))))}>
                    {Array.from({ length: 12 }, (_, k) => k + 1).map((s) => (
                      <option key={s} value={s}>
                        {s} of 12
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          />
        </>
      );
      break;
    }
    case "row": {
      const spans = spansOf(b.columns);
      const cells = spans.map((_, i) => b.cells[i] ?? {});
      const media = cells.filter((c) => cellKind(c) === "image" || cellKind(c) === "video").length;
      const kept = b.cells.slice(spans.length).filter((c) => c && cellKind(c) !== "empty").length;
      const setCell = (i: number, c: PageCell) => {
        const next = [...b.cells];
        while (next.length <= i) next.push({});
        next[i] = c;
        set({ cells: next });
      };
      content = (
        <>
          {cells.map((c, i) => (
            <CellEditor key={i} cell={c} onChange={(x) => setCell(i, x)} sid={`${b.id}.${i}`} tag={`${n}.${i + 1}`} fallback={b.ratio} kinds={["image", "video", "text", "empty"]} allowBelow allowDrop onActive={onActive} flashId={flashId} />
          ))}
          {kept > 0 && <p className="text-xs text-fg/55">{kept} more cell{kept === 1 ? " is" : "s are"} kept for when you add columns back.</p>}
          <Text label="Caption (optional)" value={b.caption} onChange={(v) => set({ caption: v || undefined })} placeholder="Shown small under the row" max={600} />
          {cells.some((c) => cellKind(c) === "video") && <Check label="Play the videos automatically: muted, on a loop, while on screen" checked={!!b.autoplay} onChange={(v) => set({ autoplay: v || undefined })} />}
        </>
      );
      look = (
        <>
          {spans.length === 1 && (
            <Choice
              label="Picture size"
              hint={spans[0] < 12 ? "Narrower than the row: choose where it sits under “Row position”." : "Across the whole row. Use Width for edge to edge."}
              value={spans[0]}
              options={[12, 10, 8, 6, 4].map((s) => ({ value: s, label: s === 12 ? "Full row" : `${s} of 12` }))}
              onPick={(v) => set({ columns: String(v), justify: v < 12 ? (b.justify ?? "center") : b.justify })}
            />
          )}
          <ColumnsEditor value={spans.join("-")} onChange={(v) => set({ columns: v })} />
          <RatioPicker
            label="Frame shape"
            value={b.ratio}
            hint="Applies to every picture in this row. To give one picture a different shape, open it and use “Shape, frame and position”."
            onPick={(v) => set({ ratio: v ?? "16:9", cells: b.cells.map((c) => (c ? withoutOwnShape(c) : c)) })}
          />
          {media > 1 && <Choice label="Heights in the row" value={b.heights ?? "same"} options={[{ value: "same", label: "Same height", hint: "Clean edges; wider frames are cropped to the same height" }, { value: "own", label: "Each keeps its shape", hint: "Nothing cropped further; aligned as set below" }, { value: "fit", label: "Fit to shapes", hint: "One height and nothing cropped: each picture's width follows its shape; the columns only set the row's total width (desktop)" }]} onPick={(v) => set({ heights: v })} />}
          {(b.heights === "own" || media <= 1) && <Choice label="Align" value={b.align ?? "start"} options={[{ value: "start", label: "Top" }, { value: "center", label: "Middle" }, { value: "end", label: "Bottom" }]} onPick={(v) => set({ align: v })} />}
          {spans.reduce((a, s) => a + s, 0) < 12 && <Choice label="Row position" value={b.justify ?? "start"} options={[{ value: "start", label: "Left" }, { value: "center", label: "Centre" }, { value: "end", label: "Right" }]} onPick={(v) => set({ justify: v })} />}
          {spans.length > 1 && <Choice label="Space between" value={b.gap ?? "normal"} options={[{ value: "none", label: "None" }, { value: "tight", label: "Tight" }, { value: "normal", label: "Normal" }]} onPick={(v) => set({ gap: v })} />}
        </>
      );
      break;
    }
    case "split": {
      const c = b.cell ?? null;
      content = (
        <>
          {c ? (
            <>
              <CellEditor cell={c} onChange={(x) => set({ cell: x })} sid={`${b.id}.0`} tag={`${n}.1`} fallback={b.ratio} kinds={["image", "video"]} onActive={onActive} flashId={flashId} />
              <button type="button" className={`${btnCls} justify-self-start`} onClick={() => set({ cell: null })}>
                Remove the picture (text only)
              </button>
            </>
          ) : (
            <button type="button" className={`${btnCls} justify-self-start`} onClick={() => set({ cell: { kind: "image" } })}>
              + Add a picture beside the text
            </button>
          )}
          <WordsEditor b={b} set={set} />
        </>
      );
      look = (
        <>
          <Choice label="Picture side" value={b.side ?? "left"} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} onPick={(v) => set({ side: v })} />
          <Choice label="Picture width (of 12 columns)" value={b.span ?? 5} options={[3, 4, 5, 6, 7, 8].map((s) => ({ value: s, label: String(s) }))} onPick={(v) => set({ span: v })} />
          <RatioPicker label="Picture shape" value={b.ratio} onPick={(v) => set({ ratio: v ?? "4:5", cell: b.cell ? withoutOwnShape(b.cell) : b.cell })} />
          <Choice label="Align" value={b.align ?? "start"} options={[{ value: "start", label: "Top" }, { value: "center", label: "Middle" }, { value: "end", label: "Bottom" }]} onPick={(v) => set({ align: v })} />
        </>
      );
      break;
    }
    case "text":
      content = <WordsEditor b={b} set={set} />;
      break;
    case "gallery":
      content = (
        <>
          <GalleryItems items={b.items} onChange={(items) => set({ items })} blockId={b.id} n={n} onActive={onActive} flashId={flashId} />
          <Text label="Caption (optional)" value={b.caption} onChange={(v) => set({ caption: v || undefined })} max={600} />
          {b.items.some((c) => cellKind(c) === "video") && <Check label="Play the videos automatically: muted, on a loop, while on screen" checked={!!b.autoplay} onChange={(v) => set({ autoplay: v || undefined })} />}
        </>
      );
      look = (
        <Choice
          label="Arrangement"
          hint="Every item keeps its own shape."
          value={b.arrange ?? "editorial"}
          options={[{ value: "editorial", label: "Editorial", hint: "Wide ones across or in pairs, upright ones in threes" }, { value: "2", label: "2 to a row" }, { value: "3", label: "3 to a row" }, { value: "4", label: "4 to a row" }]}
          onPick={(v) => set({ arrange: v })}
        />
      );
      break;
    case "colours":
      content = (
        <Rows
          items={b.items}
          onChange={(items) => set({ items })}
          blank={() => ({ name: "", hex: "#000000" })}
          max={12}
          noun="colour"
          render={(c, setC) => (
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <Text label="Name" value={c.name} onChange={(v) => setC({ ...c, name: v })} max={40} />
              <label className="grid gap-1.5 text-[13px] font-semibold">
                Colour
                <span className="flex items-center gap-2">
                  <input type="color" value={/^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : "#000000"} onChange={(e) => setC({ ...c, hex: e.target.value.toUpperCase() })} className="h-9 w-12 rounded border border-fg/20" />
                  <input type="text" value={c.hex} onChange={(e) => setC({ ...c, hex: e.target.value })} className={`${inputCls} w-28`} aria-label="HEX" />
                </span>
              </label>
            </div>
          )}
        />
      );
      break;
    case "credits":
      content = (
        <Rows
          items={b.items}
          onChange={(items) => set({ items })}
          blank={() => ({ role: "Role", name: null })}
          max={40}
          noun="credit"
          render={(c, setC) => (
            <div className="grid gap-2 sm:grid-cols-2">
              <Text label="Role" value={c.role} onChange={(v) => setC({ ...c, role: v })} max={600} />
              <Text label="Name" value={c.name ?? ""} onChange={(v) => setC({ ...c, name: v || null })} placeholder="Empty = [Name pending]" max={600} />
            </div>
          )}
        />
      );
      look = <Choice label="Columns" value={b.columns ?? 2} options={[1, 2, 3].map((v) => ({ value: v as 1 | 2 | 3, label: String(v) }))} onPick={(v) => set({ columns: v })} />;
      break;
    case "website": {
      const setWebsite = (w: WebsitePresentation) => onChange({ ...b, url: w.url, visitLabel: w.visitLabel, sections: w.sections, settings: w.settings } as PageBlock);
      const focusTo = onWebsiteFocus ?? (() => {});
      content = <WebsiteEditor part="content" website={b} onChange={setWebsite} errors={fieldErrors} focus={websiteFocus} onFocus={focusTo} />;
      look = <WebsiteEditor part="settings" website={b} onChange={setWebsite} errors={fieldErrors} focus={websiteFocus} onFocus={focusTo} />;
      break;
    }
    case "brand":
      content = (
        <>
          <Check label="Show the cream logo panel" checked={b.panel !== false} onChange={(v) => set({ panel: v ? undefined : false })} />
          {b.panel !== false && (
            <>
              <Text label="Panel, top line" value={b.top} onChange={(v) => set({ top: v })} max={600} />
              <Text label="Panel, big text" value={b.title} onChange={(v) => set({ title: v || undefined })} placeholder="Empty = the project name" max={600} />
              <Text label="Panel, bottom line" value={b.bottom} onChange={(v) => set({ bottom: v })} max={600} />
            </>
          )}
          <Check label="Show the four palette swatches" checked={b.swatches !== false} onChange={(v) => set({ swatches: v ? undefined : false })} />
          {palette && <p className="text-xs text-fg/55">The swatches are the project’s palette ({palette.join(", ")}), set under Project details.</p>}
        </>
      );
      break;
  }

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      {errors && errors.length > 0 && (
        <ul role="alert" className="grid gap-1 rounded-lg border border-bad/30 bg-bad/5 px-3 py-2 text-xs font-medium text-bad">
          {errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
      <div role="tablist" aria-label="Settings" className="grid grid-cols-3 gap-1 rounded-lg bg-fg/[0.06] p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => pick(t.id)}
            className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${tab === t.id ? "bg-white text-fg shadow-sm" : "text-fg/60 hover:bg-white/60 hover:text-fg"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        {tab === "content" && (
          <>
            {withHeading && (
              <div className="grid gap-2 rounded-lg border border-fg/10 bg-fg/[0.02] p-2">
                <Text label="Heading (optional)" value={b.heading} onChange={(v) => set({ heading: v || undefined })} placeholder="e.g. The process" max={600} />
                {b.heading?.trim() && (
                  <div className="flex flex-wrap items-center gap-4">
                    <Check label="Number it (01 —, 02 —…)" checked={!!b.numbered} onChange={(v) => set({ numbered: v || undefined })} />
                    {b.type !== "split" && (
                      <Choice label="Heading place" value={b.headingPlace ?? (b.type === "row" || b.type === "gallery" || b.type === "website" ? "above" : "side")} options={[{ value: "side", label: "Left of the content" }, { value: "above", label: "Above the content" }]} onPick={(v) => set({ headingPlace: v })} />
                    )}
                    {b.type !== "split" && (b.headingPlace ?? (b.type === "row" || b.type === "gallery" || b.type === "website" ? "above" : "side")) === "above" && (
                      <Choice label="Space under it" value={b.headingGap ?? "m"} options={[{ value: "s", label: "24px" }, { value: "m", label: "32px" }]} onPick={(v) => set({ headingGap: v === "m" ? undefined : v })} />
                    )}
                  </div>
                )}
              </div>
            )}
            {content}
          </>
        )}
        {tab === "size" && (
          <>
            {look}
            <Choice label="Width" hint={WIDTHS.find((w) => w.value === (b.width ?? "container"))?.hint} value={b.width ?? "container"} options={roomy ? WIDTHS : WIDTHS.filter((w) => w.value === "narrow" || w.value === "container")} onPick={(v) => set({ width: v === "container" ? undefined : v })} />
            <Choice label="Space above" hint={SPACES.find((s) => s.value === (b.space ?? "xl"))?.hint} value={b.space ?? "xl"} options={SPACES} onPick={(v) => set({ space: v })} />
          </>
        )}
        {tab === "more" && (
          <>
            <Choice label="Band colour" hint="A band of colour behind the block, edge to edge." value={b.background ?? "none"} options={BACKGROUNDS.map((x) => ({ value: x.value, label: x.label }))} onPick={(v) => set({ background: v === "none" ? undefined : v })} />
            <Choice
              label="On phones and tablets"
              value={b.mobile ?? "stack"}
              options={b.type === "row" || b.type === "gallery" ? [{ value: "stack", label: "Stack" }, { value: "swipe", label: "Swipe sideways" }, { value: "hide", label: "Hide" }] : [{ value: "stack", label: "Show" }, { value: "hide", label: "Hide" }]}
              onPick={(v) => set({ mobile: v === "stack" ? undefined : v })}
            />
            {b.mobile !== "hide" && (
              <>
                <Choice
                  label="Space above on phones"
                  hint={PHONE_SPACES.find((s) => s.value === (b.spacePhone ?? "auto"))?.hint}
                  value={b.spacePhone ?? "auto"}
                  options={PHONE_SPACES}
                  onPick={(v) => set({ spacePhone: v === "auto" ? undefined : v })}
                />
                {(b.type === "row" || b.type === "gallery" || b.type === "split") && b.mobile !== "swipe" && (b.width ?? "container") !== "full" && (
                  <Check label="Pictures edge to edge on phones" checked={!!b.bleedPhone} onChange={(v) => set({ bleedPhone: v || undefined })} />
                )}
                {b.type === "facts" && (
                  <Choice label="Facts on phones" value={b.phoneColumns ?? 2} options={[{ value: 2, label: "Two to a row" }, { value: 1, label: "One per row" }]} onPick={(v) => set({ phoneColumns: v === 2 ? undefined : 1 })} />
                )}
              </>
            )}
            <Choice
              label="Motion"
              hint={b.type === "website" ? "Animated = the scroll sequence (visitors who ask for reduced motion always get the still version). Still = every stage shown one after another." : undefined}
              value={b.motion ?? "auto"}
              options={b.type === "website" ? [{ value: "auto", label: "Scroll sequence" }, { value: "none", label: "Still (every stage)" }] : [{ value: "auto", label: "Animated" }, { value: "none", label: "Still" }]}
              onPick={(v) => set({ motion: v === "auto" ? undefined : v })}
            />
          </>
        )}
      </div>
    </div>
  );
}
