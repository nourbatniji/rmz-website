"use client";

import { moveLayer } from "@/lib/motion-hint";

import { useEffect, useMemo, useRef, useState } from "react";
import { PHONE_DEFAULTS, phoneRows, type CollabPartner, type CollaborationsContent } from "@/content/collab-types";
import { aspectOf, clamp, MagnetFace, Mark, useMedia } from "./shared";

/**
 * COLLABORATIONS on phones (< 768 px): two rows of logos drifting in opposite directions, the red square between them.
 *  · The rows drift on their own. A finger dragging sideways pushes them (they coast, then ease back); a tap on the square sends them spinning.
 *  · Hold (dashboard: "On phones"): when the visitor scrolls the section into place it holds the screen. The FIRST scroll there makes the logos go
 *    faster (the page stays); the NEXT scroll moves on: to the contact form in the closing cover, or just past the section. Scrolling up while it is
 *    held goes back. Only the visitor's own scrolling brings the hold (never a menu link jumping past), and it lets go if anything else moves the page.
 *  · Each row's logos are repeated as often as the width needs, so a row never shows a gap; repeats are hidden from screen readers.
 * Rows, speeds and the hold are set in the dashboard. Reduced motion: no drift and no hold; the rows can still be dragged.
 */

const GAP = 44; // space after every logo in a row
const AREA = 2600; // every mark gets about the same area, so long wordmarks and compact marks weigh the same

type Motion = { off: number; vel: number; speed: number; target: number; drag: { x: number; t: number; moved: number } | null };
type Item = { p: CollabPartner; w: number; h: number };
type Row = { items: Item[]; len: number; height: number };

export function CollabRows({ content, anchorId }: { content: CollaborationsContent; anchorId: string | null }) {
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const ph = { ...PHONE_DEFAULTS, ...content.phone };
  const holds = ph.hold && !reduced;
  const m = content.magnet;
  const partners = useMemo(() => content.partners.filter((p) => p.visible), [content.partners]);

  const [measured, setMeasured] = useState<Record<string, number>>({});
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const [magFailed, setMagFailed] = useState(false);
  const [width, setWidth] = useState(0);

  const section = useRef<HTMLElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const t1 = useRef<HTMLUListElement>(null);
  const t2 = useRef<HTMLUListElement>(null);
  const w1 = useRef<HTMLDivElement>(null);
  const w2 = useRef<HTMLDivElement>(null);
  const sq = useRef<HTMLButtonElement>(null);
  const M = useRef<Motion>({ off: 0, vel: ph.drift, speed: ph.drift, target: ph.drift, drag: null });
  /** 0 = normal speed, 1 = faster (after the first scroll on the held section). */
  const step = useRef(0);
  const dragged = useRef(false);

  const rows: Row[] = useMemo(() => {
    const byId = new Map(partners.map((p) => [p.id, p]));
    const size = (p: CollabPartner): Item => {
      const a = aspectOf(p, measured, !!failed[p.id]);
      const h = (clamp(Math.sqrt(AREA / a), 20, 50) * clamp(p.scale, 50, 160)) / 100;
      return { p, h: Math.round(h), w: Math.max(12, Math.round(h * a)) };
    };
    return phoneRows(partners.map((p) => p.id), content.phone?.rows ?? null).map((ids) => {
      const items = ids.map((id) => byId.get(id)).filter((p): p is CollabPartner => !!p).map(size);
      return { items, len: items.reduce((s, it) => s + it.w + GAP, 0), height: Math.max(64, ...items.map((it) => it.h + 16)) };
    });
  }, [partners, content.phone?.rows, measured, failed]);

  /** What the loops read every frame (kept current without restarting them). */
  const live = useRef({ len: [0, 0], drift: ph.drift, faster: ph.faster });
  useEffect(() => {
    live.current = { len: [rows[0].len, rows[1].len], drift: ph.drift, faster: ph.faster };
    if (step.current === 0) M.current.target = ph.drift;
  });

  // the field's width decides how often each row's logos repeat
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // the rows: one frame loop while the section is on screen
  useEffect(() => {
    const sec = section.current;
    if (!sec) return;
    let raf = 0;
    let last = 0;
    let visible = false;
    const mod = (v: number, L: number) => ((v % L) + L) % L;
    const frame = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const S = M.current;
      const [L1, L2] = live.current.len;
      S.speed += ((reduced ? 0 : S.target) - S.speed) * (1 - Math.exp(-dt / 0.6));
      if (!S.drag) {
        S.vel += (S.speed - S.vel) * (1 - Math.exp(-dt / 0.9)); // after a push or a rush they ease back to their speed
        S.off += S.vel * dt;
      }
      if (t1.current && L1) moveLayer(t1.current, `translate3d(${(-mod(S.off, L1)).toFixed(2)}px,0,0)`);
      if (t2.current && L2) moveLayer(t2.current, `translate3d(${(mod(S.off * 0.85, L2) - L2).toFixed(2)}px,0,0)`);
      // the rows lean and the square tips only while the speed changes
      const lean = clamp((S.vel - S.speed) * 0.04, -5, 5);
      if (w1.current) w1.current.style.transform = `skewX(${(-lean).toFixed(2)}deg)`;
      if (w2.current) w2.current.style.transform = `skewX(${lean.toFixed(2)}deg)`;
      if (sq.current) moveLayer(sq.current, `rotate(${clamp((S.vel - S.speed) * 0.12, -16, 16).toFixed(2)}deg)`);
      if (visible) raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    });
    io.observe(sec);
    return () => {
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reduced]);

  // the hold: reach the section → it holds the screen; first scroll → faster; next scroll → on to the next section
  useEffect(() => {
    const sec = section.current;
    if (!sec || !holds) return;
    const root = document.documentElement;
    const motion = M.current; // the same object for the component's whole life
    const S = { lock: false, step: 0, auto: false, armed: true, coolUntil: 0, userAt: 0, lastY: window.scrollY, lastW: window.innerWidth, glideRaf: 0, safety: 0, lastWheel: 0, acc: 0, fired: false, coasting: false, peak: 0, trough: 0, tx: 0, ty: 0, tdone: false };
    const px = (v: string) => {
      const n = parseFloat(v);
      return Number.isFinite(n) ? n : 0;
    };
    const headerH = () => px(getComputedStyle(root).getPropertyValue("--header-h")) || 84;
    /** The page position where the section holds: the pinned logos panel of the closing cover at its sticky top, or the section right under the header. */
    const pinY = () => {
      const lg = sec.closest<HTMLElement>(".cc-lg");
      if (lg?.parentElement && getComputedStyle(lg).position === "sticky") {
        const top = parseFloat(getComputedStyle(lg).top);
        return lg.parentElement.getBoundingClientRect().top + window.scrollY - (Number.isFinite(top) ? top : headerH());
      }
      return sec.getBoundingClientRect().top + window.scrollY - headerH();
    };
    /** Where "the next section" is: the contact form's own landing point (#contact) when it follows in the closing cover, else just past this section. */
    const nextY = () => {
      const mark = sec.closest(".fu-wrap") ? document.getElementById("contact") : null;
      if (mark) return mark.getBoundingClientRect().top + window.scrollY - px(getComputedStyle(root).scrollPaddingTop) - px(getComputedStyle(mark).scrollMarginTop);
      return sec.getBoundingClientRect().bottom + window.scrollY - headerH();
    };
    const setLock = (on: boolean) => {
      S.lock = on;
      root.classList.toggle("cm-held", on); // held: the page itself does not scroll; scrolls only count as steps
    };
    const scrollTo = (y: number) => window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
    const glide = (to: number) => {
      S.auto = true;
      const from = window.scrollY;
      const dist = to - from;
      const t0 = performance.now();
      const dur = clamp(260 + Math.abs(dist) * 0.35, 260, 900);
      const done = () => {
        S.auto = false;
        S.lastY = window.scrollY;
      };
      cancelAnimationFrame(S.glideRaf);
      window.clearTimeout(S.safety);
      const move = (now: number) => {
        const p = Math.min(1, (now - t0) / dur);
        scrollTo(from + dist * (1 - Math.pow(1 - p, 3)));
        if (p < 1) S.glideRaf = requestAnimationFrame(move);
        else done();
      };
      S.glideRaf = requestAnimationFrame(move);
      // frames can be slowed (a background tab): finish the move anyway
      S.safety = window.setTimeout(() => {
        if (!S.auto) return;
        cancelAnimationFrame(S.glideRaf);
        scrollTo(to);
        done();
      }, dur + 200);
    };
    const setStep = (n: number) => {
      S.step = n;
      step.current = n;
    };
    const hold = (y: number) => {
      setLock(true);
      setStep(0);
      glide(y);
    };
    const leave = (dir: number) => {
      setLock(false);
      setStep(0);
      S.armed = false; // no new hold until the visitor has scrolled away from the section
      motion.target = live.current.drift;
      glide(dir > 0 ? nextY() : Math.max(0, pinY() - window.innerHeight * 0.7));
    };
    const gesture = (dir: number) => {
      const now = performance.now();
      if (S.auto || now < S.coolUntil) return;
      if (dir > 0 && S.step === 0) {
        // first scroll on the section: faster at once (a short rush, then the faster speed); the page stays
        setStep(1);
        const f = live.current.faster;
        motion.target = f;
        motion.speed = f;
        motion.vel = Math.max(motion.vel, f * 1.8);
        S.coolUntil = now + 700; // the rest of the same scroll never counts as the next step
      } else leave(dir);
    };
    const input = () => {
      S.userAt = performance.now();
    };
    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - S.lastY;
      S.lastY = y;
      if (S.auto) return;
      const p = pinY();
      const vh = window.innerHeight;
      if (S.lock) {
        if (Math.abs(y - p) > 40) setLock(false); // something else moved the page (a menu link): let go
        return;
      }
      if (!S.armed) {
        if (Math.abs(y - p) > vh * 0.6) S.armed = true;
        return;
      }
      if (!dy || performance.now() - S.userAt > 900) return; // only the visitor's own scrolling brings the hold
      if (Math.abs(y - p) < vh * 0.45) hold(p);
    };
    // mouse wheel / trackpad: one swipe = one step. A new swipe is told apart from the coasting of the last one by a pause,
    // or, while it coasts (a trackpad keeps sending ever smaller movements after the finger lifts), by the movement climbing again.
    const onWheel = (e: WheelEvent) => {
      input();
      const now = performance.now();
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const ad = Math.abs(d);
      let fresh = now - S.lastWheel > 300;
      if (!fresh) {
        if (!S.coasting) {
          S.peak = Math.max(S.peak, ad);
          if (ad < S.peak * 0.6) {
            S.coasting = true;
            S.trough = ad;
          }
        } else {
          S.trough = Math.min(S.trough, ad);
          if (ad > S.trough * 2 + 6) fresh = true;
        }
      }
      if (fresh) {
        S.acc = 0;
        S.fired = false;
        S.coasting = false;
        S.peak = ad;
      }
      S.lastWheel = now;
      if (!S.lock) return;
      e.preventDefault();
      S.acc += d;
      if (!S.fired && Math.abs(S.acc) > 12) {
        S.fired = true;
        gesture(S.acc > 0 ? 1 : -1);
      }
    };
    // a finger: one vertical swipe = one step (sideways swipes drag the rows instead)
    const onTouchStart = (e: TouchEvent) => {
      input();
      const t = e.touches[0];
      S.tx = t?.clientX ?? 0;
      S.ty = t?.clientY ?? 0;
      S.tdone = false;
    };
    const onTouchMove = (e: TouchEvent) => {
      input();
      if (!S.lock) return;
      if (e.cancelable) e.preventDefault();
      const t = e.touches[0];
      if (!t || S.tdone) return;
      const dy = S.ty - t.clientY;
      const dx = S.tx - t.clientX;
      if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx)) {
        S.tdone = true;
        gesture(dy > 0 ? 1 : -1);
      }
    };
    // keyboard: the scrolling keys take the same two steps
    const onKey = (e: KeyboardEvent) => {
      input();
      if (!S.lock) return;
      const tg = e.target instanceof Element ? e.target : null;
      if (e.key === " " && tg?.closest("button, a, input, textarea, select")) return;
      if (["ArrowDown", "PageDown", " ", "End"].includes(e.key)) {
        e.preventDefault();
        gesture(1);
      } else if (["ArrowUp", "PageUp", "Home"].includes(e.key)) {
        e.preventDefault();
        gesture(-1);
      }
    };
    // a phone's address bar showing / hiding resizes the window on every scroll: only a real resize (width) lets go
    const onResize = () => {
      if (window.innerWidth === S.lastW) return;
      S.lastW = window.innerWidth;
      if (S.lock) {
        setLock(false);
        setStep(0);
        S.armed = false;
        motion.target = live.current.drift;
      }
    };
    // The listeners that can cancel scrolling (wheel, touchmove) — and the rest of the hold's input — are attached only while the section intersects the viewport:
    // a non-passive listener on the window makes the browser wait for the main thread on every scroll of the whole page.
    let on = false;
    const listen = (v: boolean) => {
      if (v === on) return;
      on = v;
      if (v) {
        S.lastY = window.scrollY;
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("wheel", onWheel, { passive: false });
        window.addEventListener("touchstart", onTouchStart, { passive: true });
        window.addEventListener("touchmove", onTouchMove, { passive: false });
        window.addEventListener("keydown", onKey);
        window.addEventListener("pointerdown", input, { passive: true });
      } else {
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("wheel", onWheel);
        window.removeEventListener("touchstart", onTouchStart);
        window.removeEventListener("touchmove", onTouchMove);
        window.removeEventListener("keydown", onKey);
        window.removeEventListener("pointerdown", input);
        if (S.lock) setLock(false);
      }
    };
    const near = new IntersectionObserver(([e]) => listen(e.isIntersecting && e.intersectionRatio > 0), { threshold: 0.000001 });
    near.observe(sec);
    window.addEventListener("resize", onResize);
    return () => {
      near.disconnect();
      listen(false);
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(S.glideRaf);
      window.clearTimeout(S.safety);
      setLock(false);
      step.current = 0;
      motion.target = live.current.drift;
    };
  }, [holds]);

  // a finger or mouse dragging sideways pushes the rows (the top one follows it, the bottom one goes the other way)
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest("button")) return;
    M.current.drag = { x: e.clientX, t: performance.now(), moved: 0 };
    dragged.current = false;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = M.current.drag;
    if (!d) return;
    const now = performance.now();
    const dx = e.clientX - d.x;
    const dt = Math.max(0.008, (now - d.t) / 1000);
    d.moved += Math.abs(dx);
    if (d.moved > 6 && !dragged.current) {
      dragged.current = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    M.current.off -= dx;
    M.current.vel = 0.75 * M.current.vel + 0.25 * (-dx / dt);
    d.x = e.clientX;
    d.t = now;
  };
  const onPointerUp = () => {
    if (!M.current.drag) return;
    M.current.drag = null;
    M.current.vel = clamp(M.current.vel, -1400, 1400);
  };
  // a drag is never taken for a tap on a logo's link
  const onClickCapture = (e: React.MouseEvent) => {
    if (!dragged.current) return;
    dragged.current = false;
    e.preventDefault();
    e.stopPropagation();
  };
  const spin = () => {
    M.current.vel = Math.min(1400, M.current.vel + 700);
  };

  const row = (r: Row, ref: React.RefObject<HTMLUListElement | null>) => {
    if (!r.items.length) return null;
    const copies = Math.max(2, Math.ceil((width || 430) / Math.max(1, r.len)) + 1);
    const out: React.ReactNode[] = [];
    for (let k = 0; k < copies; k++)
      for (const it of r.items) {
        const p = it.p;
        const mark = (
          <Mark
            p={p}
            w={it.w}
            h={it.h}
            failed={!!failed[p.id]}
            onFail={() => setFailed((f) => (f[p.id] ? f : { ...f, [p.id]: true }))}
            onMeasure={(a) => setMeasured((mm) => (Math.abs((mm[p.id] ?? 0) - a) < 0.001 ? mm : { ...mm, [p.id]: a }))}
          />
        );
        const external = !!p.href && /^https?:\/\//i.test(p.href);
        out.push(
          <li key={`${k}-${p.id}`} className="cr-item" aria-hidden={k > 0 || undefined}>
            {p.href ? (
              <a href={p.href} className="cm-link" tabIndex={k > 0 ? -1 : undefined} draggable={false} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                {mark}
              </a>
            ) : (
              <span className="cm-static">{mark}</span>
            )}
          </li>,
        );
      }
    return (
      <ul ref={ref} className="cr-track">
        {out}
      </ul>
    );
  };

  return (
    <section ref={section} id={anchorId ?? undefined} className={`cm cr${holds ? " cr-hold" : ""}`} aria-labelledby="cm-h">
      <div className="cm-wrap cr-wrap">
        <p className="cm-label">{content.label}</p>
        <h2 id="cm-h" className="cm-h">
          {content.headingLead} <span className="cm-iv">{content.headingEmphasis}</span>
        </h2>
        <div ref={field} className="cr-field" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onClickCapture={onClickCapture}>
          {rows[0].items.length > 0 && (
            <div ref={w1} className="cr-row" style={{ height: rows[0].height }}>
              {row(rows[0], t1)}
            </div>
          )}
          <div className="cr-band">
            <button ref={sq} type="button" className="cr-sq" aria-label={m.label} onClick={spin} style={{ background: m.background, color: m.artworkColor }}>
              <MagnetFace m={m} fontSize={14} failed={magFailed} onFail={() => setMagFailed(true)} />
            </button>
          </div>
          {rows[1].items.length > 0 && (
            <div ref={w2} className="cr-row" style={{ height: rows[1].height }}>
              {row(rows[1], t2)}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
