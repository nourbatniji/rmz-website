"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PROJECT, VIEWPORT, pad2, sectionName, shot, type Breakpoint, type SectionId } from "./project";
import { COMMON_GAPS, LabNotes, Shot, Visit, useInspect, useNarrow } from "./primitives";

/**
 * D — THE REBEL CUT (lab only).
 * A typography-led case study with a strong rhythm: full-width views, 1:1 close details, responsive comparisons
 * and short annotations, in that alternation.
 * Signature: THE CUT. A full-width view arrives sliced along a diagonal: only a sliver along the cut is visible
 * and the two halves have slipped past each other along it (interrupt). Scrolling widens the opening and slides the
 * halves home (reframe); they lock, the red seam disappears and the capture is whole and untouched (resolve), well
 * before it reaches the middle of the screen. Scrubbed by native scroll, no pinning.
 * Everything else enters with plain hard-edged masks played once. With reduced motion nothing moves.
 */

const useIso = typeof window !== "undefined" ? useLayoutEffect : useEffect;

type Crop = { bp: Breakpoint; id: SectionId; x: number; y: number; w: number; h: number };
const DETAIL: Record<string, Crop> = {
  hero: { bp: "desktop", id: "hero", x: 20, y: 296, w: 600, h: 340 },
  statement: { bp: "desktop", id: "statement", x: 40, y: 450, w: 720, h: 150 },
  services: { bp: "desktop", id: "services", x: 400, y: 190, w: 640, h: 640 },
  contact: { bp: "phone", id: "contact", x: 0, y: 300, w: 390, h: 420 },
};

/** A crop shown at 1:1 (the @2x file at its logical size, so it is sharp), scaled down only when the column is narrower. */
function Detail({ c, label, style }: { c: Crop; label: string; style?: CSSProperties }) {
  const v = VIEWPORT[c.bp];
  const s = shot(c.bp, c.id);
  return (
    <figure className="wsd-detail wsd-mask" style={{ ...style, maxWidth: c.w }}>
      <div className="wsd-crop" style={{ aspectRatio: `${c.w} / ${c.h}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- lab: 1:1 crop of a capture */}
        <img
          src={s.src2}
          alt={`Close-up: ${label}`}
          loading="lazy"
          decoding="async"
          style={{ width: `${(v.w / c.w) * 100}%`, left: `${(-c.x / c.w) * 100}%`, top: `${(-c.y / c.h) * 100}%` }}
        />
      </div>
      <figcaption className="t-meta">
        Detail · {sectionName(c.id)} · {VIEWPORT[c.bp].label} · 1:1
      </figcaption>
    </figure>
  );
}

function Cut({ bp, id, n, angle = 0.24, onInspect }: { bp: Breakpoint; id: SectionId; n: number; angle?: number; onInspect: (bp: Breakpoint, id: SectionId) => void }) {
  // The cut runs from (a, 0) at the top to (b, 100%) at the bottom.
  const a = 50 + angle * 100;
  const b = 50 - angle * 100;
  const L = `polygon(0 0, ${a}% 0, ${b}% 100%, 0 100%)`;
  const R = `polygon(${a}% 0, 100% 0, 100% 100%, ${b}% 100%)`;
  const v = VIEWPORT[bp];
  return (
    <figure className="wsd-cut" data-a={a} data-b={b}>
      <div className="wsd-cutbox" style={{ aspectRatio: `${v.w} / ${v.h}` }}>
        <div className="wsd-half l" style={{ clipPath: L }}>
          <Shot bp={bp} id={id} sizes="100vw" />
        </div>
        <div className="wsd-half r" style={{ clipPath: R }} aria-hidden="true">
          <Shot bp={bp} id={id} sizes="100vw" alt="" />
        </div>
        <svg className="wsd-seam" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line x1={a} y1="-2" x2={b} y2="102" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <figcaption className="wsd-cap">
        <span className="t-meta">
          <span className="ws-red">{pad2(n)}</span> · {sectionName(id)} · {VIEWPORT[bp].label}
        </span>
        <button type="button" className="ws-btn" onClick={() => onInspect(bp, id)}>
          Inspect at actual size
        </button>
      </figcaption>
    </figure>
  );
}

function Annot({ n, kicker, head, accent, children }: { n: number; kicker: string; head: string; accent: string; children: ReactNode }) {
  return (
    <div className="wsd-annot">
      <p className="t-meta wsd-rise">
        <span className="ws-red">{pad2(n)}</span> — {kicker}
      </p>
      <h2 className="t-display wsd-h2 wsd-rise">
        {head} <span className="t-italic ws-red">{accent}</span>
      </h2>
      <p className="t-body wsd-p wsd-rise">{children}</p>
    </div>
  );
}

function Compare({ items, label }: { items: { bp: Breakpoint; id: SectionId }[]; label: string }) {
  // True relative widths: each column's share of the row is its capture width.
  const total = items.reduce((s, it) => s + VIEWPORT[it.bp].w, 0);
  return (
    <div className="wsd-compare" role="group" aria-label={label}>
      {items.map((it, i) => (
        <figure key={it.bp} className="wsd-mask wsd-cmp" data-dir={i % 2 ? "up" : "down"} style={{ flexBasis: `${(VIEWPORT[it.bp].w / total) * 100}%` }}>
          <Shot bp={it.bp} id={it.id} sizes="50vw" />
          <figcaption className="t-meta">{VIEWPORT[it.bp].label}</figcaption>
        </figure>
      ))}
    </div>
  );
}

export function RebelCut() {
  const root = useRef<HTMLElement>(null);
  const narrow = useNarrow();
  const inspect = useInspect();
  const full: Breakpoint = narrow ? "phone" : "desktop";

  useIso(() => {
    const el = root.current;
    if (!el) return;
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      el.classList.add("wsd-live");
      // THE CUT — scrubbed, resolves early.
      el.querySelectorAll<HTMLElement>(".wsd-cut").forEach((fig) => {
        const box = fig.querySelector<HTMLElement>(".wsd-cutbox")!;
        const l = fig.querySelector<HTMLElement>(".wsd-half.l")!;
        const r = fig.querySelector<HTMLElement>(".wsd-half.r")!;
        const seam = fig.querySelector<SVGElement>(".wsd-seam")!;
        const a = Number(fig.dataset.a);
        const b = Number(fig.dataset.b);
        // Slide direction = along the cut line, so the cut edges keep touching while they slip.
        const dx = (b - a) * 0.34;
        const dy = 34;
        const band = (w: number) => `polygon(${a - w}% 0, ${a + w}% 0, ${b + w}% 100%, ${b - w}% 100%)`;
        // A cut already on screen at arrival plays once (the first thing a visitor sees); the others are scrubbed by scroll.
        const inView = fig.getBoundingClientRect().top < window.innerHeight * 0.8;
        const tl = inView
          ? gsap.timeline({ delay: 0.25, defaults: { duration: 1.15 } })
          : gsap.timeline({ scrollTrigger: { trigger: fig, start: "top 96%", end: narrow ? "top 22%" : "top 34%", scrub: 0.6 } });
        const k = inView ? 1.15 : 1;
        tl.fromTo(box, { clipPath: band(2) }, { clipPath: band(160), ease: "power2.inOut", duration: k }, 0)
          .fromTo(l, { xPercent: -dx, yPercent: -dy }, { xPercent: 0, yPercent: 0, ease: "power3.out", duration: k }, 0)
          .fromTo(r, { xPercent: dx, yPercent: dy }, { xPercent: 0, yPercent: 0, ease: "power3.out", duration: k }, 0)
          .fromTo(seam, { opacity: 1 }, { opacity: 0, ease: "power1.in", duration: 0.18 * k }, 0.82 * k);
      });
      // Plain hard masks for details and comparisons, played once.
      el.querySelectorAll<HTMLElement>(".wsd-detail").forEach((d) => {
        gsap.fromTo(d.querySelector(".wsd-crop"), { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.9, ease: "expo.inOut", scrollTrigger: { trigger: d, start: "top 82%" } });
      });
      el.querySelectorAll<HTMLElement>(".wsd-cmp").forEach((d, i) => {
        const up = d.dataset.dir === "up";
        gsap.fromTo(d.querySelector("img"), { clipPath: up ? "inset(100% 0 0 0)" : "inset(0 0 100% 0)" }, { clipPath: "inset(0% 0 0% 0)", duration: 1, delay: (i % 2) * 0.12, ease: "expo.inOut", scrollTrigger: { trigger: d, start: "top 85%" } });
      });
      el.querySelectorAll<HTMLElement>(".wsd-rise").forEach((t) => {
        gsap.fromTo(t, { y: 34, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: "power3.out", scrollTrigger: { trigger: t, start: "top 90%" } });
      });
      const t = window.setTimeout(() => ScrollTrigger.refresh(), 500);
      return () => {
        window.clearTimeout(t);
        el.classList.remove("wsd-live");
      };
    });
    return () => mm.revert();
  }, [narrow]);

  return (
    <main ref={root} className="wsd" data-dir="d">
      <header className="wsd-head">
        <p className="t-meta wsd-kick">
          <span className="ws-red">Case study</span> · {PROJECT.discipline} · {PROJECT.year} · {PROJECT.host}
        </p>
        <h1 className="t-display wsd-h1">
          Rebel Mind <span className="t-italic ws-red">Zone</span>
        </h1>
        <div className="wsd-headrow">
          <p className="t-body wsd-intro">{PROJECT.intro}</p>
          <div className="wsd-headcta">
            <Visit />
            <p className="t-meta ws-standin">{PROJECT.standIn}</p>
          </div>
        </div>
      </header>

      <Cut key={`hero-${full}`} bp={full} id="hero" n={1} onInspect={inspect.show} />

      <section className="wsd-pair">
        <Annot n={1} kicker="Hero" head="Image inside the" accent="type.">
          Three worlds rotate behind one headline. On arrival the image plays inside the letters before the full frame opens.
        </Annot>
        <Detail c={DETAIL.hero} label="the hero headline" />
      </section>

      <section className="wsd-band">
        <Detail c={DETAIL.statement} label="the statement’s rewritten last word" />
        <p className="t-meta wsd-bandnote wsd-rise">
          <span className="ws-red">02</span> — Statement · the last word keeps changing
        </p>
      </section>

      <section className="wsd-block">
        <Annot n={3} kicker="About" head="Three steps," accent="one scroll.">
          Desktop keeps the step index on the left; on a phone the portrait takes the full width and arrows take over.
        </Annot>
        <Compare items={[{ bp: "desktop", id: "about" }, { bp: "phone", id: "about" }]} label="About, desktop and phone" />
      </section>

      <Cut key={`services-${full}`} bp={full} id="services" n={4} angle={-0.2} onInspect={inspect.show} />

      <section className="wsd-pair rev">
        <Detail c={DETAIL.services} label="the services lens dial" />
        <Annot n={4} kicker="Services" head="Seven ways of" accent="looking.">
          Seven services as focal lengths on one dial. The site’s own headline, carried through every width.
        </Annot>
      </section>

      <section className="wsd-block">
        <Annot n={5} kicker="Selected work" head="A collection you" accent="walk.">
          A spatial stage on desktop; one card at a time on tablet and phone, with the filters scrolling sideways.
        </Annot>
        <Compare items={[{ bp: "tablet", id: "work" }, { bp: "phone", id: "work" }]} label="Selected work, tablet and phone" />
      </section>

      <section className="wsd-pair">
        <Annot n={6} kicker="Contact" head="Every field, its own" accent="row.">
          On a phone the enquiry form gives each field a full row; the send button stays in the brand yellow.
        </Annot>
        <Detail c={DETAIL.contact} label="the contact form on a phone" />
      </section>

      <Cut key={`footer-${full}`} bp={full} id="footer" n={7} angle={0.16} onInspect={inspect.show} />

      <section className="wsd-end">
        <p className="t-meta wsd-rise">
          <span className="ws-red">07</span> — Footer · folded paper that opens to fill the section
        </p>
        <p className="t-display wsd-endh wsd-rise">
          See it <span className="t-italic ws-red">live.</span>
        </p>
        <Visit className="ws-visit big" />
      </section>

      {inspect.node}
      <div className="wsd-notes">
        <LabNotes
          title="D · The Rebel Cut"
          signature="The Cut: each full-width view arrives as a diagonal sliver with its two halves slipped along the cut (interrupt). Scrolling opens it and slides the halves home (reframe). They lock and the seam vanishes (resolve), before the view reaches the middle of the screen. Details and comparisons use plain hard masks, so the cut stays the one memorable move."
          assets={["Desktop captures of 3–4 key sections (1440×900 @2x)", "Phone captures for the mobile cuts and comparisons (390×844 @2x)", "Tablet captures where the tablet layout is worth comparing", "Crop boxes for 3–4 close details (chosen by the designer)"]}
          gaps={[...COMMON_GAPS, "Annotations describe what the build does; client-facing outcomes need real, approved copy."]}
        />
      </div>
    </main>
  );
}
