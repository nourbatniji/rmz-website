"use client";

import { useState } from "react";
import { naturalSort, uploadFile } from "@/lib/admin/upload-client";
import { btnCls } from "./form/FormFields";
import { ImageField } from "./form/ImageField";
import type { Obj } from "./form/spec";

const MAX = 60;

/**
 * A list of pictures shown on the page in this order, each in its own shape (nothing is cropped): the "Picture gallery" block, and the "Moodboard" block (field "moodboard").
 * Add several at once, reorder with the arrows, and replace, remove or describe (alt text) each one.
 */
export function GalleryEditor({ body, onBody, field = "gallery", name = "Gallery", max = MAX }: { body: Obj; onBody: (next: Obj) => void; field?: "gallery" | "moodboard"; name?: string; max?: number }) {
  const items = (Array.isArray(body[field]) ? (body[field] as unknown[]) : []).filter((x): x is Obj => !!x && typeof x === "object");
  const noun = name.toLowerCase();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const set = (next: Obj[]) => {
    const out = { ...body };
    if (next.length) out[field] = next;
    else delete out[field];
    onBody(out);
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    set(next);
  };

  async function add(files: File[]) {
    if (!files.length) return;
    const room = Math.max(max - items.length, 0);
    const list = naturalSort(files).slice(0, room);
    setError(list.length < files.length ? `The ${noun} holds up to ${max} pictures, so only ${list.length} of these were added.` : null);
    const added: Obj[] = [];
    try {
      for (const [k, f] of list.entries()) {
        setBusy(`Uploading ${k + 1} of ${list.length}…`);
        const m = await uploadFile(f, (pct) => setBusy(`Uploading ${k + 1} of ${list.length} · ${pct}%`));
        added.push({ src: m.url, alt: m.alt ?? "", ...(m.width ? { width: m.width } : {}), ...(m.height ? { height: m.height } : {}) });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(null);
      if (added.length) set([...items, ...added]);
    }
  }

  const full = items.length >= max;
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className={`${btnCls} ${busy || full ? "pointer-events-none opacity-60" : "cursor-pointer"}`}>
          {busy ?? "Add pictures"}
          <input
            type="file"
            multiple
            accept="image/*"
            className="sr-only"
            aria-label={`Add pictures to the ${noun}`}
            disabled={!!busy || full}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              void add(files);
            }}
          />
        </label>
        <p className="text-xs text-fg/55">{items.length ? `${items.length} picture${items.length === 1 ? "" : "s"}, shown in this order.` : "No pictures yet. You can pick several files at once."}</p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      {items.length > 0 && (
        <ol className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
          {items.map((it, i) => (
            <li key={`${i}-${String(it.src)}`} className="min-w-0 rounded-xl border border-fg/15 bg-white p-3">
              <div className="flex items-center gap-2">
                <span aria-hidden className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full bg-accent px-2 text-sm font-bold text-white">
                  {name.charAt(0)}{i + 1}
                </span>
                <p className="min-w-0 flex-1 text-sm font-bold">
                  {name} picture {i + 1}
                  {typeof it.width === "number" && typeof it.height === "number" && <span className="ml-2 text-xs font-normal text-fg/55">{it.width} × {it.height}</span>}
                </p>
                <button type="button" className={btnCls} aria-label={`Move ${noun} picture ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button type="button" className={btnCls} aria-label={`Move ${noun} picture ${i + 1} later`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                  ↓
                </button>
              </div>
              <div className="mt-3">
                <ImageField
                  label={`${name} picture ${i + 1}`}
                  value={it}
                  onChange={(next) => set(next ? items.map((x, j) => (j === i ? next : x)) : items.filter((_, j) => j !== i))}
                  removeLabel={`Remove from ${noun}`}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
