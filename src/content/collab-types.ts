import type { ImageRef } from "./types";
import type { WordmarkId } from "./closing-types";

/** Content contract of the homepage Collaborations section (magnetic logos). Editable from the dashboard ("collaborations" section). */

export const PARTNER_SCALE = { min: 50, max: 160, def: 100 } as const;
export const MAGNET_SCALE = { min: 30, max: 100, def: 100 } as const;
/** The approved RMZ square. These are the defaults for every magnet setting. */
export const MAGNET_DEFAULTS = { background: "#D52518", artworkColor: "#F3E8CC", label: "RMZ — gather the collaborations" } as const;

export type CollabPartner = {
  /** Stable id (used as the React key and for reordering); never shown. */
  id: string;
  name: string;
  /** Accessible alternative text for the artwork (what a screen reader announces). */
  alt: string;
  /** Real artwork (SVG or PNG with transparency recommended). `null` = not supplied yet: the built-in placeholder `mark`, or the name as text. */
  logo: ImageRef | null;
  /** Built-in placeholder wordmark shown only while `logo` is null (the original demo entries). */
  mark: WordmarkId | null;
  /** Optional destination: the logo becomes a real link. */
  href: string | null;
  /** Hidden entries stay in the dashboard but are left off the website. */
  visible: boolean;
  /** Visual size in percent of the automatic optical size (50–160). */
  scale: number;
};

export type CollabMagnet = {
  /** Accessible label of the central button. */
  label: string;
  /** Uploaded artwork for the square; `null` = the default "RMZ" lettering. */
  artwork: ImageRef | null;
  /** Square colour. */
  background: string;
  /** Colour of the default lettering, and of uploaded artwork when `tint` is on. */
  artworkColor: string;
  /** Uploaded artwork only: paint it in one colour (uses its transparency as a stencil). Off = original colours are kept. */
  tint: boolean;
  /** Artwork size inside the square, in percent (30–100). */
  artworkScale: number;
};

/** Phones (< 768 px): two rows of logos drifting in opposite directions, the square between them. */
export const PHONE_SPEED = { drift: { min: 0, max: 60, def: 22 }, faster: { min: 20, max: 160, def: 70 } } as const;
export type CollabPhoneRows = { top: string[]; bottom: string[] };
export type CollabPhone = {
  /** Partner ids in the top row (drifts left) and the bottom row (drifts right). `null` = automatic: the first half on top. */
  rows: CollabPhoneRows | null;
  /** The rows' normal speed, px per second. */
  drift: number;
  /** Their speed after the first scroll on the held section, px per second. */
  faster: number;
  /** The section holds the screen when it is reached: the first scroll speeds the logos up, the next one moves on to the contact form. */
  hold: boolean;
};
export const PHONE_DEFAULTS: CollabPhone = { rows: null, drift: PHONE_SPEED.drift.def, faster: PHONE_SPEED.faster.def, hold: true };

export type CollaborationsContent = {
  visible: boolean;
  label: string;
  headingLead: string;
  headingEmphasis: string;
  magnet: CollabMagnet;
  partners: CollabPartner[];
  /** Missing in content saved before the phone rows existed: the defaults apply. */
  phone?: CollabPhone;
};

/**
 * The two phone rows for these (visible) partners. Saved rows keep their order; ids that no longer exist or are hidden drop out;
 * a logo in neither row (added later) joins the shorter one. No saved rows: the first half on top, the rest below.
 */
export function phoneRows(ids: string[], rows: CollabPhoneRows | null | undefined): [string[], string[]] {
  if (!rows) {
    const half = Math.ceil(ids.length / 2);
    return [ids.slice(0, half), ids.slice(half)];
  }
  const live = new Set(ids);
  const top = rows.top.filter((id, i, a) => live.has(id) && a.indexOf(id) === i);
  const bottom = rows.bottom.filter((id, i, a) => live.has(id) && !top.includes(id) && a.indexOf(id) === i);
  for (const id of ids) if (!top.includes(id) && !bottom.includes(id)) (top.length <= bottom.length ? top : bottom).push(id);
  return [top, bottom];
}
