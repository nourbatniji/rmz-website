import type { CSSProperties, ReactNode } from "react";
import type { BlockRatio, PageBlock, PageCell, TextParts, WorkProject } from "@/content/work-types";
import { cellKind, cellRatio, fillTokens, spansOf, startsOf } from "@/lib/work-blocks";
import { blockRenders } from "@/lib/work-page";
import { luminance } from "./art";
import { FitTitle } from "./FitTitle";
import { ShowcaseVideo } from "./ShowcaseVideo";
import { DEFAULT_VISIT_LABEL, safeWebsiteUrl } from "@/content/website-presentation";
import { WebsiteViewport } from "./website/WebsiteViewport";
import { gridCols, gridSizes, responsiveImg } from "@/lib/media/responsive";

/**
 * One block of the project page (see PageBlock in src/content/work-types.ts): title, facts, a row of pictures / videos on the 12 columns,
 * picture + text, text, gallery, colours, credits or the logo panel. Every block can be moved, resized, duplicated, hidden or deleted in the dashboard.
 * Width, space above, band colour and phone behaviour come from data attributes styled in work.css (.wk-bk), so a block always sits on the page grid.
 * `editing` (dashboard preview only) tags the block (data-part) and every picture / video (data-slot "<block id>.<n>") so the editor can match them.
 */

type Ctx = { p: WorkProject; num?: string; editing?: boolean; /** Website block: the stage the editor has open ("<section id>:<desktop|tablet|mobile|compare>"). */ websiteFocus?: string | null; /** The first block with pictures: they load at once and first; every other picture loads as the visitor nears it. */ eager?: boolean };

const col = (v: string): CSSProperties => ({ gridColumn: v });
const ALIGN = { start: "start", center: "center", end: "end" } as const;
const idx = (n: number) => String(n).padStart(2, "0");
const paras = (s: string | undefined) => (s ?? "").split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);

/** Width of each title character in em, in the display face as the title shows it (upper case, its letter spacing included), measured in the browser. Lets the title be sized to stay on one line (see .wk-title). */
const TITLE_EM: Record<string, number> = {
  A: 0.719, B: 0.584, C: 0.699, D: 0.681, E: 0.556, F: 0.534, G: 0.697, H: 0.718, I: 0.275, J: 0.557, K: 0.688, L: 0.523, M: 0.838,
  N: 0.743, O: 0.767, P: 0.595, Q: 0.767, R: 0.633, S: 0.57, T: 0.584, U: 0.67, V: 0.72, W: 0.978, X: 0.709, Y: 0.656, Z: 0.594,
  "0": 0.625, "1": 0.4, "2": 0.567, "3": 0.537, "4": 0.615, "5": 0.557, "6": 0.563, "7": 0.543, "8": 0.58, "9": 0.563,
  " ": 0.2, "&": 0.621, "-": 0.37, ".": 0.256, ",": 0.256, "'": 0.257, "’": 0.224, ":": 0.316, "!": 0.296, "?": 0.492, "/": 0.442, "+": 0.61, "(": 0.38, ")": 0.38,
};
/** The title's width in em, with a little room to spare; characters not in the table count as wide ones. */
const titleEm = (name: string) => Math.max(1, [...name.toUpperCase()].reduce((sum, c) => sum + (TITLE_EM[c] ?? 0.75), 0) * 1.02);
/** The widest single word of the title, in em: a title that wraps is never sized so that one word runs past the row. */
export const wordEm = (name: string) => Math.max(1, ...name.split(/\s+/).filter(Boolean).map(titleEm));
/** With the summary off the title has the whole row. A name wider than this (in em) keeps the usual size and wraps. */
const WRAP_EM = 13;

/** "#4C0911" → "76, 9, 17". */
const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ");
/** Ink or cream, whichever reads better on the colour (WCAG contrast). */
function textOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (l + 0.05) / 0.0548 >= 0.861 / (l + 0.05) ? "var(--color-ink)" : "var(--color-cream)";
}

/**
 * Gallery on the 12 columns ("editorial"): wide items follow a rhythm (one across the page, then two side by side; a wide one left alone at the end
 * goes across). Upright and square ones sit three to a row; a row of only one or two of them is centred.
 */
function gridSpans(items: { width?: number; height?: number }[]): string[] {
  const isWide = (im: { width?: number; height?: number }) => !im.width || !im.height || im.width / im.height >= 1.2;
  const nWide = items.filter(isWide).length;
  let wideSeen = 0;
  const spans: string[] = items.map((im) => {
    if (!isWide(im)) return "span 4";
    const pos = wideSeen % 3;
    const lone = pos === 1 && wideSeen === nWide - 1;
    wideSeen++;
    return pos === 0 || lone ? "1 / -1" : "span 6";
  });
  const width = (span: string) => (span === "1 / -1" ? 12 : span === "span 6" ? 6 : 4);
  let row: number[] = [];
  let used = 0;
  const closeRow = () => {
    if (used > 0 && used < 12 && row.every((i) => spans[i] === "span 4")) {
      row.forEach((i, k) => { spans[i] = `${(12 - used) / 2 + 1 + k * 4} / span 4`; });
    }
    row = [];
    used = 0;
  };
  spans.forEach((span, i) => {
    if (used + width(span) > 12) closeRow();
    row.push(i);
    used += width(span);
    if (used === 12) closeRow();
  });
  closeRow();
  return spans;
}
/** n to a row; a shorter last row is centred. Four to a row keeps the moodboard's own placements. */
function rowSpans(count: number, per: 2 | 3 | 4): string[] {
  const MOOD: Record<number, string[]> = { 1: ["5 / span 4"], 2: ["4 / span 3", "7 / span 3"], 3: ["2 / span 3", "5 / span 3", "8 / span 4"], 4: ["span 3", "span 3", "span 3", "span 3"] };
  const span = 12 / per;
  return Array.from({ length: count }, (_, i) => {
    const rowStart = i - (i % per);
    const inRow = Math.min(per, count - rowStart);
    if (per === 4) return MOOD[inRow][i % 4];
    if (inRow === per) return `span ${span}`;
    return `${(12 - inRow * span) / 2 + 1 + (i % per) * span} / span ${span}`;
  });
}

function Play({ label }: { label: string }) {
  return (
    <>
      <span className="wk-play" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 14 14"><path d="M2 1 L13 7 L2 13 Z" fill="#F3E8CC" /></svg>
      </span>
      <span className="t-meta wk-nm s">{label}</span>
    </>
  );
}

/**
 * One picture, video, paragraph or empty space. `style` places it (grid column, margins); `stretch` = it takes the row's height
 * instead of its own shape ("same height" rows). On phones every frame takes its own shape again (--cr).
 */
function Cell({ c, fallback, style, stretch, slot, autoplay, p, eager, cols }: { c: PageCell; fallback: BlockRatio; style?: CSSProperties; stretch?: boolean; slot?: string; autoplay?: boolean; p: WorkProject; eager?: boolean; cols?: number }) {
  const k = cellKind(c);
  // Columns this cell spans (a cell stacked under another keeps its parent's): sets the srcset `sizes` of its picture.
  const span = cols ?? gridCols(style?.gridColumn);
  if (k === "empty") return <div aria-hidden="true" className="wk-cell-x" style={style} />;
  if (k === "text") return <div style={style}><p className={`t-body wk-nl wk-cell-text wk-ts-${c.textSize ?? "m"}`} style={c.textAlign && c.textAlign !== "left" ? { textAlign: c.textAlign } : undefined}>{fillTokens(c.text ?? "", p)}</p></div>;
  if (c.below) {
    const { below, ...top } = c;
    return (
      <div style={style}>
        <Cell c={top} fallback={fallback} slot={slot} autoplay={autoplay} p={p} eager={eager} cols={span} />
        <Cell c={below} fallback={fallback} style={{ marginTop: 24 }} slot={slot ? `${slot}b` : undefined} autoplay={autoplay} p={p} eager={eager} cols={span} />
      </div>
    );
  }
  const r = cellRatio(c, fallback) ?? 4 / 3;
  const own = (c.ratio ?? fallback) === "auto";
  const shape = { aspectRatio: stretch ? "auto" : String(r), "--cr": String(r) } as CSSProperties;
  const drop = c.drop ? " wk-drop" : "";
  const frame = (extra?: CSSProperties) => {
    const st = { ...shape, ...extra };
    if (k === "video") {
      const v = c.video;
      return (
        <div className={`wk-film${stretch ? " wk-fill" : ""}`} style={st} data-slot={slot}>
          {v?.src ? (
            <ShowcaseVideo src={v.src} poster={v.poster} autoplay={!!autoplay} />
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- the cover fills a frame sized by its own shape */}
              {v?.poster && <img className="wk-film-cover" src={v.poster} alt="" {...responsiveImg(v.poster, gridSizes(span))} loading={eager ? "eager" : "lazy"} decoding="async" />}
              <Play label={c.label?.trim() || "Video placeholder"} />
            </>
          )}
        </div>
      );
    }
    const im = c.image;
    if (!im?.src) return <div className="wk-ph flat" style={st} data-slot={slot} />;
    return (
      <div className={`wk-ph real${own ? " fit" : ""}`} style={st} data-slot={slot}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the frame is sized by its block */}
        <img
          src={im.src}
          alt={im.alt}
          {...responsiveImg(im.src, gridSizes(span), im.width)}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : undefined}
          decoding="async"
          style={c.position ? { objectPosition: c.position } : undefined}
        />
      </div>
    );
  };
  if (c.device === "browser")
    return (
      <div className={drop.trim() || undefined} style={{ ...style, border: "1px solid rgb(243 232 204 / 0.45)" }}>
        <div style={{ height: 32, borderBottom: "1px solid rgb(243 232 204 / 0.45)", display: "flex", alignItems: "center", padding: "0 12px" }}>
          <span className="t-meta wk-nm s" style={{ fontSize: 9, opacity: 0.7 }}>{c.label}</span>
        </div>
        {frame()}
      </div>
    );
  if (c.device === "phone")
    return (
      <div className={drop.trim() || undefined} style={{ ...style, display: "flex", justifyContent: "center" }}>
        <div style={{ width: "62%", border: "2px solid var(--color-cream)", borderRadius: 26, padding: 8 }}>{frame({ borderRadius: 18 })}</div>
      </div>
    );
  return drop ? <div className="wk-drop" style={style}>{frame()}</div> : frame(style);
}

/** The words of a text block, in order: big line, large text, body, numbered list, note. */
function Words({ b, p, gapTop = 0, split }: { b: TextParts; p: WorkProject; gapTop?: number; split?: boolean }) {
  const words = (b.display ?? "").trim().split(/\s+/).filter(Boolean);
  const end = words.pop() ?? "";
  const lead = paras(b.lead);
  const body = paras(b.body);
  const items = (b.items ?? []).filter((s) => s.trim());
  const out: ReactNode[] = [];
  const gap = () => (out.length ? undefined : gapTop || undefined);
  if (end)
    out.push(
      <p key="d" className="t-display wk-nk" style={{ fontSize: "clamp(34px,4.8cqw,72px)", marginTop: gap(), lineHeight: 0.95 }}>
        {words.join(" ")}{words.length > 0 && " "}<span className="t-italic wk-y" style={{ fontSize: "1.05em" }}>{end}</span>
      </p>,
    );
  lead.forEach((t, i) => out.push(<p key={`l${i}`} className="wk-stmt" style={{ marginTop: out.length ? (i ? "0.8em" : 24) : gap() }}>{fillTokens(t, p)}</p>));
  body.forEach((t, i) => out.push(<p key={`b${i}`} className="t-body wk-nl" style={{ marginTop: out.length ? (i ? "1em" : 24) : gap() }}>{fillTokens(t, p)}</p>));
  if (items.length)
    out.push(
      <div key="i" className="wk-list" style={{ marginTop: out.length || split ? (end || split ? 48 : 32) : gap() }}>
        {items.map((k, i) => (<div key={i}><span className="t-meta wk-nm">{idx(i + 1)}</span><span>{k}</span></div>))}
      </div>,
    );
  if (b.note?.trim()) out.push(<p key="n" className="t-meta wk-nm s" style={{ marginTop: out.length ? (end || split ? 12 : 16) : gap(), opacity: 0.7 }}>{fillTokens(b.note, p)}</p>);
  return <>{out}</>;
}

/** True when a block's words would draw nothing. */
const wordless = (t: TextParts) => !(t.display?.trim() || t.lead?.trim() || t.body?.trim() || t.note?.trim() || (t.items ?? []).some((s) => s.trim()));

/** Dashboard preview only: a dashed note where a block has nothing to show yet, so it can be seen, clicked and filled. */
function Empty({ text }: { text: string }) {
  return <p className="t-meta wk-nm s wk-bk-hint">{text}</p>;
}

/** Heading + content: heading in the left columns and content in the wide column ("side"), or heading above the content. */
function Framed({ b, num, place, children }: { b: PageBlock; num?: string; place: "side" | "above"; children: ReactNode }) {
  const h = b.heading?.trim() ? <p className="t-meta wk-nm wk-y">{num ? `${num} — ` : ""}{b.heading.trim()}</p> : null;
  if (place === "side" && b.width !== "narrow")
    return (
      <div className="wk-bk-c">
        <div className="wk-g12" style={{ rowGap: 20 }}>
          {h && <div style={col("1 / span 3")}>{h}</div>}
          <div style={col("5 / span 8")}>{children}</div>
        </div>
      </div>
    );
  return (
    <>
      {h && <div className="wk-bk-h">{h}</div>}
      <div className="wk-bk-c">{children}</div>
    </>
  );
}

export function PageBlockView({ b, p, num, editing, websiteFocus = null, eager = false }: { b: PageBlock } & Ctx) {
  const mobile = b.mobile ?? "stack";
  // The website block runs its own scroll sequence, so it never gets the page's reveal animation.
  const rv = b.motion !== "none" && b.type !== "title" && b.type !== "facts" && b.type !== "website";
  const wrap = (content: ReactNode) => (
    <section
      className={`wk-bk${rv ? " wk-rv" : ""}${mobile === "hide" ? " wk-desk" : ""}`}
      data-type={b.type}
      data-w={b.width ?? "container"}
      data-sp={b.space ?? "xl"}
      data-spm={b.spacePhone}
      data-bleed={b.bleedPhone ? "on" : undefined}
      data-fcols={b.type === "facts" && b.phoneColumns === 1 ? "1" : undefined}
      data-bg={b.background && b.background !== "none" ? b.background : undefined}
      data-motion={b.motion === "none" ? "none" : undefined}
      data-hg={b.headingGap === "s" ? "s" : undefined}
      data-part={editing ? b.id : undefined}
    >
      {content}
    </section>
  );
  const slot = (i: number | string) => (editing ? `${b.id}.${i}` : undefined);
  /** Dashboard preview only: where an empty block sits, so it can be found and filled. */
  const hint = (text: string) => wrap(<div className="wk-bk-c"><p className="t-meta wk-nm s wk-bk-hint">{text}</p></div>);

  switch (b.type) {
    case "title": {
      const place = b.summaryPlace ?? "beside";
      const summary = (b.summary ?? p.about ?? "").trim();
      const kicker = [b.showNumber === false ? "" : p.number, b.showDiscipline === false ? "" : p.discipline, b.tag ?? ""].filter((s) => s.trim()).join(" · ");
      const beside = place === "beside";
      const em = titleEm(p.name);
      return wrap(
        <div className="wk-bk-c">
          <div className="wk-g12" style={{ alignItems: "end" }}>
            <div style={col(beside ? "1 / span 8" : "1 / -1")}>
              {kicker && <p className="t-meta wk-nm wk-y">{kicker}</p>}
              <FitTitle name={p.name} em={em} mode={beside ? "column" : em > WRAP_EM ? "wrap" : "full"} wordEm={wordEm(p.name)} />
            </div>
            {beside && <div style={{ ...col("9 / span 4"), paddingBottom: 10 }}><p className="t-body wk-nl">{summary}</p></div>}
            {place === "below" && summary && <div style={{ ...col("1 / span 7"), marginTop: 24 }}><p className="t-body wk-nl">{summary}</p></div>}
          </div>
        </div>,
      );
    }
    case "facts": {
      const spans = (b.columns ?? "").split("-").map(Number).filter((x) => x >= 1 && x <= 12);
      const even = Math.max(2, Math.floor(12 / Math.max(1, b.items.length)));
      if (editing && !b.items.length) return hint("Facts · empty: add facts in the Content tab");
      return wrap(
        <div className="wk-bk-c">
          <div className="wk-g12" style={{ rowGap: 20 }}>
            {b.items.map((f, i) => {
              const span = { gridColumn: `span ${spans[i] ?? even}` };
              if (!f.label.trim() && !f.value.trim()) return <div key={i} aria-hidden="true" className="wk-cell-x" style={span} />;
              return (
                <div key={i} className="wk-meta" style={span}>
                  <p className="t-meta wk-nm s" style={{ opacity: 0.7 }}>{f.label}</p>
                  <p className="t-body wk-nl" style={{ marginTop: 6, ...(f.accent ? { color: "var(--color-orange)" } : {}) }}>{fillTokens(f.value, p)}</p>
                </div>
              );
            })}
          </div>
        </div>,
      );
    }
    case "row": {
      const spans = spansOf(b.columns);
      const starts = startsOf(spans, b.justify);
      const cells = spans.map((_, i) => b.cells[i] ?? {});
      const media = (c: PageCell) => cellKind(c) === "image" || cellKind(c) === "video";
      const nMedia = cells.filter(media).length;
      const same = (b.heights ?? "same") === "same" && nMedia > 1;
      // "Fit to shapes" (desktop): the row is one line over the columns it uses, and each picture's width follows its shape
      // (flex-grow = its width / height), so every picture shows whole at one shared height. Empty cells drop out; text keeps its share
      // of the columns. Phones stack or swipe as for any row (work.css scopes the layout to desktop).
      const fit = b.heights === "fit" && nMedia > 1;
      const filled = cells.map((c, i) => (cellKind(c) === "empty" ? -1 : i)).filter((i) => i >= 0);
      const fitFrom = filled.length ? starts[filled[0]] : 1;
      const fitCols = filled.length ? starts[filled[filled.length - 1]] + spans[filled[filled.length - 1]] - fitFrom : 12;
      const narrowest = Math.min(...spans.filter((_, i) => media(cells[i])));
      // "Same height": the first of the narrowest pictures takes the block's shape and sets the row's height; the others fill that height.
      const anchor = cells.findIndex((c, i) => media(c) && spans[i] === narrowest);
      const cellStyle = (c: PageCell, i: number): CSSProperties =>
        fit
          ? ({ "--fx": media(c) ? `${cellRatio(c, b.ratio) ?? 1} 1 0%` : `0 0 ${((spans[i] / fitCols) * 100).toFixed(3)}%` } as CSSProperties)
          : col(`${starts[i]} / span ${spans[i]}`);
      const rowStyle = (
        fit
          ? { "--fit-n": fitCols, "--fit-off": fitFrom - 1 }
          : { alignItems: same ? "stretch" : ALIGN[b.align ?? "start"] }
      ) as CSSProperties;
      const row = (
        <div className={`wk-row${same ? " same" : ""}${fit ? " fit" : ""}`} data-gap={b.gap ?? "normal"} data-m={mobile} style={rowStyle}>
          {cells.map((c, i) =>
            fit && cellKind(c) === "empty" ? null : (
              // In a "same height" or "fit to shapes" row nothing is pushed down, so every picture really shares the height.
              <Cell key={i} c={(same || fit) && c.drop ? { ...c, drop: undefined } : c} fallback={b.ratio} style={cellStyle(c, i)} stretch={same && media(c) && i !== anchor} slot={slot(i)} autoplay={b.autoplay} p={p} eager={eager} />
            ),
          )}
        </div>
      );
      return wrap(
        <Framed b={b} num={num} place={b.headingPlace ?? "above"}>
          {row}
          {b.caption?.trim() && <p className="t-meta wk-nm s wk-row-cap">{b.caption}</p>}
        </Framed>,
      );
    }
    case "split": {
      const c = b.cell;
      if (!c || cellKind(c) === "empty")
        return wrap(
          <Framed b={b} num={num} place="side">
            {editing && wordless(b) ? <Empty text="Picture + text · empty: add a picture or write its words in the Content tab" /> : <Words b={b} p={p} split />}
          </Framed>,
        );
      const span = Math.min(8, Math.max(3, b.span ?? 5));
      const left = b.side !== "right";
      const h = b.heading?.trim() ? <p className="t-meta wk-nm wk-y">{num ? `${num} — ` : ""}{b.heading.trim()}</p> : null;
      const pic = <Cell c={c} fallback={b.ratio} style={col(left ? `1 / span ${span}` : `${13 - span} / span ${span}`)} slot={slot(0)} p={p} eager={eager} />;
      return wrap(
        <div className="wk-bk-c">
          <div className="wk-g12" style={{ alignItems: ALIGN[b.align ?? "start"] }}>
            {left && pic}
            <div style={col(left ? `${span + 2} / span ${11 - span}` : `1 / span ${11 - span}`)}>
              {h}
              {editing && wordless(b) ? <Empty text="Write the words beside the picture in the Content tab" /> : <Words b={b} p={p} gapTop={h ? 24 : 0} split />}
            </div>
            {!left && pic}
          </div>
        </div>,
      );
    }
    case "text":
      return wrap(
        <Framed b={b} num={num} place={b.headingPlace ?? "side"}>
          {editing && wordless(b) ? <Empty text="Text · empty: write its words in the Content tab" /> : <Words b={b} p={p} />}
        </Framed>,
      );
    case "gallery": {
      // On the website only the items with a file show; the dashboard preview also draws the empty ones, as placeholders.
      const items = editing ? b.items : b.items.filter((c) => c.image?.src || c.video?.src || c.video?.poster);
      if (!items.length) return editing ? hint(`${b.heading?.trim() || "Gallery"} · empty: add pictures or videos in the Content tab`) : null;
      const dims = items.map((c) => (cellKind(c) === "video" ? c.video ?? {} : c.image ?? {}));
      const spans = b.arrange && b.arrange !== "editorial" ? rowSpans(items.length, Number(b.arrange) as 2 | 3 | 4) : gridSpans(dims);
      return wrap(
        <Framed b={b} num={num} place={b.headingPlace ?? "above"}>
          <div className="wk-row" data-gap="normal" data-m={mobile} style={{ alignItems: "start" }}>
            {items.map((c, i) => {
              const d = dims[i] as { width?: number; height?: number };
              const r = c.ratio && c.ratio !== "auto" ? c.ratio : d.width && d.height ? "auto" : cellKind(c) === "video" ? "16:9" : "4:3";
              return <Cell key={i} c={{ ...c, ratio: r }} fallback="auto" style={col(spans[i])} slot={slot(`g${b.items.indexOf(c)}`)} autoplay={b.autoplay} p={p} eager={eager} />;
            })}
          </div>
          {b.caption?.trim() && <p className="t-meta wk-nm s wk-row-cap">{b.caption}</p>}
        </Framed>,
      );
    }
    case "colours": {
      const colours = b.items.filter((c) => /^#[0-9a-f]{6}$/i.test(c.hex));
      if (!colours.length) return editing ? hint("Colours · empty: add colours in the Content tab") : null;
      return wrap(
        <Framed b={b} num={num} place={b.headingPlace ?? "side"}>
          <div className="wk-cols">
            {colours.map((c, i) => (
              <div key={`${i}-${c.hex}`} className="wk-col" style={{ background: c.hex, color: textOn(c.hex) }}>
                {c.name ? <p className="t-italic wk-col-n">{c.name}</p> : <span />}
                <p className="t-meta wk-nm s wk-col-v">HEX {c.hex.toUpperCase()}<br />RGB {rgbOf(c.hex)}</p>
              </div>
            ))}
          </div>
        </Framed>,
      );
    }
    case "credits":
      return wrap(
        <Framed b={b} num={num} place={b.headingPlace ?? "side"}>
          {editing && !b.items.length && <Empty text="Credits · empty: add roles and names in the Content tab" />}
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${b.columns ?? 2},minmax(0,1fr))`, gap: "20px 24px" }}>
            {b.items.map((c, i) => (
              <div key={`${i}-${c.role}`} className="wk-meta"><p className="t-meta wk-nm s" style={{ opacity: 0.7 }}>{c.role}</p><p className="t-body wk-nl" style={{ marginTop: 6 }}>{c.name ?? "[Name pending]"}</p></div>
            ))}
          </div>
        </Framed>,
      );
    case "website": {
      const visit = safeWebsiteUrl(b.url);
      const machine = <WebsiteViewport website={b} projectName={p.name} editing={editing} still={b.motion === "none"} focus={websiteFocus} />;
      const cta = visit ? (
        <div className="wsv-visit">
          <a className="wk-cta" href={visit} target="_blank" rel="noopener noreferrer">
            {b.visitLabel?.trim() || DEFAULT_VISIT_LABEL} ↗<span className="wk-vh"> (opens in a new tab)</span>
          </a>
        </div>
      ) : null;
      if (!blockRenders(b)) return editing ? hint("Website — Viewport Machine · add a section with at least one screenshot in the Content tab") : null;
      return wrap(
        <Framed b={b} num={num} place={b.headingPlace ?? "above"}>
          {cta}
          {machine}
        </Framed>,
      );
    }
    case "brand": {
      const swatches = p.palette.map((c, i) => ({ c, name: ["Ground", "Deep", "Signal", "Ink"][i], t: luminance(c) > 0.55 ? "#0F0F0E" : "#F3E8CC" }));
      if (b.panel === false && b.swatches === false) return editing ? hint("Logo panel · the panel and the swatches are both off") : null;
      return wrap(
        <div className="wk-bk-c">
          <div className="wk-g12" style={{ alignItems: "stretch", rowGap: 24 }}>
            {b.panel !== false && (
              <div style={{ ...col("1 / span 7"), background: "var(--color-cream)", color: "var(--color-ink)", padding: 48, display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: 460 }}>
                <p className="t-meta wk-nm s">{b.top}</p>
                <p className="t-display wk-nk" style={{ fontSize: "clamp(60px,10cqw,160px)" }}>{b.title?.trim() || p.name}</p>
                <p className="t-meta wk-nm s">{b.bottom}</p>
              </div>
            )}
            {b.swatches !== false && (
              <div style={{ ...col("8 / span 5"), display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 12, alignContent: "stretch" }}>
                {swatches.map((s) => (<div key={s.name} className="wk-sw" style={{ background: s.c, color: s.t }}>{s.name}<br />{s.c}</div>))}
              </div>
            )}
          </div>
        </div>,
      );
    }
  }
}
