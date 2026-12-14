import type { WorkContent, WorkProject } from "@/content/work-types";
import { videoEmbed } from "@/lib/video-embed";
import { tagOf } from "@/lib/work-page";

/**
 * What the Red Line (homepage Selected work) needs of its content, built on the server (HomePage) so the page only ships this.
 * RedLineWork.tsx imports these types only.
 */

export type RedLineProject = {
  slug: string;
  name: string;
  /** The category line (Playfair italic), e.g. "Brand identity". */
  discipline: string;
  /** The project's small line from its page title (as on the next-project card and All Work), when it says more than the category. */
  note: string;
  /** The cover; the frame takes its shape (its saved size, else its real size once loaded). */
  image: { src: string; width?: number; height?: number } | null;
  /** The showcase film, only when the project's film plays by itself (Projects → the film's "Play automatically") and is an uploaded file. */
  video: { src: string; width?: number; height?: number } | null;
  /** Shown in the frame while the cover loads (the palette's deep colour). */
  ground: string;
};

export type RedLineContent = Pick<WorkContent, "label" | "headingLead" | "headingEmphasis" | "intro" | "emptyTitle" | "emptyBody" | "contact"> & {
  closingLabel: string;
  closingLead: string;
  closingEmphasis: string;
  /** With {count} already replaced by the number of published projects. */
  closingText: string;
};

export function toRedLineProject(p: WorkProject): RedLineProject {
  const tag = tagOf(p).trim();
  const film = p.video?.autoplay === true && p.video.src && videoEmbed(p.video.src) === null ? p.video : null;
  return {
    slug: p.slug,
    name: p.name,
    discipline: p.discipline,
    note: tag && tag.toLowerCase() !== p.discipline.trim().toLowerCase() ? tag : "",
    image: p.image ? { src: p.image.src, width: p.image.width, height: p.image.height } : null,
    video: film ? { src: film.src, width: film.width, height: film.height } : null,
    ground: p.palette?.[1] ?? "",
  };
}

/** The section's words; `published` = how many projects All Work lists (the closing line's {count}). */
export function toRedLineContent(w: Omit<WorkContent, "projects">, published: number): RedLineContent {
  return {
    label: w.label,
    headingLead: w.headingLead,
    headingEmphasis: w.headingEmphasis,
    intro: w.intro,
    emptyTitle: w.emptyTitle,
    emptyBody: w.emptyBody,
    contact: w.contact,
    closingLabel: w.closingLabel ?? "",
    closingLead: w.closingLead ?? "",
    closingEmphasis: w.closingEmphasis ?? "",
    closingText: (w.closingText ?? "").replaceAll("{count}", String(published)),
  };
}
