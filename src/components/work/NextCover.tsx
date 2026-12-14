"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { responsiveImg } from "@/lib/media/responsive";

/**
 * The next project's cover at the bottom of a project page, in a frame of the cover's own shape so none of it is cut
 * (work.css › .wk-ncov: full width of its half, a tall cover narrows instead of growing past --wk-ncap). `.fit` = no parallax overscan.
 * Covers saved without a size (older imports) are measured once the picture has loaded; until then the frame is 16:10.
 */
export function NextCover({ src, ratio }: { src: string; ratio: number | null }) {
  const img = useRef<HTMLImageElement>(null);
  const [measured, setMeasured] = useState<number | null>(null);
  // A picture that finished loading before hydration never fires onLoad: read its size here.
  useEffect(() => {
    const el = img.current;
    if (ratio || !el?.complete || !el.naturalWidth) return;
    const t = window.setTimeout(() => setMeasured(el.naturalWidth / el.naturalHeight), 0);
    return () => window.clearTimeout(t);
  }, [ratio, src]);
  const shape = (ratio ?? measured ?? 1.6).toFixed(4);
  return (
    <div className="wk-ph real fit wk-ncov" style={{ gridColumn: "7 / span 6", aspectRatio: shape, "--wk-nr": shape } as CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element -- the frame is sized by the cover's own shape */}
      <img
        ref={img}
        src={src}
        alt=""
        {...responsiveImg(src, "(max-width: 1023px) 100vw, 50vw")}
        loading="lazy"
        decoding="async"
        onLoad={(e) => {
          const el = e.currentTarget;
          if (!ratio && el.naturalWidth) setMeasured(el.naturalWidth / el.naturalHeight);
        }}
      />
    </div>
  );
}
