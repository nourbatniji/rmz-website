"use client";

import { useEffect, useRef, useState } from "react";
import { listMedia } from "@/lib/admin/media-actions";
import type { MediaRecord } from "@/lib/admin/media-types";
import { secondaryBtn } from "../ui";

/** Choose an already-uploaded image from the media library (the same library uploads are registered in). */
export function MediaPicker({ open, onPick, onClose }: { open: boolean; onPick: (m: MediaRecord) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<MediaRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (!open) return;
    let alive = true;
    listMedia("image")
      .then((r) => alive && (setItems(r), setError(null)))
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Could not load the media library."));
    return () => {
      alive = false;
    };
  }, [open]);

  const shown = (items ?? []).filter((m) => !query.trim() || `${m.pathname} ${m.alt ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <dialog ref={ref} onClose={onClose} aria-label="Media library" className="m-auto h-[min(720px,88vh)] w-[min(880px,94vw)] rounded-xl border border-fg/15 bg-white p-0 text-fg shadow-xl backdrop:bg-black/40">
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-3 border-b border-fg/10 p-4">
          <h2 className="text-lg font-bold">Media library</h2>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by file name or alt text" aria-label="Search the media library" className="ml-auto w-64 rounded-lg border border-fg/20 px-3 py-1.5 text-sm" />
          <button type="button" className={secondaryBtn} onClick={onClose}>
            Close
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {error && <p className="text-sm text-bad">{error}</p>}
          {!error && items === null && <p className="text-sm text-fg/60">Loading…</p>}
          {items !== null && !shown.length && <p className="text-sm text-fg/60">{items.length ? "Nothing matches that search." : "The library has no images yet. Upload one with “Upload or drop a file”."}</p>}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {shown.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => onPick(m)} className="group grid w-full gap-1 rounded-lg border border-fg/10 p-1.5 text-left hover:border-accent focus-visible:border-accent">
                  <span className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded bg-fg/5">
                    {/* eslint-disable-next-line @next/next/no-img-element -- library thumbnail */}
                    <img src={m.url} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
                  </span>
                  <span className="truncate text-xs text-fg/70">{m.pathname.replace(/^media\//, "")}</span>
                  <span className="text-[11px] text-fg/45">{m.width && m.height ? `${m.width} × ${m.height}` : "size unknown"}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </dialog>
  );
}
