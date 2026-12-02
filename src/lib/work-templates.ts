import type { PageBlock, ProjectPage, WorkCategory, WorkProject } from "@/content/work-types";
import { BLOCK_PRESETS, emptied, newBlockId } from "./work-blocks";
import { legacyPage, pageOf } from "./work-page";

/**
 * Starting pages for a new project. A template only sets the blocks the page starts with (kind, order, sizes); everything can be
 * changed afterwards. "standard" is the classic case study (title, facts, picture, brief, idea, execution… credits).
 */
export const PAGE_TEMPLATES: { id: string; label: string; about: string; category: WorkCategory; presets: string[] }[] = [
  { id: "brand", label: "Brand identity", about: "Title and facts, a big picture, the brief, the logo panel and colours, then pairs and threes of pictures.", category: "brand", presets: ["title", "facts", "hero", "section", "brand", "colours", "pair", "trio", "gallery", "credits"] },
  { id: "campaign", label: "Campaign", about: "A big picture, the idea beside a picture, big + small pictures, a row of reels and the credits.", category: "camp", presets: ["title", "facts", "hero", "split", "feature", "reels", "gallery", "credits"] },
  { id: "digital", label: "Digital", about: "Screens in a browser window and a phone, the brief, pairs of pictures and one wide picture.", category: "dig", presets: ["title", "facts", "hero", "section", "screens", "pair", "wide", "credits"] },
  { id: "content", label: "Content and production", about: "Lots of stills: four posts, one wide, three squares, a gallery and the credits.", category: "cont", presets: ["title", "facts", "posts", "wide", "trio", "gallery", "credits"] },
  { id: "website", label: "Website — Viewport Machine", about: "Title and facts, then the website's screenshots played desktop → tablet → mobile → side by side, a text and the credits.", category: "dig", presets: ["title", "facts", "website", "section", "credits"] },
  { id: "video", label: "Video only", about: "One main video at its own shape, a text and the credits.", category: "cont", presets: ["title", "facts", "video", "section", "credits"] },
];

/** The page a template starts with. "standard" (or an unknown id) = the classic case study for this project. */
export function templatePage(id: string, p: WorkProject): ProjectPage {
  const t = PAGE_TEMPLATES.find((x) => x.id === id);
  if (!t) return legacyPage({ ...p, page: undefined, layout: undefined, hidden: undefined });
  const blocks: PageBlock[] = [];
  for (const presetId of t.presets) {
    const preset = BLOCK_PRESETS.find((x) => x.id === presetId);
    if (preset) blocks.push({ ...preset.make(), id: newBlockId(blocks.map((b) => b.id)) } as PageBlock);
  }
  // A title and facts come first; fill the empty headings so the page reads like a case study straight away.
  for (const b of blocks) {
    if (b.type === "text" && b.numbered && !b.heading) b.heading = t.id === "video" ? "About the film" : "The brief";
    if (b.type === "split" && !b.heading) b.heading = "The idea";
  }
  return { v: 2, blocks };
}

/** Another project's page without its pictures, videos or words: the same blocks in the same order and sizes, ready to fill. */
export function copiedPage(source: WorkProject): ProjectPage {
  const taken: string[] = [];
  return {
    v: 2,
    blocks: pageOf(source).blocks.map((b) => {
      const id = newBlockId(taken);
      taken.push(id);
      return emptied(b, id);
    }),
  };
}
