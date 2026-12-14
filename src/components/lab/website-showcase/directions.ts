/** LAB ONLY — the four prototype directions (plain module: read by the server route and the client switch). */
export const DIRECTIONS = [
  { id: "a", label: "A", name: "The Fold" },
  { id: "b", label: "B", name: "The Viewport Machine" },
  { id: "c", label: "C", name: "The Live Exhibit" },
  { id: "d", label: "D", name: "The Rebel Cut" },
] as const;
export type DirectionId = (typeof DIRECTIONS)[number]["id"];
