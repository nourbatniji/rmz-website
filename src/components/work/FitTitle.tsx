"use client";

import { useLayoutEffect, useRef, type CSSProperties } from "react";

/**
 * The project title, kept on one line. CSS sizes it from the title's width in em (`--wk-tem`, see .wk-title in work.css);
 * this checks the real rendered width once the fonts are in and whenever the column resizes, and shrinks the title
 * if it would still run past its column (a browser that draws the face a little wider, a missing web font).
 * On phones the title may wrap (white-space: normal there), so nothing is measured.
 * `mode`: "column" = beside the summary (the usual case); "full" = the summary was deleted, so one line across the whole row;
 * "wrap" = the summary was deleted and the name is too long for one line at the usual size, so it keeps that size and wraps
 * (balanced lines, never a word wider than the row: `--wk-wem`).
 */
export function FitTitle({ name, em, mode = "column", wordEm }: { name: string; em: number; mode?: "column" | "full" | "wrap"; wordEm?: number }) {
  const ref = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const h1 = ref.current;
    const box = h1?.parentElement;
    if (!h1 || !box) return;
    const fit = () => {
      h1.style.fontSize = "";
      if (getComputedStyle(h1).whiteSpace !== "nowrap") return;
      const room = box.clientWidth;
      const used = h1.scrollWidth;
      if (room > 0 && used > room) {
        const size = parseFloat(getComputedStyle(h1).fontSize);
        h1.style.fontSize = `${Math.floor(size * (room / used) * 0.99)}px`;
      }
    };
    fit();
    let live = true;
    void document.fonts?.ready.then(() => { if (live) fit(); });
    // Only a change of the column's width matters (the title's own size changes the column's height).
    let lastWidth = box.clientWidth;
    const ro = new ResizeObserver(() => {
      if (box.clientWidth === lastWidth) return;
      lastWidth = box.clientWidth;
      fit();
    });
    ro.observe(box);
    return () => { live = false; ro.disconnect(); };
  }, [name, mode]);

  return (
    <h1
      ref={ref}
      className={`t-display wk-nk wk-title${mode === "full" ? " wk-title-full" : mode === "wrap" ? " wk-title-wrap" : ""}`}
      style={{ "--wk-tem": em.toFixed(3), ...(wordEm ? { "--wk-wem": wordEm.toFixed(3) } : {}), marginTop: 16 } as CSSProperties}
    >
      {name}
    </h1>
  );
}
