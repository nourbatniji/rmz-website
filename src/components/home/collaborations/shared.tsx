"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { CollabMagnet, CollabPartner } from "@/content/collab-types";
import { WORDMARKS, Wordmark } from "@/components/home/collective/wordmarks";
import { responsiveImg } from "@/lib/media/responsive";

/** Shared by the two Collaborations layouts: the magnetic field (tablets, desktops) and the phone rows. */

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export /** Aspect (width / height) of a partner's mark: the artwork's real size (declared, or measured once it has loaded), the built-in placeholder wordmark, or the name set as text. */
function aspectOf(p: CollabPartner, measured: Record<string, number>, failed: boolean) {
  if (p.logo && !failed) {
    if (p.logo.width && p.logo.height) return p.logo.width / p.logo.height;
    return measured[p.id] ?? 2.4;
  }
  if (p.mark) return WORDMARKS[p.mark].w / WORDMARKS[p.mark].h;
  return Math.max(1.6, p.name.length * 0.62);
}

export function Mark({ p, w, h, failed, onFail, onMeasure }: { p: CollabPartner; w: number; h: number; failed: boolean; onFail: () => void; onMeasure: (aspect: number) => void }) {
  const alt = p.alt.trim() || p.logo?.alt?.trim() || p.name;
  const ref = useRef<HTMLImageElement>(null);
  // The image may finish (or fail) before React attaches onLoad / onError (server-rendered, cached): so also read it as soon as it mounts. decode() tells a broken image from
  // an SVG that merely declares no size (which reports 0 × 0 in some browsers).
  const src = p.logo?.src;
  useEffect(() => {
    const im = ref.current;
    if (!im || !im.complete) return;
    if (im.naturalWidth > 0 && im.naturalHeight > 0) onMeasure(im.naturalWidth / im.naturalHeight);
    else im.decode().catch(onFail);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the artwork itself changes
  }, [src]);
  if (p.logo && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- editor-supplied partner artwork at its own proportions; sized by the layout
      <img
        src={p.logo.src}
        alt={alt}
        {...responsiveImg(p.logo.src, `${Math.max(48, Math.round(w))}px`, p.logo.width)}
        width={w}
        height={h}
        loading="lazy"
        decoding="async"
        draggable={false}
        ref={ref}
        onError={onFail}
        onLoad={(e) => {
          const im = e.currentTarget;
          if (im.naturalWidth > 0 && im.naturalHeight > 0) onMeasure(im.naturalWidth / im.naturalHeight);
        }}
      />
    );
  }
  if (p.mark) return <Wordmark id={p.mark} width={w} label={alt} />;
  return (
    <span className="cm-text" style={{ fontSize: Math.round(h * 0.78) }} role="img" aria-label={alt}>
      {p.name}
    </span>
  );
}

/** What sits inside the red square: the uploaded artwork (in its own colours, or painted in one colour), or the default RMZ lettering. */
export function MagnetFace({ m, fontSize, failed, onFail }: { m: CollabMagnet; fontSize: number; failed: boolean; onFail: () => void }) {
  const art = m.artwork && !failed ? m.artwork : null;
  const artPct = clamp(m.artworkScale, 30, 100);
  if (!art)
    return (
      <span aria-hidden="true" style={{ fontSize: `${fontSize * (artPct / 100)}px` }}>
        RMZ
      </span>
    );
  if (m.tint)
    return (
      <span
        aria-hidden="true"
        className="cm-mask"
        style={{ width: `${artPct}%`, height: `${artPct}%`, background: m.artworkColor, WebkitMask: `url("${art.src}") center / contain no-repeat`, mask: `url("${art.src}") center / contain no-repeat` }}
      />
    );
  // eslint-disable-next-line @next/next/no-img-element -- editor-supplied artwork, original colours kept
  return <img className="cm-art" src={art.src} alt="" aria-hidden="true" loading="lazy" draggable={false} style={{ width: `${artPct}%`, height: `${artPct}%` }} onError={onFail} />;
}
