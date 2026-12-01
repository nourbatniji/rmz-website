"use client";

import { useState } from "react";
import { naturalSort, uploadFile } from "@/lib/admin/upload-client";
import { btnCls } from "./form/FormFields";
import { ImageField } from "./form/ImageField";
import type { Obj } from "./form/spec";
import { VideoField } from "./form/VideoField";

const MAX = 30;

/**
 * The "Film gallery" block: any number of extra videos, shown on the page in this order, each at its own shape
 * (upright reels sit three to a row). Add several at once, reorder with the arrows, replace or remove each one.
 * A spot can also start from a cover picture alone ("Add cover pictures"): the page shows the picture with a play mark
 * until its video is uploaded, and then uses it as the video's cover. One switch makes the videos play by themselves.
 */
export function FilmGalleryEditor({ body, onBody }: { body: Obj; onBody: (next: Obj) => void }) {
  const items = (Array.isArray(body.films) ? body.films : []).filter((x): x is Obj => !!x && typeof x === "object");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const set = (next: Obj[]) => {
    const out = { ...body };
    if (next.length) out.films = next;
    else delete out.films;
    onBody(out);
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    set(next);
  };
  const setAutoplay = (on: boolean) => {
    const out = { ...body };
    if (on) out.filmsAutoplay = true;
    else delete out.filmsAutoplay;
    onBody(out);
  };
  const has = (v: unknown) => typeof v === "string" && v.length > 0;
  const without = (it: Obj, key: string) => {
    const out = { ...it };
    delete out[key];
    return out;
  };
  /** A new video keeps the spot's cover; removing the video leaves the cover waiting for another one (or drops the spot if it has none). */
  const setVideo = (i: number, v: Obj | null) => {
    const it = items[i];
    if (v) set(items.map((x, j) => (j === i ? { ...it, ...v } : x)));
    else if (has(it.poster)) set(items.map((x, j) => (j === i ? without(it, "src") : x)));
    else set(items.filter((_, j) => j !== i));
  };
  /** The cover sets the spot's shape only while there is no video (a video brings its own size). */
  const setCover = (i: number, v: Obj | null) => {
    const it = items[i];
    if (v && has(v.src)) {
      const next: Obj = { ...it, poster: v.src };
      if (!has(it.src)) {
        if (typeof v.width === "number") next.width = v.width;
        if (typeof v.height === "number") next.height = v.height;
      }
      set(items.map((x, j) => (j === i ? next : x)));
    } else if (has(it.src)) set(items.map((x, j) => (j === i ? without(it, "poster") : x)));
    else set(items.filter((_, j) => j !== i));
  };

  async function add(files: File[], kind: "video" | "cover") {
    if (!files.length) return;
    const room = Math.max(MAX - items.length, 0);
    const list = naturalSort(files).slice(0, room);
    setError(list.length < files.length ? `The film gallery holds up to ${MAX} spots, so only ${list.length} of these were added.` : null);
    const added: Obj[] = [];
    try {
      for (const [k, f] of list.entries()) {
        setBusy(`Uploading ${k + 1} of ${list.length}…`);
        const m = await uploadFile(f, (pct) => setBusy(`Uploading ${k + 1} of ${list.length} · ${pct}%`));
        const size = { ...(m.width ? { width: m.width } : {}), ...(m.height ? { height: m.height } : {}) };
        added.push(kind === "video" ? { src: m.url, ...size } : { poster: m.url, ...size });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(null);
      if (added.length) set([...items, ...added]);
    }
  }

  const full = items.length >= MAX;
  const waiting = items.filter((it) => !has(it.src)).length;
  const picker = (label: string, accept: string, aria: string, kind: "video" | "cover") => (
    <label className={`${btnCls} ${busy || full ? "pointer-events-none opacity-60" : "cursor-pointer"}`}>
      {label}
      <input
        type="file"
        multiple
        accept={accept}
        className="sr-only"
        aria-label={aria}
        disabled={!!busy || full}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          void add(files, kind);
        }}
      />
    </label>
  );
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {picker(busy ?? "Add videos", "video/mp4,video/webm", "Add videos to the film gallery", "video")}
        {picker("Add cover pictures", "image/*", "Add cover pictures to the film gallery", "cover")}
        <p className="text-xs text-fg/55">
          {items.length
            ? `${items.length} spot${items.length === 1 ? "" : "s"}, shown in this order${waiting ? ` (${waiting} still waiting for ${waiting === 1 ? "its video" : "their videos"})` : ""}.`
            : "No videos yet. Pick several videos at once (MP4 or WebM, up to 100 MB each), or start from cover pictures and add the videos later."}
        </p>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={body.filmsAutoplay === true} onChange={(ev) => setAutoplay(ev.target.checked)} />
        Play these automatically: muted and on a loop while they are on screen (visitors can turn the sound on)
      </label>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      {items.length > 0 && (
        <ol className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
          {items.map((it, i) => (
            <li key={`${i}-${String(it.src ?? it.poster)}`} className="min-w-0 rounded-xl border border-fg/15 bg-white p-3">
              <div className="flex items-center gap-2">
                <span aria-hidden className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full bg-accent px-2 text-sm font-bold text-white">
                  F{i + 1}
                </span>
                <p className="min-w-0 flex-1 text-sm font-bold">
                  Film {i + 1}
                  {!has(it.src) && <span className="ml-2 text-xs font-normal text-fg/55">waiting for its video</span>}
                  {typeof it.width === "number" && typeof it.height === "number" && <span className="ml-2 text-xs font-normal text-fg/55">{it.width} × {it.height}</span>}
                </p>
                <button type="button" className={btnCls} aria-label={`Move film ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button type="button" className={btnCls} aria-label={`Move film ${i + 1} later`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                  ↓
                </button>
                <button type="button" className={btnCls} aria-label={`Remove film ${i + 1}`} onClick={() => set(items.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </div>
              <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
                <VideoField label={`Film ${i + 1}`} value={has(it.src) ? it : null} onChange={(v) => setVideo(i, v)} />
                <ImageField label={`Cover ${i + 1}`} value={has(it.poster) ? { src: it.poster } : null} onChange={(v) => setCover(i, v)} noAlt emptyText="Drop a cover picture here" />
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
