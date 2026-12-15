/** Declarative description of an editor form. Pure data + helpers, safe for client and server. */
export type Obj = Record<string, unknown>;
export type Errors = Record<string, string>;

type Base = { label: string; help?: string };
export type Option = { value: string; label: string };

export type Field =
  | (Base & { kind: "text"; name: string; multiline?: boolean; rows?: number; nullable?: boolean; readOnly?: boolean; placeholder?: string })
  | (Base & { kind: "color"; name: string })
  /** `options` may be computed from the object the field belongs to (e.g. "which member opens first" lists the current members). */
  | (Base & { kind: "select"; name: string; options: Option[] | ((value: Obj) => Option[]) })
  | (Base & { kind: "image"; name: string; /** The image has no alt box of its own (the entry has a separate alt-text field). */ noAlt?: boolean })
  | (Base & { kind: "toggle"; name: string; onLabel?: string; offLabel?: string })
  /** Project ids, in order, chosen from the dashboard's projects (homepage Selected work). null = automatic (the first `defaultCount` published). */
  | (Base & { kind: "projects"; name: string; max: number; defaultCount: number })
  | (Base & { kind: "range"; name: string; min: number; max: number; step?: number; unit?: string; /** Shows a live preview beside the slider. */ preview?: "partner" | "magnet"; def?: number })
  | (Base & {
      kind: "point";
      name: string;
      role: "target" | "focal";
      /** The image the point is placed on (from the whole section value and this entry); null = none yet. */
      image: (root: Obj, local: Obj) => string | null;
      /** Name of the sibling number field holding the zoom (target picker: draws the zoomed window). */
      zoomKey?: string;
    })
  | (Base & { kind: "video"; name: string })
  | (Base & { kind: "sequence"; name: string })
  | (Base & { kind: "strings"; name: string; min?: number; max?: number; fixed?: boolean; placeholder?: string; color?: boolean })
  | (Base & {
      kind: "rows";
      name: string;
      /** The entries that can be placed in the two rows (from the whole section value), in their list order. */
      items: (root: Obj) => { id: string; name: string; thumb: string | null }[];
      /** Lane titles, top then bottom. */
      lanes: [string, string];
    })
  | (Base & {
      kind: "group";
      name?: string;
      fields: Field[];
      /** Value used (and saved on the first edit) when a named group is missing in older saved content. */
      fallback?: (parent: Obj, root: Obj) => Obj;
    })
  | (Base & {
      kind: "list";
      name: string;
      item: Field[];
      /** `serviceNames`: service id → current name from the Service names section (for rows that refer to a service). */
      title: (item: Obj, index: number, serviceNames?: Record<string, string>) => string;
      min?: number;
      max?: number;
      /** No add / remove (the design fixes the count). Reordering stays available unless `fixedOrder`. */
      fixed?: boolean;
      fixedOrder?: boolean;
      /** Small picture shown in the row header (e.g. the entry's logo). */
      thumb?: (item: Obj) => string | null;
      /** Name of a boolean field: when false the row is shown dimmed with a "Hidden" tag and gets a quick Hide/Show button. */
      hideKey?: string;
      /** A new item; receives the current items (e.g. to number it after the last one). */
      blank?: (items: Obj[]) => Obj;
    });

export const COPY_STATUS_FULL: Option[] = [
  { value: "approved", label: "Approved" },
  { value: "provisional", label: "Provisional" },
  { value: "placeholder", label: "Placeholder" },
];

/** Stable JSON text (sorted keys) for comparing two content values. */
export function stableStringify(v: unknown): string {
  return JSON.stringify(v, (_k, val) =>
    val && typeof val === "object" && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val as Obj).sort(([a], [b]) => a.localeCompare(b)))
      : val,
  );
}
