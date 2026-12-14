import { DESKTOP, heroReady, logoSpot, PHONE, SECTION_ROOTS, type Ctx, type Dock, type Pt, type SectionId } from "./docks";

/**
 * The three logo squares' motion (see docs/logo-squares.md). Plain DOM, no React: three fixed elements moved with `transform` and `opacity` only.
 *
 * Every frame the page position picks ONE scene:
 *  • logo   — page at the top (or the hero opening still playing): they wait, invisible, just under the header logo.
 *  • dock   — a section's spot is active (docks.ts): they ride along with the spot and settle on it.
 *  • wander — between two spots: each square follows its own random path.
 * Speeds: "fast" = the approved first version (lively, underdamped springs toward random targets);
 *         "slow" = the calm glide (steady cruise, gentle turns, critically damped landing).
 *
 * It only reads the page (scroll position, a few element boxes) and writes nothing in it. Page-wide listeners are passive; only a press on a
 * square itself is taken (to pick it up). With a mouse the squares notice the pointer, can be picked up and thrown, and answer a click.
 * The loop sleeps when the squares sit still on a still spot, and wakes on scroll, resize, focus, input or a slow poll.
 */
export type Speed = "fast" | "slow";

type Sq = { x: number; y: number; vx: number; vy: number; s: number; r: number; o: number; tx: number; ty: number; next: number; ph: number; ptx: number; pty: number; shownO: number; held: boolean; free: number; gx: number; gy: number; grabbable: boolean };
type Scene = { mode: "logo" | "dock" | "wander"; dock: Dock | null };

const BASE = 32; // px: the squares' drawn size; their real size is a scale of it (transform only)
const PERS = [
  { k: 1.15, t: [1600, 2800] },
  { k: 0.9, t: [2400, 3800] },
  { k: 1, t: [2000, 3200] },
] as const;
const FAST = { wk: 0.01, wc: 0.085, imp: 0.05, dk: 0.085, dc: 0.3, lk: 0.16, lc: 0.45 };
const SLOW = { cruise: 1.6, turn: 0.011, dockW: 0.06, dockCap: 5, logoW: 0.1, hop: [5000, 9000] as const };
const POLL_MS = 400;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export function startSquares(els: HTMLElement[], speed: Speed): () => void {
  const sq: Sq[] = els.map(() => ({ x: 0, y: 0, vx: 0, vy: 0, s: 6, r: 0, o: 0, tx: 0, ty: 0, next: 0, ph: Math.random() * 6.28, ptx: 0, pty: 0, shownO: -1, held: false, free: 0, gx: 0, gy: 0, grabbable: false }));
  let vw = 0, vh = 0, hh = 92, phone = false;
  let sections: { id: SectionId; top: number; bottom: number }[] = [];
  let raf = 0, poll = 0, lastT = 0, lastY = window.scrollY, lastKey = "", alive = true;
  // the visitor's mouse (desktop pointers only): the squares notice it, and can be picked up and thrown
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  let mx = -9999, my = -9999, nudged = false, lastPulse = -1, dockNow: Dock | null = null;

  const measure = () => {
    vw = document.documentElement.clientWidth;
    vh = window.innerHeight;
    hh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 92;
    phone = vw < 1024;
    const sy = window.scrollY;
    sections = SECTION_ROOTS.flatMap(([id, sel]) => {
      const el = document.querySelector(sel);
      if (!el) return [];
      const r = el.getBoundingClientRect();
      return r.height ? [{ id, top: r.top + sy, bottom: r.bottom + sy }] : [];
    });
  };

  const ctxAt = (now: number): Ctx => ({ vw, vh, hh, now, phone });

  const scene = (now: number): Scene => {
    const sy = window.scrollY;
    const ctx = ctxAt(now);
    if (sy < 24 || !heroReady()) return { mode: "logo", dock: logoSpot() };
    const c = sy + vh * 0.5;
    const sec = sections.find((s) => c >= s.top && c < s.bottom) ?? (sections.length && c >= sections[sections.length - 1].bottom ? sections[sections.length - 1] : null);
    const at = sec ? (phone ? PHONE : DESKTOP)[sec.id] : undefined;
    // the closing wrapper's footer can be on screen while the centre is still in the section above
    const dock = (at && at(ctx)) || (sec?.id !== "closing" && sections.some((s) => s.id === "closing" && s.top < sy + vh) ? (phone ? PHONE : DESKTOP).closing?.(ctx) ?? null : null);
    return dock ? { mode: "dock", dock } : { mode: "wander", dock: null };
  };

  const pick = (q: Sq, j: number, now: number) => {
    const others = sq.filter((o) => o !== q);
    const cx = others.reduce((a, o) => a + o.x, 0) / others.length, cy = others.reduce((a, o) => a + o.y, 0) / others.length;
    const y0 = phone ? 0.62 : 0.2, y1 = phone ? 0.88 : 0.76;
    let rx: number, ry: number;
    if (speed === "slow") {
      const ang = rnd(0, Math.PI * 2), dist = rnd(0.12, 0.4) * vw;
      rx = clamp(q.x + Math.cos(ang) * dist, 0.08 * vw, 0.92 * vw);
      ry = clamp(q.y + Math.sin(ang) * dist, y0 * vh, y1 * vh);
      q.next = now + rnd(SLOW.hop[0], SLOW.hop[1]);
    } else {
      rx = rnd(0.08, 0.9) * vw;
      ry = rnd(y0, y1) * vh;
      q.next = now + rnd(PERS[j].t[0], PERS[j].t[1]);
    }
    const lean = speed === "slow" ? 0.25 : 0.22;
    q.tx = rx + (cx - rx) * lean;
    q.ty = clamp(ry + (cy - ry) * lean, y0 * vh, y1 * vh);
  };

  /** While wandering each square notices the mouse in its own way: yellow is curious, orange is shy, green follows from a distance. */
  const notice = (q: Sq, j: number, f: number) => {
    if (!fine || mx < -999) return;
    const dx = mx - q.x, dy2 = my - q.y, d = Math.hypot(dx, dy2) || 1;
    let a = 0;
    if (j === 0 && d < 320 && d > 46) a = 0.26;
    else if (j === 1 && d < 190 && d > 40) a = -0.55 * ((190 - d) / 190);
    else if (j === 2 && d < 460 && d > 150) a = 0.13;
    if (a) { q.vx += (dx / d) * a * f; q.vy += (dy2 / d) * a * f; }
  };

  const frame = (now: number) => {
    raf = 0;
    if (!alive) return;
    const dt = Math.min(48, lastT ? now - lastT : 16.67);
    lastT = now;
    const f = dt / 16.67;
    const sy = window.scrollY, dy = sy - lastY;
    lastY = sy;
    const sn = scene(now);
    const key = sn.mode === "dock" && sn.dock ? sn.dock.key : sn.mode;
    const attached = key === lastKey && sn.mode !== "wander";
    // reactions to what the section just did
    if (key !== lastKey && key.split(":")[0] === lastKey.split(":")[0]) {
      if (key.startsWith("statement:")) sq.forEach((q, j) => { q.vy -= 5 + j * 1.5; q.vx += 1.5; }); // the new word knocks them up
      if (key.startsWith("minds:")) sq.forEach((q) => { q.vy += 4; }); // a fin opened: they slip off and find another
    }
    const pulse = sn.dock?.pulse ?? -1;
    if (attached && pulse !== lastPulse && pulse >= 0 && pulse < sq.length && sn.dock?.key === "hero") sq[pulse].vy -= 7; // the banner changed: its square hops
    lastPulse = pulse;
    lastKey = key;
    dockNow = sn.dock;
    nudged = false;
    const menu = !!document.querySelector(".sh.is-open");
    const px = vw / 1200;
    const wanderSize = phone ? 14 : clamp(vw * 0.014, 14, 28);
    let settled = sn.mode !== "wander";

    sq.forEach((q, j) => {
      const P = PERS[j];
      let tx = q.tx, ty = q.ty, ts = wanderSize;
      if (sn.dock) {
        const t: Pt = sn.dock.targets[j];
        [tx, ty] = t;
        ts = sn.dock.size;
        // ride along with the spot itself: in a pinned stage it does not move, so neither do they; a new spot or a jump is flown instead
        if (attached && !q.held && now > q.free && Math.abs(tx - q.ptx) < vw && Math.abs(ty - q.pty) < vh) {
          q.x += tx - q.ptx;
          q.y += ty - q.pty;
        }
        q.ptx = tx;
        q.pty = ty;
        // a mouse close to a resting square makes it lean away a little
        if (fine && sn.mode === "dock" && sn.dock.still) {
          const ax = q.x - mx, ay = q.y - my, ad = Math.hypot(ax, ay);
          if (ad < 70 && ad > 0.5) { const p = Math.sin((ad / 70) * Math.PI) * 5; tx += (ax / ad) * p; ty += (ay / ad) * p; nudged = true; } // none once the pointer is on it
        }
      } else if (now > q.next || Math.hypot(q.tx - q.x, q.ty - q.y) < (speed === "slow" ? 70 * px : 30)) {
        pick(q, j, now);
        tx = q.tx;
        ty = q.ty;
      }

      const flying = now < q.free;
      if (q.held) {
        // in the visitor's hand: the pointer handlers place it
        settled = false;
      } else if (flying) {
        // thrown: it flies on its own and bounces off the screen's edges, then goes back to what it was doing
        const fr = Math.pow(0.978, f), half = q.s / 2;
        q.vx *= fr; q.vy *= fr;
        q.x += q.vx * f; q.y += q.vy * f;
        if (q.x < half) { q.x = half; q.vx = Math.abs(q.vx) * 0.7; } else if (q.x > vw - half) { q.x = vw - half; q.vx = -Math.abs(q.vx) * 0.7; }
        if (q.y < hh + half) { q.y = hh + half; q.vy = Math.abs(q.vy) * 0.7; } else if (q.y > vh - half) { q.y = vh - half; q.vy = -Math.abs(q.vy) * 0.7; }
        if (Math.hypot(q.vx, q.vy) < 1.2) q.free = 0;
        settled = false;
      } else if (speed === "fast") {
        let k: number, c: number;
        if (sn.mode === "logo") { k = FAST.lk; c = FAST.lc; }
        else if (sn.mode === "dock") { k = FAST.dk * P.k; c = FAST.dc; }
        else {
          k = FAST.wk * P.k;
          c = FAST.wc;
          q.vy -= dy * FAST.imp;
          notice(q, j, f);
          sq.forEach((o) => {
            if (o === q) return;
            const ox = q.x - o.x, oy = q.y - o.y, d = Math.hypot(ox, oy) || 1, min = 2.4 * ts;
            if (d < min) { q.vx += (ox / d) * (min - d) * 0.012 * f; q.vy += (oy / d) * (min - d) * 0.012 * f; }
          });
        }
        q.vx += (k * (tx - q.x) - c * q.vx) * f;
        q.vy += (k * (ty - q.y) - c * q.vy) * f;
        q.x += q.vx * f;
        q.y += q.vy * f;
      } else if (sn.mode === "wander") {
        const cruise = SLOW.cruise * px * (P.k * 0.5 + 0.5), turn = SLOW.turn * px;
        const ddx = tx - q.x, ddy = ty - q.y, d = Math.hypot(ddx, ddy) || 1;
        let sx = (ddx / d) * cruise - q.vx, sy2 = (ddy / d) * cruise - q.vy;
        const sl = Math.hypot(sx, sy2);
        if (sl > turn) { sx *= turn / sl; sy2 *= turn / sl; }
        q.vx += sx * f;
        q.vy += sy2 * f;
        notice(q, j, f * 0.4);
        sq.forEach((o) => {
          if (o === q) return;
          const ox = q.x - o.x, oy = q.y - o.y, dd = Math.hypot(ox, oy) || 1, min = 2.6 * ts;
          if (dd < min) { const push = ((min - dd) / min) * turn * 2.5 * f; q.vx += (ox / dd) * push; q.vy += (oy / dd) * push; }
        });
        if (Math.hypot(q.vx, q.vy) > cruise * 1.25) { const b = Math.pow(0.95, f); q.vx *= b; q.vy *= b; }
        q.x += q.vx * f;
        q.y += q.vy * f;
      } else {
        const w = sn.mode === "dock" ? SLOW.dockW * P.k : SLOW.logoW, cap = (sn.mode === "dock" ? SLOW.dockCap : 7) * px;
        q.vx += (w * w * (tx - q.x) - 2 * w * q.vx) * f;
        q.vy += (w * w * (ty - q.y) - 2 * w * q.vy) * f;
        const v = Math.hypot(q.vx, q.vy);
        if (v > cap) { q.vx *= cap / v; q.vy *= cap / v; }
        q.x += q.vx * f;
        q.y += q.vy * f;
      }
      q.s += ((q.held ? ts * 1.25 : ts) - q.s) * Math.min(1, (q.held ? 0.3 : speed === "fast" ? 0.12 : 0.05) * f);
      q.o += ((sn.mode === "logo" || menu ? 0 : 1) - q.o) * Math.min(1, 0.07 * f);

      const wander = sn.mode === "wander" && !q.held && !flying;
      const bob = wander ? Math.sin(now / (speed === "fast" ? 900 : 1300) + q.ph) * (speed === "fast" ? 3 : 2.5) * (vw / 1440) : 0;
      const tilt = flying ? clamp(q.vx * 2.2, -40, 40) : wander || speed === "slow" ? (speed === "fast" ? clamp(q.vx * 1.6, -16, 16) : clamp(q.vx * 3, -10, 10)) : 0;
      q.r += ((sn.mode === "logo" ? 0 : tilt) - q.r) * Math.min(1, (speed === "fast" ? 0.15 : 0.06) * f);

      const el = els[j];
      el.style.transform = `translate3d(${(q.x - BASE / 2).toFixed(2)}px,${(q.y - BASE / 2 + bob).toFixed(2)}px,0) rotate(${q.r.toFixed(2)}deg) scale(${(q.s / BASE).toFixed(4)})`;
      if (Math.abs(q.o - q.shownO) > 0.004) {
        q.shownO = q.o;
        el.style.opacity = q.o < 0.01 ? "0" : q.o > 0.99 ? "1" : q.o.toFixed(3);
      }
      const grabbable = fine && q.o > 0.5 && sn.mode !== "logo";
      if (grabbable !== q.grabbable) { q.grabbable = grabbable; el.classList.toggle("is-grab", grabbable); }
      const flat = sn.dock?.key === "footer";
      if (el.classList.contains("is-flat") !== flat) el.classList.toggle("is-flat", flat);

      if (Math.hypot(q.vx, q.vy) > 0.02 || Math.abs(tx - q.x) > 0.3 || Math.abs(ty - q.y) > 0.3 || Math.abs(ts - q.s) > 0.05 || Math.abs(q.r) > 0.05) settled = false;
      if (Math.abs((sn.mode === "logo" || menu ? 0 : 1) - q.o) > 0.01) settled = false;
    });

    // sleep while sitting still on a still spot (nothing to animate); a slow poll and page events wake it
    if (settled && sn.dock?.still) sleep(sn);
    else raf = requestAnimationFrame(frame);
  };

  let asleepOn: { key: string; targets: Pt[]; hidden: boolean; pulse: number } | null = null;
  const sleep = (sn: Scene) => {
    asleepOn = sn.dock ? { key: sn.dock.key, targets: sn.dock.targets.map((t) => [t[0], t[1]] as Pt), hidden: sq[0].o < 0.5, pulse: sn.dock.pulse ?? -1 } : null;
    poll = window.setInterval(() => {
      const s = scene(performance.now());
      const was = asleepOn;
      const hidden = s.mode === "logo" || !!document.querySelector(".sh.is-open");
      const moved = !was || !s.dock || s.dock.key !== was.key || hidden !== was.hidden || (s.dock.pulse ?? -1) !== was.pulse || s.dock.targets.some((t, i) => Math.abs(t[0] - was.targets[i][0]) > 0.5 || Math.abs(t[1] - was.targets[i][1]) > 0.5);
      if (moved) wake();
    }, POLL_MS);
  };
  const wake = () => {
    if (!alive) return;
    if (poll) { window.clearInterval(poll); poll = 0; asleepOn = null; }
    if (!raf) { lastT = performance.now() - 16.67; raf = requestAnimationFrame(frame); }
  };
  const onResize = () => { measure(); wake(); };
  const onVis = () => { if (!document.hidden) wake(); };

  measure();
  // start where the logo is, invisible
  const start = logoSpot();
  sq.forEach((q, j) => {
    [q.x, q.y] = start.targets[j];
    q.tx = q.x;
    q.ty = q.y;
    q.s = start.size;
  });
  els.forEach((el) => { el.style.opacity = "0"; });

  // the page's height and section offsets change when sections measure themselves; re-read them then (cheap: offsets only)
  const ro = new ResizeObserver(() => { measure(); wake(); });
  ro.observe(document.body);
  const events: [EventTarget, string][] = [
    [window, "scroll"], [window, "resize"], [window, "rmz:layout"], [document, "visibilitychange"],
    [document, "focusin"], [document, "focusout"], [document, "pointerdown"], [document, "keydown"],
  ];
  const handler = (e: Event) => (e.type === "resize" || e.type === "rmz:layout" ? onResize() : e.type === "visibilitychange" ? onVis() : wake());
  events.forEach(([t, e]) => t.addEventListener(e, handler, { passive: true }));
  raf = requestAnimationFrame(frame);

  // ── the mouse: notice it, and let a square be picked up, thrown, or tapped (desktop pointers only) ──
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    mx = e.clientX; my = e.clientY;
    if (poll && (nudged || sq.some((q) => Math.hypot(q.x - mx, q.y - my) < 90))) wake();
  };
  const onLeave = () => { mx = my = -9999; if (nudged) wake(); };
  const drag = new Map<number, { j: number; x0: number; y0: number; t0: number; trail: [number, number, number][]; moved: boolean }>();
  const grab = els.map((el, j) => {
    const down = (e: PointerEvent) => {
      const q = sq[j];
      if (!fine || e.button !== 0 || !q.grabbable) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      q.held = true; q.free = 0; q.vx = q.vy = 0; q.gx = e.clientX - q.x; q.gy = e.clientY - q.y;
      drag.set(e.pointerId, { j, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, trail: [[e.clientX, e.clientY, e.timeStamp]], moved: false });
      el.classList.add("is-held");
      wake();
    };
    const move = (e: PointerEvent) => {
      const d = drag.get(e.pointerId);
      if (!d) return;
      const q = sq[j], t = e.timeStamp;
      d.trail.push([e.clientX, e.clientY, t]);
      while (d.trail.length > 2 && t - d.trail[0][2] > 110) d.trail.shift();
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 5) d.moved = true;
      q.x = e.clientX - q.gx; q.y = e.clientY - q.gy;
      // drawn right away, so the square stays under the hand instead of a frame behind it
      el.style.transform = `translate3d(${(q.x - BASE / 2).toFixed(2)}px,${(q.y - BASE / 2).toFixed(2)}px,0) rotate(${q.r.toFixed(2)}deg) scale(${(q.s / BASE).toFixed(4)})`;
    };
    const up = (e: PointerEvent) => {
      const d = drag.get(e.pointerId);
      if (!d) return;
      drag.delete(e.pointerId);
      const q = sq[j], t = e.timeStamp;
      q.held = false;
      el.classList.remove("is-held");
      if (!d.moved && t - d.t0 < 400) dockNow?.tap?.(j); // a plain click: the section may answer (the hero turns to that banner)
      else {
        // thrown with the hand's speed over its last moments; a hand that had stopped just lets go
        const last = d.trail[d.trail.length - 1], first = d.trail.find((s) => last[2] - s[2] <= 90) ?? last;
        const span = last[2] - first[2];
        if (t - last[2] < 100 && span > 12) {
          q.vx = clamp(((last[0] - first[0]) / span) * 16.67, -48, 48);
          q.vy = clamp(((last[1] - first[1]) / span) * 16.67, -48, 48);
          if (Math.hypot(q.vx, q.vy) > 1.5) q.free = performance.now() + 2600;
        }
      }
      wake();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => { el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
  });
  if (fine) {
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave, { passive: true });
  }

  return () => {
    grab.forEach((off) => off());
    window.removeEventListener("pointermove", onMove);
    document.documentElement.removeEventListener("pointerleave", onLeave);
    els.forEach((el) => el.classList.remove("is-grab", "is-held"));
    alive = false;
    cancelAnimationFrame(raf);
    window.clearInterval(poll);
    ro.disconnect();
    events.forEach(([t, e]) => t.removeEventListener(e, handler));
    els.forEach((el) => { el.style.opacity = "0"; });
  };
}
