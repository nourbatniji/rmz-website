"use client";

import { useState } from "react";
import { naturalSort, uploadFile } from "@/lib/admin/upload-client";
import { FRAME_WIDTHS, frameSizes, posterSizes } from "@/lib/admin/frame-sizes";
import { btnCls, FieldShell } from "./FormFields";
import type { Obj } from "./spec";

/**
 * Edits a hero image sequence. Drop numbered frames; they are uploaded and ordered by file name (frame-2 before frame-10).
 * Stored as an explicit frame list. An existing numbered-URL pattern is shown read-only until replaced.
 *
 * Smaller copies (960 and 1600 px wide) of every frame — and of the banner's poster — are made in the browser when frames are uploaded and saved as the
 * sequence's `sizes` / the banner's `posterSizes`; phones and laptops then download those instead of the full-size files. Frames saved before this can
 * get their copies with "Make smaller copies".
 */
export function SequenceField({
  label,
  help,
  error,
  value,
  onChange,
  poster,
  onChangeWithPoster,
  posterCopies,
}: {
  label: string;
  help?: string;
  error?: string;
  value: Obj | null;
  onChange: (v: Obj | null) => void;
  /** The banner's poster (for its smaller copies). */
  poster?: Obj | null;
  /** The poster's copies that already exist (kept when only the missing sizes are made). */
  posterCopies?: { width: number; src: string; from?: string }[] | null;
  /** Saves the sequence and the poster's smaller copies together (both live on the banner). */
  onChangeWithPoster?: (v: Obj | null, posterSizes: { width: number; src: string; from: string }[] | undefined) => void;
}) {
  const [done, setDone] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  const [phase, setPhase] = useState<"upload" | "sizes">("upload");
  const [localError, setLocalError] = useState<string | null>(null);
  const frames = Array.isArray(value?.frames) ? (value.frames as string[]) : null;
  const sizes = Array.isArray(value?.sizes) ? (value.sizes as { width: number; frames: string[] }[]) : [];
  const pattern = typeof value?.pattern === "string" ? value : null;
  const busy = done !== null;
  const posterSrc = poster && typeof poster.src === "string" ? poster.src : null;
  /** Sizes this sequence does not have yet (a new size added later, or frames saved before copies existed). */
  const missing = FRAME_WIDTHS.filter((w) => !sizes.some((x) => x.width === w && x.frames.length === (frames?.length ?? -1)));

  /** Smaller copies of `sources` (and of the poster) at `widths`, then save. Copies in `keep` (already made) are kept. A failure keeps the frames and reports it: the copies are an optimisation. */
  async function withSizes(urls: string[], sources: (File | string)[], widths: readonly number[] = FRAME_WIDTHS, keep: { width: number; frames: string[] }[] = []) {
    setPhase("sizes");
    setTotal(sources.length);
    setDone(0);
    try {
      const made = await frameSizes(sources, (n) => setDone(n), widths);
      const all = [...keep.filter((k) => !made.some((m) => m.width === k.width)), ...made].sort((a, b) => a.width - b.width);
      const keptPoster = (posterCopies ?? []).filter((c) => keep.length && (!c.from || c.from === posterSrc) && !widths.includes(c.width)).map((c) => ({ width: c.width, src: c.src, from: c.from ?? posterSrc ?? "" }));
      const newPoster = posterSrc ? await posterSizes(posterSrc, widths).catch(() => undefined) : undefined;
      const ps = newPoster ? [...keptPoster, ...newPoster].sort((a, b) => a.width - b.width) : undefined;
      const seq = all.length ? { frames: urls, sizes: all } : { frames: urls };
      if (onChangeWithPoster) onChangeWithPoster(seq, ps?.length ? ps : undefined);
      else onChange(seq);
    } catch (e) {
      onChange(keep.length ? { frames: urls, sizes: keep } : { frames: urls });
      setLocalError(`Frames saved, but the smaller copies failed: ${e instanceof Error ? e.message : "unknown error"}`);
    }
  }

  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    const files = naturalSort(Array.from(list));
    setLocalError(null);
    setTotal(files.length);
    setDone(0);
    const urls: string[] = new Array(files.length);
    let next = 0;
    let finished = 0;
    try {
      // 4 uploads at a time; results keep their sorted position.
      await Promise.all(
        Array.from({ length: Math.min(4, files.length) }, async () => {
          while (next < files.length) {
            const i = next++;
            urls[i] = (await uploadFile(files[i])).url;
            setDone(++finished);
          }
        }),
      );
      await withSizes(urls, files);
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setDone(null);
      setPhase("upload");
    }
  }

  async function makeCopies() {
    if (!frames) return;
    setLocalError(null);
    try {
      await withSizes(frames, frames, missing, sizes.filter((x) => x.frames.length === frames.length)); // only the sizes that are missing
    } finally {
      setDone(null);
      setPhase("upload");
    }
  }

  return (
    <FieldShell label={label} help={help} error={error ?? localError ?? undefined}>
      <div className="grid gap-3 rounded-lg border border-fg/15 bg-fg/[0.03] p-3">
        {frames && (
          <>
            <p className="text-sm text-fg/80">
              {frames.length} frames
              {sizes.length ? ` · smaller copies: ${sizes.map((x) => `${x.width} px`).join(", ")}` : " · no smaller copies yet (phones download the full-size frames)"}
            </p>
            <ul className="flex gap-1.5 overflow-hidden" aria-label="First frames">
              {frames.slice(0, 8).map((f, i) => (
                <li key={f + i} className="h-14 w-20 shrink-0 overflow-hidden rounded border border-fg/15">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f} alt="" className="h-full w-full object-cover" loading="lazy" />
                </li>
              ))}
            </ul>
          </>
        )}
        {pattern && <p className="text-sm text-fg/80">Numbered files: <code className="text-fg">{String(pattern.pattern)}</code> · {String(pattern.frameCount)} frames. Upload frames to replace.</p>}
        {!value && <p className="text-sm text-fg/60">No sequence yet. The poster is shown on its own.</p>}
        <div className="flex flex-wrap gap-2">
          <label className={`${btnCls} cursor-pointer`}>
            {busy ? (phase === "sizes" ? `Making smaller copies ${done} of ${total}…` : `Uploading ${done} of ${total}…`) : value ? "Replace frames" : "Upload frames"}
            <input type="file" multiple className="sr-only" accept="image/webp,image/jpeg,image/png,image/avif" disabled={busy} onChange={(e) => onFiles(e.target.files)} />
          </label>
          {frames && missing.length > 0 && (
            <button type="button" className={btnCls} disabled={busy} onClick={makeCopies}>
              Make smaller copies ({missing.join(" / ")} px)
            </button>
          )}
          {value && (
            <button type="button" className={btnCls} disabled={busy} onClick={() => onChange(null)}>
              Remove sequence
            </button>
          )}
        </div>
        <p className="text-xs text-fg/50">Select all frames at once. Name them in order (frame-01, frame-02…). WebP, about 1440 px wide.</p>
      </div>
    </FieldShell>
  );
}
