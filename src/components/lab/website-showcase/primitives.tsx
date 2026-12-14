"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from "react";
import { DIRECTIONS, type DirectionId } from "./directions";
import { PROJECT, VIEWPORT, sectionName, shot, type Breakpoint, type SectionId } from "./project";

/* LAB ONLY — shared pieces for the four website-showcase prototypes. */

// ── Reduced motion ───────────────────────────────────────────────────────
const RM = "(prefers-reduced-motion: reduce)";
const subscribeRM = (cb: () => void) => {
  const m = window.matchMedia(RM);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeRM, () => window.matchMedia(RM).matches, () => false);
}

const subscribeResize = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};
/** True below 768px (the site's own mobile breakpoint for gutters/header). */
export function useNarrow(): boolean {
  return useSyncExternalStore(subscribeResize, () => window.innerWidth < 768, () => false);
}

/**
 * Progress (0..1) of a tall scroll track whose child is `position: sticky`. Native scrolling only: it reads the
 * track's position on scroll/resize (passive listeners, one rAF per frame) and never captures the wheel or the page.
 */
export function useTrackProgress(ref: RefObject<HTMLElement | null>, onProgress: (p: number) => void) {
  const cb = useRef(onProgress);
  useEffect(() => {
    cb.current = onProgress;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const read = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      cb.current(span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0);
    };
    const req = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", req, { passive: true });
    window.addEventListener("resize", req);
    return () => {
      window.removeEventListener("scroll", req);
      window.removeEventListener("resize", req);
      cancelAnimationFrame(raf);
    };
  }, [ref]);
}

/** Native smooth scroll so that a track reaches progress `p` (used by index buttons; the visitor can scroll away at any time). */
export function scrollTrackTo(el: HTMLElement | null, p: number, reduced: boolean) {
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY;
  const span = el.offsetHeight - window.innerHeight;
  window.scrollTo({ top: top + span * p, behavior: reduced ? "auto" : "smooth" });
}

// ── A screenshot, at its true proportions, crisp on 1x and 2x screens ─────
export function Shot({ bp, id, sizes, eager, className, style, alt }: { bp: Breakpoint; id: SectionId; sizes: string; eager?: boolean; className?: string; style?: CSSProperties; alt?: string }) {
  const s = shot(bp, id);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- lab prototype: fixed-ratio capture with an explicit srcset
    <img
      className={className}
      style={style}
      src={s.src1}
      srcSet={`${s.src1} ${s.w}w, ${s.src2} ${s.w * 2}w`}
      sizes={sizes}
      width={s.w}
      height={s.h}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      alt={alt ?? `${PROJECT.name} website — ${sectionName(id)}, ${VIEWPORT[bp].label.toLowerCase()} layout`}
    />
  );
}

// ── Inspect: the capture at its real logical size, scrollable ─────────────
export function useInspect() {
  const [open, setOpen] = useState<{ bp: Breakpoint; id: SectionId } | null>(null);
  const show = useCallback((bp: Breakpoint, id: SectionId) => setOpen({ bp, id }), []);
  const node = open ? <InspectDialog bp={open.bp} id={open.id} onClose={() => setOpen(null)} /> : null;
  return { show, node };
}

function InspectDialog({ bp, id, onClose }: { bp: Breakpoint; id: SectionId; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    const close = () => onClose();
    d.addEventListener("close", close);
    return () => d.removeEventListener("close", close);
  }, [onClose]);
  const s = shot(bp, id);
  return (
    <dialog ref={ref} className="ws-inspect" aria-label={`${sectionName(id)} — ${VIEWPORT[bp].label} at actual size`} onClick={(e) => e.target === e.currentTarget && ref.current?.close()}>
      <div className="ws-inspect-bar">
        <p className="t-meta">
          {sectionName(id)} · {VIEWPORT[bp].label} · actual size
        </p>
        <button type="button" className="ws-btn" onClick={() => ref.current?.close()} autoFocus>
          Close ✕
        </button>
      </div>
      <div className="ws-inspect-body">
        {/* eslint-disable-next-line @next/next/no-img-element -- lab: the 2x capture shown at its logical width */}
        <img src={s.src2} width={s.w} height={s.h} alt={`${PROJECT.name} website — ${sectionName(id)}, ${VIEWPORT[bp].label.toLowerCase()} layout at actual size`} />
      </div>
    </dialog>
  );
}

// ── Visit website ─────────────────────────────────────────────────────────
export function Visit({ className = "ws-visit", label = "Visit website" }: { className?: string; label?: string }) {
  return (
    <a className={className} href={PROJECT.url} target="_blank" rel="noopener noreferrer">
      {label} <span aria-hidden="true">↗</span>
      <span className="ws-vh"> (opens {PROJECT.host} in a new tab)</span>
    </a>
  );
}

// ── Lab chrome ────────────────────────────────────────────────────────────
export function LabSwitch({ current }: { current: DirectionId }) {
  return (
    <nav className="ws-switch" aria-label="Prototype direction (lab only)">
      <span className="ws-switch-k">Lab</span>
      {DIRECTIONS.map((d) => (
        <Link key={d.id} href={`/lab/website-showcase/${d.id}`} aria-current={d.id === current ? "page" : undefined} title={`${d.label} — ${d.name}`} scroll>
          <b>{d.label}</b>
          <span className="ws-switch-n">{d.name}</span>
        </Link>
      ))}
    </nav>
  );
}

export function LabNotes({ title, signature, assets, gaps }: { title: string; signature: string; assets: string[]; gaps: string[] }) {
  return (
    <aside className="ws-notes" aria-label="Prototype notes (lab only)">
      <p className="t-meta ws-notes-k">Lab notes · {title}</p>
      <div className="ws-notes-grid">
        <div>
          <p className="t-meta">Signature</p>
          <p>{signature}</p>
        </div>
        <div>
          <p className="t-meta">Assets it needs</p>
          <ul>{assets.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
        <div>
          <p className="t-meta">Gaps / temporary material</p>
          <ul>{gaps.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      </div>
    </aside>
  );
}

export const COMMON_GAPS = [
  "No client website project with assets exists yet: RMZ’s own site stands in.",
  "Captures are of the current build, so they still show the site’s own demo placeholders (featured work, partner wordmarks).",
];
