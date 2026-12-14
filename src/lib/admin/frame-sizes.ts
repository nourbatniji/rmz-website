"use client";

import { uploadDerived } from "./upload-client";

/**
 * Smaller copies of the hero's pictures, made in the browser at upload time (no server image library needed): 960 px wide (phones), 1600 px wide
 * (ordinary laptops) and 2160 px wide (Retina laptops up to 1440 px: the hero draws at 1.5× at most), WebP where the browser can write it, else JPEG. The hero picks the smallest copy that covers the screen (frame-store.ts framesFor /
 * pickPoster), so a phone no longer downloads 2880 px frames. Copies are never wider than their original.
 */
export const FRAME_WIDTHS = [960, 1600, 2160] as const;
const QUALITY = 0.82;

type Size = { width: number; frames: string[] };

async function toBlob(source: File | string): Promise<Blob> {
  if (typeof source !== "string") return source;
  const r = await fetch(source, { mode: "cors" }); // the Blob store answers with Access-Control-Allow-Origin: *
  if (!r.ok) throw new Error(`Could not read ${source.split("/").pop()} (${r.status}).`);
  return r.blob();
}

async function encode(bitmap: ImageBitmap, w: number): Promise<{ file: Blob; ext: string }> {
  const h = Math.round((bitmap.height * w) / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot resize pictures.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, w, h);
  const out = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, QUALITY));
  const webp = await out("image/webp");
  if (webp && webp.type === "image/webp") return { file: webp, ext: "webp" };
  const jpg = await out("image/jpeg"); // Safari cannot write WebP
  if (!jpg) throw new Error("This browser cannot encode pictures.");
  return { file: jpg, ext: "jpg" };
}

function baseName(source: File | string, i: number): string {
  const raw = typeof source === "string" ? decodeURIComponent(source.split("/").pop() ?? "") : source.name;
  return (raw.replace(/\.[a-z0-9]+$/i, "") || `frame-${i + 1}`).replace(/-[A-Za-z0-9]{20,}$/, ""); // drop the Blob store's random suffix
}

/** One picture → its smaller copies at `widths` (only the widths it is larger than). */
async function copiesOf(source: File | string, i: number, widths: readonly number[]): Promise<Map<number, string>> {
  const bitmap = await createImageBitmap(await toBlob(source));
  const out = new Map<number, string>();
  try {
    for (const w of widths) {
      if (w >= bitmap.width * 0.95) continue;
      const { file, ext } = await encode(bitmap, w);
      const name = `${baseName(source, i)}-w${w}.${ext}`;
      out.set(w, await uploadDerived(new File([file], name, { type: file.type }), name));
    }
  } finally {
    bitmap.close();
  }
  return out;
}

/** Smaller copies of a frame list, in order. A width is kept only if every frame has a copy at it (the hero needs complete lists). */
export async function frameSizes(sources: (File | string)[], onStep?: (done: number) => void, widths: readonly number[] = FRAME_WIDTHS): Promise<Size[]> {
  const results: Map<number, string>[] = new Array(sources.length);
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: Math.min(3, sources.length) }, async () => {
      while (next < sources.length) {
        const i = next++;
        results[i] = await copiesOf(sources[i], i, widths);
        onStep?.(++done);
      }
    }),
  );
  return widths.flatMap((w) => (results.every((m) => m.has(w)) ? [{ width: w, frames: results.map((m) => m.get(w)!) }] : []));
}

/** Smaller copies of one poster. */
export async function posterSizes(source: string, widths: readonly number[] = FRAME_WIDTHS): Promise<{ width: number; src: string; from: string }[]> {
  const m = await copiesOf(source, 0, widths);
  return [...m.entries()].map(([width, src]) => ({ width, src, from: source }));
}
