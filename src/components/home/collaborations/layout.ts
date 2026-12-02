/**
 * Layout of the Collaborations field. Pure maths, no DOM: the arrangement is calculated from the visible logos' real bounds and the available width,
 * so adding, hiding, resizing or reordering logos never needs a code change.
 *
 * Three compositions, one idea — rows of logos ABOVE the square, rows BELOW it and (from six logos on) one logo on each side of it:
 *  · desktop (≥ 1024): the approved composition. Rows are balanced, spread with an even, capped gap, and wrap when the width runs out.
 *  · tablet (768–1023): the SAME composition, every mark scaled by ONE factor (fitScale) so each row stays on one line instead of breaking into 3 + 2.
 *  · phone (< 768): the composition loosened — staggered rows of 3 · 2 · [1 ■ 1] · 2 · 3, each mark knocked off its row and pushed apart so it reads
 *    hand-placed, not ruled. The scatter is deterministic: it only changes with the width or the content, never between renders.
 * Logos are never overlapped, hidden or scrolled; more logos = a taller field. `roam` is the path the square drifts along on screens without hover.
 */
export type Pt = [number, number];
export type LayoutMode = "phone" | "tablet" | "desktop";

export type Layout = {
  width: number;
  height: number;
  /** Rest centre of every logo, in field pixels (same order as the input). */
  pos: Pt[];
  /** Rest centre of the square. */
  magnet: Pt;
  /** Side of the square in px. */
  mag: number;
  /** Which logos sit above / beside / below the square. */
  groups: { top: number[]; mid: number[]; bottom: number[] };
  /** Half-ranges (x, y) around the square's home that its idle drift may aim for; it slides around marks, never through them. */
  roam: { ax: number; ay: number };
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Deterministic "random" in [-1, 1]. */
const rnd = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

/** Split `idxs` into the fewest balanced rows that each fit in `W` with at least `gap` between logos. */
export function packRows(widths: number[], idxs: number[], W: number, gap: number): number[][] {
  const k = idxs.length;
  if (!k) return [];
  for (let r = 1; r <= k; r++) {
    const rows: number[][] = [];
    const base = Math.floor(k / r);
    const extra = k % r;
    let at = 0;
    for (let q = 0; q < r; q++) {
      const c = base + (q < extra ? 1 : 0);
      rows.push(idxs.slice(at, at + c));
      at += c;
    }
    if (rows.every((row) => row.reduce((a, i) => a + widths[i], 0) + gap * (row.length - 1) <= W)) return rows;
  }
  return idxs.map((i) => [i]);
}

/** Above / beside / below the square: the upper half, two logos beside it (from six on, if they fit), the lower half. */
function groupsOf(widths: number[], room: number) {
  const n = widths.length;
  const order = [...Array(n).keys()];
  let midN = n >= 6 ? 2 : 0;
  const split = () => {
    const T = Math.ceil((n - midN) / 2);
    return { top: order.slice(0, T), mid: order.slice(T, T + midN), bottom: order.slice(T + midN) };
  };
  let g = split();
  if (midN && g.mid.some((i) => widths[i] > room)) {
    midN = 0;
    g = split();
  }
  return g;
}

type RowOpts = { mag: number; minGap: number; maxGap: number; rowGap: number; st: number; side: number; bandExtra: number };
const rowOpts = (W: number, mode: "tablet" | "desktop"): RowOpts =>
  mode === "desktop"
    ? { mag: 56, minGap: 36, maxGap: 140, rowGap: 22, st: 5, side: Math.round(clamp(W * 0.07, 70, 110)), bandExtra: 0 }
    : { mag: 52, minGap: 28, maxGap: 96, rowGap: 36, st: 4, side: Math.round(clamp(W * 0.07, 44, 110)), bandExtra: 20 };

/**
 * Tablet: ONE factor for every mark so the desktop rows (and the two marks beside the square) fit on one line with a comfortable gap.
 * 1 when they already fit; never below 0.7 (below that the rows simply wrap).
 */
export function fitScale(widths: number[], W: number): number {
  const o = rowOpts(W, "tablet");
  const g = groupsOf(widths, Infinity);
  const sum = (l: number[]) => l.reduce((a, i) => a + widths[i], 0);
  let s = 1;
  for (const row of [g.top, g.bottom]) if (row.length) s = Math.min(s, (W - 40 * (row.length - 1)) / sum(row));
  for (const i of g.mid) s = Math.min(s, (W / 2 - o.mag / 2 - o.side) / widths[i]);
  return clamp(s, 0.7, 1);
}

/** Desktop and tablet: balanced rows above, the square with one logo each side, balanced rows below. */
function rowLayout(widths: number[], heights: number[], W: number, mode: "tablet" | "desktop"): Layout {
  const o = rowOpts(W, mode);
  const half = o.mag / 2;
  const g = groupsOf(widths, W / 2 - half - o.side);
  const pos: Pt[] = Array(widths.length);
  let y = 0;
  let rowNo = 0;
  const place = (idxs: number[]) => {
    for (const row of packRows(widths, idxs, W, o.minGap)) {
      const rh = Math.max(...row.map((i) => heights[i])) + 2 * o.st;
      const cy = y + rh / 2;
      const sum = row.reduce((a, i) => a + widths[i], 0);
      const gap = clamp((W - sum) / row.length, 0, o.maxGap);
      let x = (W - (sum + gap * row.length)) / 2 + gap / 2;
      row.forEach((i, q) => {
        pos[i] = [x + widths[i] / 2, cy + ((q + rowNo) % 2 ? o.st : -o.st)]; // gentle vertical stagger so rows feel placed, not ruled
        x += widths[i] + gap;
      });
      y += rh + o.rowGap;
      rowNo++;
    }
  };
  place(g.top);
  const band = Math.max(o.mag + o.bandExtra, ...g.mid.map((i) => heights[i]));
  const cy = y + band / 2;
  if (g.mid[0] !== undefined) pos[g.mid[0]] = [W / 2 - half - o.side - widths[g.mid[0]] / 2, cy];
  if (g.mid[1] !== undefined) pos[g.mid[1]] = [W / 2 + half + o.side + widths[g.mid[1]] / 2, cy];
  y += band + o.rowGap;
  place(g.bottom);
  const height = Math.round(y - o.rowGap);
  return { width: W, height, pos, magnet: [W / 2, cy], mag: o.mag, groups: g, roam: roamOf(pos, widths, g.mid, W, cy, half, band) };
}

/** Row sizes from the outside in: 3, 2, 3, 2 … — never a lone logo at the end. */
function rowCounts(k: number): number[] {
  const c: number[] = [];
  let s = 0;
  let big = true;
  while (s < k) {
    const w = Math.min(big ? 3 : 2, k - s);
    c.push(w);
    s += w;
    big = !big;
  }
  if (c.length > 1 && c[c.length - 1] === 1) {
    c.pop();
    if (c[c.length - 1] === 2) c[c.length - 1] = 3;
    else {
      c[c.length - 1] = 2;
      c.push(2);
    }
  }
  return c;
}

/** Phones: the desktop idea loosened — staggered rows of 3 and 2 with uneven spacing, every mark nudged off its row, then pushed apart. */
function scatterLayout(widths: number[], heights: number[], W: number): Layout {
  const n = widths.length;
  const mag = 52, half = mag / 2, side = 14, minGap = 12, st = 4, jy = 13;
  const CW = Math.min(W, 440); // wide phones / small tablets: the cluster keeps its size, centred
  const x0 = (W - CW) / 2;
  const g = groupsOf(widths, CW / 2 - half - side - 4);
  const rowsOf = (list: number[], counts: number[]) => {
    const rows: number[][] = [];
    let at = 0;
    for (const c of counts) {
      for (const r of packRows(widths, list.slice(at, at + c), CW, minGap)) rows.push(r);
      at += c;
    }
    return rows;
  };
  const pos: Pt[] = Array(n);
  let y = 0;
  let rowNo = 0;
  let lastGap = 0;
  const place = (row: number[]) => {
    const rh = Math.max(...row.map((i) => heights[i])) + 2 * (st + jy);
    const cy = y + rh / 2;
    const sum = row.reduce((a, i) => a + widths[i], 0);
    const free = Math.max(0, CW - sum - minGap * (row.length - 1));
    // the free width is shared unevenly: the edges get less, every gap a different share
    const wts: number[] = [];
    for (let k = 0; k <= row.length; k++) wts.push((k === 0 || k === row.length ? 0.5 : 1) * Math.max(0.12, 1 + 0.95 * rnd(rowNo + 1, k + 1)));
    const tw = wts.reduce((a, b) => a + b, 0);
    let x = x0 + (free * wts[0]) / tw;
    row.forEach((i, q) => {
      pos[i] = [x + widths[i] / 2, cy + ((q + rowNo) % 2 ? st : -st) + jy * rnd(rowNo + 11, q + 5)];
      x += widths[i] + minGap + (free * wts[q + 1]) / tw;
    });
    lastGap = 4 + 6 * (rnd(rowNo + 21, 9) + 1);
    y += rh + lastGap;
    rowNo++;
  };
  rowsOf(g.top, rowCounts(g.top.length)).forEach(place);
  const band = Math.max(mag + 44, ...g.mid.map((i) => heights[i] + 2 * jy + 8));
  const cy = y + band / 2;
  g.mid.forEach((i, k) => {
    const dir = k === 0 ? -1 : 1;
    const slack = Math.max(0, CW / 2 - half - side - widths[i]);
    pos[i] = [W / 2 + dir * (half + side + widths[i] / 2 + slack * 0.25 * (rnd(41 + k, 1) + 1)), cy + jy * (k === 0 ? -0.8 : 0.9) + 4 * rnd(41 + k, 2)];
  });
  y += band + 10;
  rowsOf(g.bottom, rowCounts(g.bottom.length).reverse()).forEach(place);

  // loosen it: knock every mark off its row, then push apart anything closer than minGap (and out of the square's home)
  for (let i = 0; i < n; i++) {
    pos[i][0] += 30 * rnd(i + 71, 1);
    pos[i][1] += 16 * rnd(i + 71, 2);
  }
  const keep = half + 16;
  for (let it = 0; it < 120; it++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = pos[j][0] - pos[i][0], dy = pos[j][1] - pos[i][1];
        const ox = (widths[i] + widths[j]) / 2 + minGap - Math.abs(dx);
        const oy = (heights[i] + heights[j]) / 2 + minGap - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        if (ox < oy) {
          const m = (ox / 2 + 0.5) * (dx < 0 ? -1 : 1);
          pos[i][0] -= m;
          pos[j][0] += m;
        } else {
          const m = (oy / 2 + 0.5) * (dy < 0 ? -1 : 1);
          pos[i][1] -= m;
          pos[j][1] += m;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      pos[i][0] = clamp(pos[i][0], x0 + widths[i] / 2, x0 + CW - widths[i] / 2);
      const dx = pos[i][0] - W / 2, dy = pos[i][1] - cy;
      const ox = keep + widths[i] / 2 - Math.abs(dx), oy = keep + heights[i] / 2 - Math.abs(dy);
      if (ox > 0 && oy > 0) {
        moved = true;
        if (ox < oy) pos[i][0] += (ox + 0.5) * (dx < 0 ? -1 : 1);
        else pos[i][1] += (oy + 0.5) * (dy < 0 ? -1 : 1);
      }
    }
    if (!moved) break;
  }
  for (let i = 0; i < n; i++) pos[i][0] = clamp(pos[i][0], widths[i] / 2, W - widths[i] / 2);
  const top = n ? Math.min(...pos.map((p, i) => p[1] - heights[i] / 2)) : 0;
  for (let i = 0; i < n; i++) pos[i][1] -= top;
  const mcy = cy - top;
  const height = n ? Math.ceil(Math.max(...pos.map((p, i) => p[1] + heights[i] / 2))) : band;
  return { width: W, height, pos, magnet: [W / 2, mcy], mag, groups: g, roam: roamOf(pos, widths, g.mid, W, mcy, half, band) };
}

/** The drift path: left/right until just short of the marks beside the square, up/down just far enough to nudge the rows above and below. */
function roamOf(pos: Pt[], widths: number[], mid: number[], W: number, cy: number, half: number, band: number) {
  let ax = W / 2 - 2 * half;
  for (const i of mid) ax = Math.min(ax, Math.abs(pos[i][0] - W / 2) - 4);
  let ay = band / 2 + 10;
  pos.forEach((p, i) => {
    if (!mid.includes(i) && Math.abs(p[0] - W / 2) < ax + half + widths[i] / 2) ay = Math.min(ay, Math.abs(p[1] - cy) - 2);
  });
  return { ax: Math.max(0, ax), ay: Math.max(0, ay) };
}

export function computeLayout(widths: number[], heights: number[], W: number, mode: LayoutMode): Layout {
  return mode === "phone" ? scatterLayout(widths, heights, W) : rowLayout(widths, heights, W, mode);
}
