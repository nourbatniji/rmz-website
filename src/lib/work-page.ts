import type { ImageRef } from "@/content/types";
import type { BlockRatio, PageBlock, PageCell, ProjectPage, WorkProject } from "@/content/work-types";
import { planSequence, resolveSettings } from "@/content/website-presentation";
import { isPageBlockId } from "./work-blocks";
import { blockIsEmpty, hiddenSet, resolveLayout, textOf, type BlockId } from "./work-layout";

/**
 * A project's page as blocks. Projects saved before the page was built from blocks keep their older fields (layout, hidden, images,
 * texts, gallery…); `legacyPage` turns those into the equivalent blocks, so those pages look the same and every part of them becomes
 * editable. Nothing is written until the project is saved in the dashboard, and the older fields are never removed.
 */

/** The saved page, or the one built from the older fields. */
export function pageOf(p: WorkProject): ProjectPage {
  const pg = p.page as ProjectPage | undefined;
  if (pg && pg.v === 2 && Array.isArray(pg.blocks)) return { v: 2, blocks: pg.blocks.filter((b) => b && typeof b === "object" && isPageBlockId(b.id) && typeof b.type === "string") };
  return legacyPage(p);
}

/** The small word after the discipline at the top of the page (also shown on the next-project card). */
export function tagOf(p: WorkProject): string {
  const title = pageOf(p).blocks.find((b) => b.type === "title" && !b.hidden);
  if (title && title.type === "title") return title.tag ?? "";
  return textOf(p.texts, "top.tag", "Demo project");
}

/** A block draws nothing when it has nothing to show (an empty gallery or colour strip, a logo panel with both halves off). */
export function blockRenders(b: PageBlock): boolean {
  if (b.hidden) return false;
  if (b.type === "gallery") return b.items.some((c) => !!(c.image?.src || c.video?.src || c.video?.poster));
  if (b.type === "colours") return b.items.some((c) => /^#[0-9a-f]{6}$/i.test(c.hex));
  if (b.type === "brand") return b.panel !== false || b.swatches !== false;
  if (b.type === "website") return planSequence(b, resolveSettings(b.settings)).steps.length > 0;
  return true;
}

/** Section numbers (01, 02…) for the shown blocks with a numbered heading, in page order. */
export function sectionNumbers(blocks: PageBlock[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const b of blocks) if (blockRenders(b) && b.numbered && b.heading?.trim()) out.set(b.id, String(out.size + 1).padStart(2, "0"));
  return out;
}

/** A picture keeps its own frame shape only where it differs from its block's, so choosing the block's shape changes every other picture. */
function tidyShapes(b: PageBlock): PageBlock {
  const tidy = (c: PageCell, ratio: string): PageCell => {
    const out: PageCell = { ...c };
    if (out.ratio === ratio) delete out.ratio;
    if (out.below) out.below = tidy(out.below, ratio);
    return out;
  };
  if (b.type === "row") return { ...b, cells: b.cells.map((c) => tidy(c, b.ratio)) };
  if (b.type === "split" && b.cell) return { ...b, cell: tidy(b.cell, b.ratio) };
  return b;
}

/** The older fields → the same page as blocks (same order, sizes, pictures, words, hidden parts). */
export function legacyPage(p: WorkProject): ProjectPage {
  const hidden = hiddenSet(p.hidden);
  const on = (id: string) => !hidden.has(id);
  const T = (id: string, def: string) => textOf(p.texts, id, def);
  const fit = p.frames === "picture";
  const img = (id: string): ImageRef | null => (id === "hero.image" ? p.image : p.images?.[id]) ?? null;
  /** A picture cell. With frames that follow their pictures, a picture whose size is known keeps its own shape. */
  const pic = (id: string, ratio: BlockRatio): PageCell => {
    const im = img(id);
    return { kind: "image", image: im?.src ? im : null, ratio: fit && im?.src && im.width && im.height ? "auto" : ratio };
  };
  const empty: PageCell = { kind: "empty" };
  const vid = p.video?.src ? p.video : null;
  const filmTall = !!(vid && vid.width && vid.height && vid.height > vid.width);
  const filmOwn = !!(vid && vid.width && vid.height && (filmTall || fit));
  const film = (label: string): PageCell => ({ kind: "video", video: vid ? { src: vid.src, ...(vid.width ? { width: vid.width } : {}), ...(vid.height ? { height: vid.height } : {}) } : null, ratio: filmOwn ? "auto" : "16:9", label });

  const blocks: PageBlock[] = [];
  blocks.push({ id: "b-ltitle0", type: "title", space: "s", tag: T("top.tag", "Demo project"), summaryPlace: on("top.about") ? "beside" : "none" });

  const layout = resolveLayout(p.layout);
  // What the older page actually drew, to place the film gallery the way it was (closer under a picture block).
  const drawn = layout.filter((b) => b.show && !blockIsEmpty(b.id, p.category, hidden));
  const prevDrawn = (id: BlockId) => {
    const i = drawn.findIndex((b) => b.id === id);
    return i > 0 ? drawn[i - 1].id : null;
  };

  for (const item of layout) {
    const id = item.id;
    // A block that was hidden, or whose every part was deleted, is kept (hidden) so nothing is lost.
    const off = !item.show || blockIsEmpty(id, p.category, hidden);
    const add = (b: PageBlock) => {
      const tidy = tidyShapes(b);
      blocks.push(off ? { ...tidy, hidden: true } : tidy);
    };
    const keep = (part: string) => off || on(part);
    switch (id) {
      case "meta": {
        const gap = { label: "", value: "" };
        const status = p.texts?.["meta.statusText"]?.trim() ? p.texts["meta.statusText"] : "{status}";
        add({
          id: "b-lfacts0",
          type: "facts",
          space: "m",
          columns: "3-4-2-3",
          items: [
            keep("meta.client") ? { label: "Client", value: "{client}" } : gap,
            keep("meta.services") ? { label: "Services", value: "{services}" } : gap,
            keep("meta.year") ? { label: "Year", value: "{year}" } : gap,
            keep("meta.status") ? { label: "Status", value: status, accent: true } : gap,
          ],
        });
        break;
      }
      case "hero":
        add({ id: "b-lhero00", type: "row", space: "m", columns: "12", ratio: "21:9", cells: [pic("hero.image", "21:9")] });
        break;
      case "brief":
        add({ id: "b-lbrief0", type: "text", space: "l", heading: T("brief.heading", "The brief"), numbered: true, headingPlace: "side", lead: keep("brief.text") ? p.brief : "" });
        break;
      case "idea":
        add({
          id: "b-lidea00",
          type: "split",
          space: "xl",
          heading: T("idea.heading", "The idea"),
          numbered: true,
          cell: keep("idea.image") ? pic("idea.image", "4:5") : null,
          side: "left",
          span: 5,
          ratio: "4:5",
          display: keep("idea.text") ? p.idea : "",
          items: keep("idea.keys") ? p.keys : [],
          note: keep("idea.caption") ? T("idea.caption", "Fig. 02 — Concept frame. Demo copy.") : "",
        });
        break;
      case "execution": {
        const heading = { heading: T("execution.heading", "The execution"), numbered: true, headingPlace: "above" as const };
        const first = keep("execution.image1");
        const second = keep("execution.image2") || keep("execution.image3");
        if (first || !second) add({ id: "b-lexec01", type: "row", space: "xl", width: "full", columns: "12", ratio: "16:9", cells: [pic("execution.image1", "16:9")], ...heading });
        if (second)
          add({
            id: "b-lexec02",
            type: "row",
            space: first ? "s" : "xl",
            columns: "7-1-4",
            ratio: "4:3",
            heights: "own",
            cells: [keep("execution.image2") ? pic("execution.image2", "4:3") : empty, empty, keep("execution.image3") ? { ...pic("execution.image3", "3:4"), drop: true } : empty],
            ...(first ? {} : { ...heading, headingGap: "s" as const }),
          });
        break;
      }
      case "showcase": {
        const base = { id: "b-lshow01", space: "xl" as const };
        const one = keep("showcase.image1");
        const two = keep("showcase.image2");
        if (p.category === "brand") {
          add({ ...base, type: "brand", panel: keep("showcase.logo"), swatches: keep("showcase.swatches"), top: T("showcase.logoTop", "Logo system · placeholder wordmark"), bottom: T("showcase.logoBottom", "Temporary type: Figtree · Playfair Display") });
        } else if ((p.category === "camp" || p.category === "photo" || p.category === "cont") && filmTall) {
          add({
            ...base,
            type: "row",
            columns: "4-4-4",
            ratio: "9:16",
            heights: "own",
            autoplay: !!vid?.autoplay,
            cells: [one ? pic("showcase.image1", "9:16") : empty, keep("showcase.film") ? film(p.category === "camp" ? "Key film · video placeholder · 16:9" : "Production film · video placeholder") : empty, two ? pic("showcase.image2", "9:16") : empty],
            caption: p.category === "camp" && (one || two) && keep("showcase.caption") ? T("showcase.caption", "Reels · 9:16 placeholders") : undefined,
          });
        } else if (p.category === "camp") {
          add({
            ...base,
            type: "row",
            columns: one || two ? "8-2-2" : "8",
            ratio: "16:9",
            heights: "own",
            autoplay: !!vid?.autoplay,
            cells: [keep("showcase.film") ? film("Key film · video placeholder · 16:9") : empty, ...(one || two ? [one ? pic("showcase.image1", "9:16") : empty, two ? pic("showcase.image2", "9:16") : empty] : [])],
            caption: (one || two) && keep("showcase.caption") ? T("showcase.caption", "Reels · 9:16 placeholders") : undefined,
          });
        } else if (p.category === "dig") {
          add({
            ...base,
            type: "row",
            columns: "8-4",
            ratio: "16:10",
            heights: "own",
            align: "end",
            cells: [one ? { ...pic("showcase.image1", "16:10"), device: "browser", label: T("showcase.frameLabel", "Website overview · desktop 1440 · placeholder") } : empty, two ? { ...pic("showcase.image2", "9:19"), device: "phone" } : empty],
            caption: (one || two) && keep("showcase.caption") ? T("showcase.caption", "Selected screens and responsive view. Interaction demo to be linked when the live site is verified.") : undefined,
          });
        } else {
          // Photography and video production: a column of two pictures (or the summary) beside the production film.
          let side: PageCell = empty;
          if (one && two) side = { ...pic("showcase.image1", "1:1"), below: pic("showcase.image2", "3:2") };
          else if (one) side = pic("showcase.image1", "1:1");
          else if (two) side = pic("showcase.image2", "3:2");
          else if (keep("showcase.text") && p.about) side = { kind: "text", text: "{about}", textSize: "l" };
          add({ ...base, type: "row", columns: "4-8", ratio: "16:9", heights: "own", ...(side.kind === "text" ? { align: "center" as const } : {}), autoplay: !!vid?.autoplay, cells: [side, keep("showcase.film") ? film("Production film · video placeholder") : empty] });
        }
        break;
      }
      case "films": {
        const prev = prevDrawn("films");
        add({
          id: "b-lfilms0",
          type: "gallery",
          space: prev === "hero" || prev === "showcase" ? "s" : "xl",
          arrange: "editorial",
          autoplay: !!p.filmsAutoplay,
          items: (p.films ?? []).map((f) => ({ kind: "video", video: { ...(f.src ? { src: f.src } : {}), ...(f.poster ? { poster: f.poster } : {}), ...(f.width ? { width: f.width } : {}), ...(f.height ? { height: f.height } : {}) }, label: "Reel · video placeholder" })),
        });
        break;
      }
      case "colours":
        add({ id: "b-lcolour", type: "colours", space: "xl", heading: T("colours.heading", "Colours"), headingPlace: "side", items: p.colours ?? [] });
        break;
      case "strip":
        add({ id: "b-lstrip0", type: "row", space: "s", columns: "1-3-3-4", ratio: "1:1", heights: "own", cells: [empty, keep("strip.image1") ? pic("strip.image1", "1:1") : empty, keep("strip.image2") ? pic("strip.image2", "1:1") : empty, keep("strip.image3") ? pic("strip.image3", "1:1") : empty] });
        break;
      case "gallery":
        add({ id: "b-lgallry", type: "gallery", space: "s", arrange: "editorial", items: (p.gallery ?? []).map((im) => ({ kind: "image", image: im, ratio: "auto" })) });
        break;
      case "moodboard":
        add({ id: "b-lmood00", type: "gallery", space: "xl", heading: T("moodboard.heading", "Moodboard"), numbered: true, headingPlace: "above", arrange: "4", items: (p.moodboard ?? []).map((im) => ({ kind: "image", image: im, ratio: "auto" })) });
        break;
      case "outcome":
        add({
          id: "b-loutcom",
          type: "text",
          space: "xl",
          heading: T("outcome.heading", "The outcome"),
          numbered: true,
          headingPlace: "side",
          lead: keep("outcome.statement") ? T("outcome.statement", "What was delivered.") : "",
          items: keep("outcome.list") ? p.deliverables : [],
          note: keep("outcome.note") ? T("outcome.note", "No performance results have been supplied, so none are shown.") : "",
        });
        break;
      case "credits":
        add({ id: "b-lcredit", type: "credits", space: "xl", heading: T("credits.heading", "Credits"), numbered: true, headingPlace: "side", columns: 2, items: keep("credits.list") ? p.credits : [] });
        break;
    }
  }
  return { v: 2, blocks };
}
