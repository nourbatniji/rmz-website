import { SQUARES } from "@/components/brand/logo-animation/logo-artwork";

/**
 * Where the three logo squares land in each homepage section, and when (see docs/logo-squares.md).
 *
 * Read-only: every spot is found from markup the sections already render (their own classes, `aria-current`, `data-on`, inline styles they
 * already write). Nothing here changes a section, and a spot that cannot be found simply means "keep wandering".
 * Each function reads only its own section's elements (1–4 `getBoundingClientRect`), and only while that section is under the screen's centre.
 */

export type Pt = [number, number];
export type Dock = {
  key: string;
  targets: Pt[];
  size: number;
  /** false when the spot moves on its own (an orbit, loading dots), so the loop must keep running */
  still: boolean;
  /** a number that changes when the section does something to one square (the hero's current banner): that square hops */
  pulse?: number;
  /** a plain click on square j */
  tap?: (j: number) => void;
};
export type Ctx = { vw: number; vh: number; hh: number; now: number; phone: boolean };
export type SectionId = "hero" | "showreel" | "statement" | "about" | "services" | "minds" | "work" | "closing";

/** Section roots, in page order (their document offsets are cached by the engine). */
export const SECTION_ROOTS: [SectionId, string][] = [
  ["hero", ".hw-root"],
  ["showreel", "#showreel"],
  ["statement", "#statement"],
  ["about", "#about"],
  ["services", "#services"],
  ["minds", "#minds"],
  ["work", "#work"],
  ["closing", ".fu-wrap"],
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const q = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
const qa = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(sel));
const box = (el: Element) => el.getBoundingClientRect();
/** A size from the 1440 design, following the window width a little. */
const S = (ctx: Ctx, design: number) => design * clamp(ctx.vw / 1440, 0.85, 1.3);
const row = (x0: number, y: number, step: number): Pt[] => [0, 1, 2].map((j) => [x0 + j * step, y]);
/** Fraction of an element's height that is on screen below the fixed header. */
const seen = (r: DOMRect, ctx: Ctx) => (r.height ? (Math.min(r.bottom, ctx.vh) - Math.max(r.top, ctx.hh)) / r.height : 0);
/** A sticky stage that is pinned under the header right now. */
const pinned = (r: DOMRect, ctx: Ctx) => Math.abs(r.top - ctx.hh) <= 4;

// ── The logo's three squares, in the artwork's own coordinates (logo-artwork.ts), so every logo drawing maps the same way ──
const ART = Object.values(SQUARES).map(({ d }) => {
  const n = d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  const xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2 === 1);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: ((x1 - x0) + (y1 - y0)) / 2 };
});
/** The squares of a logo drawing whose viewBox is `vb`, drawn into `r` (SVG default: centred, "meet"). */
function squaresIn(r: DOMRect, vb: [number, number, number, number]): { targets: Pt[]; size: number } {
  const [vx, vy, vw, vh] = vb;
  const k = Math.min(r.width / vw, r.height / vh);
  const ox = r.left + (r.width - vw * k) / 2, oy = r.top + (r.height - vh * k) / 2;
  return { targets: ART.map((a) => [ox + (a.cx - vx) * k, oy + (a.cy - vy) * k] as Pt), size: ART[0].s * k };
}
const viewBoxOf = (svg: SVGSVGElement | null): [number, number, number, number] | null => {
  const v = svg?.viewBox?.baseVal;
  return v && v.width && v.height ? [v.x, v.y, v.width, v.height] : null;
};

/** Start: just under the header logo's own squares (the logo itself is never changed). The engine keeps them invisible here. */
export function logoSpot(): Dock {
  const img = q(".sh-logo img") ?? q(".sh-logo span") ?? q(".sh-logo");
  const r = img ? box(img) : new DOMRect(24, 20, 80, 24);
  const art = img instanceof HTMLImageElement ? squaresIn(r, [184, 463, 541, 169]) : { targets: [0.42, 0.5, 0.58].map((f) => [r.left + r.width * f, r.top + r.height * 0.3] as Pt), size: Math.max(5, r.height * 0.25) };
  const drop = Math.max(14, art.size * 2.4);
  return { key: "logo", targets: art.targets.map(([x, y]) => [x, y + drop]), size: art.size, still: true };
}

/** The hero has finished its opening (or skipped it): only then may the squares leave the logo. */
export const heroReady = () => {
  const h = q(".hw-root");
  return !h || h.getAttribute("data-open") === "done";
};

// ── Desktop (≥ 1024 px) ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

function hero(ctx: Ctx): Dock | null {
  const tabs = qa('.hw-root [aria-label="Banners"] button').slice(0, 3);
  if (tabs.length < 3) return null;
  const rs = tabs.map(box);
  if (rs[0].top < ctx.hh + 8 || rs[0].bottom > ctx.vh - 2) return null;
  const size = ctx.phone ? 10 : S(ctx, 12);
  // just above each tab, clear of its accent line and its label, at the tab's left end
  const gap = ctx.phone ? 6 : S(ctx, 8);
  // the current banner's square hops when the banner changes; a click on a square turns the wall to its banner
  const pulse = tabs.findIndex((t) => t.getAttribute("aria-pressed") === "true");
  return { key: "hero", targets: rs.map((r) => [r.left + size / 2, r.top - gap - size / 2] as Pt), size, still: true, pulse, tap: (j) => tabs[j]?.click() };
}

function showreel(ctx: Ctx): Dock | null {
  const pin = q("#showreel .cor-pin");
  if (!pin || !pinned(box(pin), ctx)) return null;
  const sq = qa("#showreel .cor-sq span");
  if (sq.length < 3) return null;
  const rs = sq.slice(0, 3).map(box);
  if (!rs[0].width || rs[0].top < ctx.hh || rs[0].bottom > ctx.vh) return null;
  return { key: "showreel", targets: rs.map((r) => [r.left + r.width / 2, r.top + r.height / 2] as Pt), size: rs[0].width, still: true };
}

function statement(ctx: Ctx): Dock | null {
  const stage = q("#statement .stm-stage.stm-on");
  if (!stage) return null;
  // the counter ("02 / 04") names the word on screen
  const idx = (parseInt(q(".stm-count", stage)?.textContent ?? "1", 10) || 1) - 1;
  const slot = q(".stm-slot", stage);
  const word = slot ? qa(":scope > .stm-lw", slot)[idx] : null;
  const letters = word ? qa(".stm-lt", word) : [];
  if (!slot || !letters.length) return null;
  // the word's RESTING end: the letters slide in and out with transforms, so their boxes are not used; their layout widths are
  const r = box(slot);
  if (!r.width || r.bottom < ctx.hh || r.top > ctx.vh) return null;
  const width = letters.reduce((a, l) => a + l.offsetWidth, 0);
  const size = clamp(r.height * 0.15, 8, 22);
  // the full stop after the current word
  return { key: `statement:${idx}`, targets: row(r.left + width + size * 0.95, r.top + r.height * 0.74, size * 1.35), size, still: true };
}

function about(ctx: Ctx): Dock | null {
  const stage = q("#about .ab-stage");
  if (!stage) return null;
  const sr = box(stage);
  if (!sr.width || sr.top > ctx.hh + ctx.vh * 0.18 || sr.bottom < ctx.vh * 0.7) return null;
  const list = q(".ab-index", stage);
  const cur = q<HTMLElement>('.ab-idx[aria-current="true"]', stage) ?? q<HTMLElement>(".ab-idx", stage);
  const name = cur && (q("b", cur) ?? cur);
  if (!list || !cur || !name) return null;
  const lr = box(list), nr = box(name);
  const size = S(ctx, 13);
  // ONE column for all items: just past the list's right edge (beyond the longest name and the divider lines), whatever the open item's length
  return { key: `about:${cur.dataset.abIdx ?? "0"}`, targets: row(lr.right + S(ctx, 30) + size / 2, nr.top + nr.height / 2, size * 1.45), size, still: true };
}

function services(ctx: Ctx): Dock | null {
  const root = q('#services.orb-root[data-variant="A"]');
  const stage = root && q('.orb-stage[data-pinned="1"]', root);
  const lens = root && q(".orb-box", root);
  if (!stage || !lens || !pinned(box(stage), ctx)) return null;
  // the lens box is 740 × 752 design units, lens centre (370, 404), rim radius 300, labels from 328: orbit in the clear ring between
  const r = box(lens), k = r.width / 740;
  const cx = r.left + 370 * k, cy = r.top + 404 * k, rad = 314 * k;
  const a0 = ctx.now / 4800 - 1.9; // one turn ≈ 30 s
  return { key: "services", targets: [0, 1, 2].map((j) => [cx + Math.cos(a0 + j * 0.12) * rad, cy + Math.sin(a0 + j * 0.12) * rad] as Pt), size: clamp(13 * k, 9, 18), still: false };
}

function minds(ctx: Ctx): Dock | null {
  const list = q("#minds .minds-list");
  if (!list || list.getAttribute("data-reveal") === "on") return null; // the columns are still growing in
  if (seen(box(list), ctx) < 0.6) return null;
  const closed = qa(".mind", list)
    .map((el, i) => ({ i, el, open: q(".mind-cover", el)?.getAttribute("aria-expanded") === "true" }))
    .filter((m) => !m.open)
    .map((m) => ({ ...m, r: box(m.el) }))
    .filter((m) => m.r.width > 0 && m.r.left >= 0 && m.r.right <= ctx.vw);
  if (closed.length < 3) return null;
  const n = closed.length;
  const pick = [Math.floor(n * 0.45), Math.floor(n * 0.7), n - 1].map((p, j, a) => (j > 0 && p <= a[j - 1] ? Math.min(n - 1, a[j - 1] + 1) : p));
  const hang = [0.55, 0.72, 0.88];
  const size = S(ctx, 14);
  return {
    key: `minds:${pick.map((p) => closed[p].i).join("-")}`,
    // hanging inside the part of each column that is on screen
    targets: pick.map((p, j) => {
      const r = closed[p].r, top = Math.max(r.top, ctx.hh), bottom = Math.min(r.bottom, ctx.vh - size * 2);
      return [r.left + r.width / 2, top + (bottom - top) * hang[j]] as Pt;
    }),
    size,
    still: true,
  };
}

function work(ctx: Ctx): Dock | null {
  const root = q("#work.rl-live");
  const pin = root && q(".rl-pin", root);
  if (!root || !pin || !pinned(box(pin), ctx)) return null;
  const items = qa("[data-rl-item]", root);
  const i = items.findIndex((el) => el.hasAttribute("data-on"));
  const size = S(ctx, 11);
  const item = items[i];
  // the opening heading and the closing line: beside their "View all work" once the words are up
  if (item && (i === 0 || i === items.length - 1) && item.hasAttribute("data-read")) {
    const a = q(".rl-below .rl-all", item);
    const r = a && box(a);
    if (r && r.width) return { key: `work:${i}`, targets: row(r.right + S(ctx, 16) + size / 2, r.top + r.height / 2, size * 1.45), size, still: true };
  }
  // a project on screen: the squares take three corners of its frame, just outside the picture
  const frame = item && item.classList.contains("rl-proj") ? q(".rl-frame", item) : null;
  if (frame) {
    const r = box(frame), o = size / 2 + S(ctx, 5);
    if (r.width > 40 && r.top >= ctx.hh && r.bottom <= ctx.vh && r.left >= 0 && r.right <= ctx.vw) {
      return { key: `work:${i}`, targets: [[r.left - o, r.top - o], [r.right + o, r.top - o], [r.right + o, r.bottom + o]], size, still: true };
    }
  }
  // the line moving between stops: parked by the rail's counter, never over the artwork or the red square's path
  const on = q(".rl-count > span[data-on]", root) ?? q(".rl-count > span", root) ?? q(".rl-count", root);
  if (!on) return null;
  const r = box(on);
  if (!r.height) return null;
  return { key: "work:rail", targets: row(r.right + S(ctx, 18) + size / 2, r.top + r.height / 2, size * 1.45), size, still: true };
}

let wasSending = false, cheerUntil = 0;

/** Collaborations, the contact form and the footer share one wrapper (the closing curtain): the footer first, then the form, then the logos. */
function closing(ctx: Ctx): Dock | null {
  // footer: home, on the faint "m" once the paper has fully unfolded
  const top = q(".fu-top");
  if (top && parseFloat(top.style.opacity || "0") >= 0.98) {
    const svg = qa<SVGSVGElement>(".fu-gh svg")[1] ?? null; // r · m · z · dot
    const vb = viewBoxOf(svg);
    if (svg && vb) {
      const r = box(svg);
      if (r.width && r.top < ctx.vh && r.bottom > ctx.hh) return { key: "footer", ...squaresIn(r, vb), still: true };
    }
  }
  // contact: one beside each label (name, email, message); while someone types, they wait at the form's top-right corner
  const form = q(".cc .ct-form") ?? q(".ct-form");
  if (form) {
    const fr = box(form);
    if (seen(fr, ctx) >= 0.8) {
      const size = S(ctx, 11);
      const a = document.activeElement;
      if (a && form.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !q<HTMLButtonElement>(".ct-cta", form)?.disabled && ctx.now >= cheerUntil && !wasSending) {
        return { key: "contact:typing", targets: [0, 1, 2].map((j) => [fr.right - size / 2 - (2 - j) * size * 1.45, fr.top + size / 2] as Pt), size, still: true };
      }
      // sending: three loading dots beside the button; sent: a short celebration over it
      const cta = q<HTMLButtonElement>(".ct-cta", form);
      const sending = !!cta?.disabled;
      const failed = !!q(".ct-err", form.parentElement ?? form)?.textContent?.trim();
      if (wasSending && !sending && !failed) cheerUntil = ctx.now + 1500;
      wasSending = sending;
      if (cta && (sending || ctx.now < cheerUntil)) {
        const r = box(cta), x0 = r.right + S(ctx, 16) + size / 2, y = r.top + r.height / 2;
        const targets = [0, 1, 2].map((j) => {
          const w = sending ? Math.max(0, Math.sin(ctx.now / 170 - j * 0.9)) * size * 0.9 : Math.abs(Math.sin(ctx.now / 150 + j * 1.1)) * size * 3.2;
          return [x0 + j * size * 1.6, y - w] as Pt;
        });
        return { key: sending ? "contact:sending" : "contact:sent", targets, size, still: false };
      }
      const labels = qa(".ct-fl", form);
      const pick = [labels[0], labels[1], labels[3] ?? labels[labels.length - 1]].filter(Boolean) as HTMLElement[];
      if (pick.length === 3) {
        const range = document.createRange();
        let shaking = false;
        const targets = pick.map((el) => {
          range.selectNodeContents(el.firstChild ?? el); // the label's own words (not the full-width block)
          const r = range.getBoundingClientRect();
          // a field that needs fixing: its square shakes its head
          const bad = !!(el.closest("label") ?? el.parentElement)?.querySelector('[aria-invalid="true"]');
          if (bad) shaking = true;
          return [r.right + S(ctx, 10) + size / 2 + (bad ? Math.sin(ctx.now / 42) * 3.5 : 0), r.top + r.height / 2] as Pt;
        });
        return { key: "contact", targets, size, still: !shaking };
      }
    }
  }
  // collaborations: stacked beside the red RMZ square, until the form starts covering the logos
  const mag = q(".cc .cm-magnet") ?? q(".cm-magnet");
  if (mag) {
    const cover = mag.closest<HTMLElement>(".cc");
    const p = cover ? parseFloat(cover.style.getPropertyValue("--p") || "0") : 0;
    const r = box(mag);
    if (p < 0.3 && r.width && r.top >= ctx.hh && r.bottom <= ctx.vh) {
      // the red square is a magnet: they circle it like planets, each on its own ring, and follow it when it moves
      const size = S(ctx, 9), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      return {
        key: "collab",
        targets: [0, 1, 2].map((j) => {
          const a = ctx.now / (1150 + j * 520) + j * 2.1, rad = r.width * (0.92 + j * 0.2);
          return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad] as Pt;
        }),
        size,
        still: false,
      };
    }
  }
  return null;
}

// ── Phones and tablets (< 1024 px): the light version — the hero tabs, the corridor's squares and the footer logo only ──────────────

function closingPhone(ctx: Ctx): Dock | null {
  const svg = q<SVGSVGElement>("#footer-stack .fc-lg svg") ?? q<SVGSVGElement>(".fc-lg svg");
  const vb = viewBoxOf(svg);
  if (!svg || !vb) return null;
  const r = box(svg);
  if (!r.width || r.top < ctx.hh || r.bottom > ctx.vh) return null;
  return { key: "footer", ...squaresIn(r, vb), still: true };
}

export const DESKTOP: Partial<Record<SectionId, (ctx: Ctx) => Dock | null>> = { hero, showreel, statement, about, services, minds, work, closing };
export const PHONE: Partial<Record<SectionId, (ctx: Ctx) => Dock | null>> = { hero, showreel, closing: closingPhone };
