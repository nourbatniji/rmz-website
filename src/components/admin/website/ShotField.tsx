"use client";

import { useEffect, useId, useRef, useState } from "react";
import { DEVICE_LABEL, VIEW_RATIO, type Device, type WebsiteShot } from "@/content/website-presentation";
import type { MediaRecord } from "@/lib/admin/media-types";
import { uploadFile } from "@/lib/admin/upload-client";
import { btnCls, inputCls } from "../form/FormFields";
import type { Errors } from "../form/spec";
import { useDrop } from "../form/useDrop";
import { MediaPicker } from "./MediaPicker";

const HELP: Record<Device, string> = {
  desktop: "A screenshot taken at desktop width (e.g. 1440 px). A full-page capture is fine: the frame shows its top by default.",
  tablet: "A screenshot of the real tablet layout (e.g. 834 px wide). Never a resized desktop screenshot.",
  mobile: "A screenshot of the real mobile layout (e.g. 390 px wide). Never a resized desktop screenshot.",
};

/** Measures an image the editor typed or picked by address, so its size can be stored with it (best effort). */
function measure(src: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth ? { width: img.naturalWidth, height: img.naturalHeight } : null);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * One device screenshot of a website section: upload / media library / address, alt text, how it sits in the viewport
 * (fill and crop, or show whole) and where the crop starts. The preview is drawn in the viewport's real shape.
 */
export function ShotField({ device, value, onChange, errors, path, width }: { device: Device; value: WebsiteShot | null; onChange: (v: WebsiteShot | null) => void; errors: Errors; path: string; width: number }) {
  const id = useId();
  const [busy, setBusy] = useState<number | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [broken, setBroken] = useState(false);
  const shot = value;
  const fit = shot?.fit === "contain" ? "contain" : "cover";
  /** The address field commits after a pause (or on leaving the field), so half-typed addresses are never requested. */
  const [draft, setDraft] = useState(shot?.src ?? "");
  const [syncedSrc, setSyncedSrc] = useState(shot?.src ?? "");
  if ((shot?.src ?? "") !== syncedSrc) {
    setSyncedSrc(shot?.src ?? "");
    setDraft(shot?.src ?? "");
  }
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const take = (src: string, dims: { width?: number | null; height?: number | null }, altHint?: string | null) => {
    setBroken(false);
    onChange({ src, alt: shot?.alt || altHint || "", ...(dims.width ? { width: dims.width } : {}), ...(dims.height ? { height: dims.height } : {}), fit: shot?.fit ?? "cover", x: shot?.x ?? 50, y: shot?.y ?? 0 });
  };
  async function onFile(file: File | undefined) {
    if (!file) return;
    setLocalError(null);
    setBusy(0);
    try {
      const m = await uploadFile(file, setBusy);
      take(m.url, m, m.alt);
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(null);
    }
  }
  const onPick = (m: MediaRecord) => {
    setPicking(false);
    take(m.url, m, m.alt);
  };
  const onUrl = async (src: string) => {
    if (timer.current) clearTimeout(timer.current);
    if (src.trim() === (shot?.src ?? "")) return;
    if (!src.trim()) return onChange(null);
    onChange({ ...(shot ?? { alt: "", fit: "cover", x: 50, y: 0 }), src, width: undefined, height: undefined });
    const dims = await measure(src);
    setBroken(!dims);
  };
  const drop = useDrop("image/", (f) => void onFile(f), setLocalError, busy !== null);
  const err = (k: string) => errors[`${path}.${k}`];
  const fieldError = err("src") ?? errors[path] ?? localError ?? undefined;

  return (
    <div {...drop.props} data-shot-field={device} className={`grid min-w-0 gap-3 rounded-lg border p-3 transition-colors sm:grid-cols-[148px_minmax(0,1fr)] ${drop.over ? "border-accent bg-accent/10 ring-2 ring-accent/40" : "border-fg/15 bg-fg/[0.03]"}`}>
      <div className="grid content-start gap-1.5">
        <p className="text-xs font-bold">
          {DEVICE_LABEL[device]} <span className="font-normal text-fg/50">· {width} px</span>
        </p>
        {/* The real viewport shape, with the chosen fit and crop applied: what the page will show. */}
        <div className="relative mx-auto w-full overflow-hidden rounded-md border border-dashed border-fg/25 bg-[#0f0f0e]" style={{ aspectRatio: `1 / ${VIEW_RATIO[device]}`, maxHeight: 220, maxWidth: device === "desktop" ? undefined : `${220 / VIEW_RATIO[device]}px` }}>
          {shot?.src ? (
            // eslint-disable-next-line @next/next/no-img-element -- preview of the crop
            <img src={shot.src} alt="" onError={() => setBroken(true)} onLoad={() => setBroken(false)} className="absolute inset-0 h-full w-full" style={{ objectFit: fit, objectPosition: `${shot.x ?? 50}% ${shot.y ?? 0}%` }} />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center p-2 text-center text-[11px] text-white/60">{drop.over ? "Drop to upload" : "No screenshot: this stage is skipped"}</span>
          )}
        </div>
      </div>
      <div className="grid min-w-0 content-start gap-2">
        <div className="flex flex-wrap gap-2">
          <label className={`${btnCls} cursor-pointer`}>
            {busy === null ? (shot ? "Replace (upload)" : "Upload or drop a file") : `Uploading ${busy}%`}
            <input type="file" className="sr-only" accept="image/*" disabled={busy !== null} onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          <button type="button" className={btnCls} onClick={() => setPicking(true)}>
            {shot ? "Replace from library" : "Choose from library"}
          </button>
          {shot && (
            <button type="button" className={btnCls} onClick={() => onChange(null)}>
              Remove
            </button>
          )}
        </div>
        <input
          id={id}
          type="text"
          value={draft}
          placeholder="/media/… or https://…"
          aria-label={`${DEVICE_LABEL[device]} screenshot address`}
          onChange={(e) => {
            const v = e.target.value;
            setDraft(v);
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => void onUrl(v), 700);
          }}
          onBlur={() => void onUrl(draft)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void onUrl(draft))}
          className={inputCls}
        />
        {fieldError && <p className="text-xs font-medium text-bad">{fieldError}</p>}
        {broken && shot?.src && <p className="text-xs font-medium text-warn">This address doesn&rsquo;t load as an image. The page skips this stage until it is fixed or replaced.</p>}
        <p className="text-xs text-fg/55">{HELP[device]}</p>
        {shot && (
          <>
            <input type="text" value={shot.alt} placeholder="Alt text: what this screen shows" aria-label={`${DEVICE_LABEL[device]} screenshot alt text`} onChange={(e) => onChange({ ...shot, alt: e.target.value })} className={inputCls} />
            {err("alt") && <p className="text-xs font-medium text-bad">{err("alt")}</p>}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-semibold text-fg/70">In the frame:</span>
              {(["cover", "contain"] as const).map((f) => (
                <label key={f} className="inline-flex items-center gap-1.5">
                  <input type="radio" name={`${id}-fit`} checked={fit === f} onChange={() => onChange({ ...shot, fit: f })} />
                  {f === "cover" ? "Fill and crop" : "Show whole"}
                </label>
              ))}
            </div>
            {fit === "cover" && (
              <div className="grid grid-cols-[auto_minmax(0,1fr)_3ch] items-center gap-x-2 gap-y-1 text-xs">
                <label htmlFor={`${id}-y`} className="text-fg/70">
                  Crop from top
                </label>
                <input id={`${id}-y`} type="range" min={0} max={100} value={shot.y ?? 0} onChange={(e) => onChange({ ...shot, y: Number(e.target.value) })} />
                <span className="tabular-nums text-fg/60">{shot.y ?? 0}%</span>
                <label htmlFor={`${id}-x`} className="text-fg/70">
                  Crop from left
                </label>
                <input id={`${id}-x`} type="range" min={0} max={100} value={shot.x ?? 50} onChange={(e) => onChange({ ...shot, x: Number(e.target.value) })} />
                <span className="tabular-nums text-fg/60">{shot.x ?? 50}%</span>
              </div>
            )}
            {shot.width && shot.height ? (
              <p className="text-[11px] text-fg/45">
                File {shot.width} × {shot.height} px. Its proportions are never changed{fit === "cover" ? "; it is cropped to the viewport shape" : "; empty bands fill the rest of the frame"}.
              </p>
            ) : null}
          </>
        )}
      </div>
      <MediaPicker open={picking} onPick={onPick} onClose={() => setPicking(false)} />
    </div>
  );
}
