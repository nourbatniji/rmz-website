"use client";

import { useEffect, useRef, useState } from "react";
import type { WorkProject } from "@/content/work-types";
import { PreviewFrame } from "./PreviewFrame";

export type BlockAction = "up" | "down" | "dup" | "hide" | "done";

/** Same-origin channel that carries the editor's current (unsaved) values to the full-size animated preview tab of the same project. */
export const draftChannelName = (projectId: string) => `rmz-project-draft:${projectId}`;
export type DraftMessage = { type: "hello" } | { type: "draft"; project: WorkProject; focus: string | null } | { type: "closed" };
const ACTIONS: BlockAction[] = ["up", "down", "dup", "hide", "done"];

/**
 * The project page as it will look, updating the moment you change anything (saved or not).
 * The editor sends its current values into a same-origin preview frame; nothing is written anywhere.
 * `selected` is the block being edited: framed in blue in the frame, with a bar whose buttons call `onAction`.
 * `highlight` outlines a block or picture the pointer is on in the editor; clicking a block or picture in the frame calls `onSlotClick`.
 * `follow` + `selectKey`: scroll the frame to the selected block (when it was picked in the editor, not on the page itself).
 * Two modes: "Still" (the editing view above: every block drawn settled, website blocks as inspectable plates) and "Animated"
 * (the real page with its scroll motion, from the same unsaved values, inside a true-size screen).
 * `websiteFocus`: the website-block stage the editor opened; Still scrolls to it, Animated jumps the sequence to it.
 * `draftId`: also share the unsaved values with /admin/preview/project/<id>/live (a full-size animated preview in its own tab).
 */
export function ProjectLivePane({ project, highlight, selected, follow, selectKey, onSlotClick, onAction, websiteFocus = null, draftId }: { project: WorkProject; highlight?: string | null; selected?: string | null; follow?: boolean; selectKey?: number; onSlotClick?: (id: string) => void; onAction?: (id: string, action: BlockAction) => void; websiteFocus?: string | null; draftId?: string }) {
  const [mode, setMode] = useState<"still" | "motion">("still");
  const focus = useRef<string | null>(websiteFocus);
  const frameWindow = useRef<Window | null>(null);
  const latest = useRef(project);
  const lit = useRef<string | null>(highlight ?? null);
  const sel = useRef<string | null>(selected ?? null);
  const onClick = useRef(onSlotClick);
  const onAct = useRef(onAction);

  useEffect(() => {
    onClick.current = onSlotClick;
    onAct.current = onAction;
  });

  useEffect(() => {
    latest.current = project;
    frameWindow.current?.postMessage({ type: "rmz-project-preview", project }, window.location.origin);
  }, [project]);

  useEffect(() => {
    lit.current = highlight ?? null;
    frameWindow.current?.postMessage({ type: "rmz-slot-highlight", id: lit.current }, window.location.origin);
  }, [highlight]);

  useEffect(() => {
    sel.current = selected ?? null;
    frameWindow.current?.postMessage({ type: "rmz-select", id: sel.current, scroll: !!follow }, window.location.origin);
  }, [selected, follow, selectKey]);

  useEffect(() => {
    focus.current = websiteFocus;
    frameWindow.current?.postMessage({ type: "rmz-website-focus", key: websiteFocus }, window.location.origin);
  }, [websiteFocus]);

  useEffect(() => {
    // The frame announces itself once it is ready (and again if it reloads, e.g. after switching Desktop/Mobile).
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { type?: string; id?: unknown; action?: unknown } | null;
      if (d?.type === "rmz-preview-ready") {
        frameWindow.current = e.source as Window;
        frameWindow.current.postMessage({ type: "rmz-project-preview", project: latest.current }, window.location.origin);
        frameWindow.current.postMessage({ type: "rmz-slot-highlight", id: lit.current }, window.location.origin);
        frameWindow.current.postMessage({ type: "rmz-select", id: sel.current, scroll: true }, window.location.origin);
        frameWindow.current.postMessage({ type: "rmz-website-focus", key: focus.current }, window.location.origin);
      } else if (e.source !== frameWindow.current) {
        return;
      } else if (d?.type === "rmz-slot-click" && typeof d.id === "string") {
        onClick.current?.(d.id);
      } else if (d?.type === "rmz-block-action" && typeof d.id === "string" && ACTIONS.includes(d.action as BlockAction)) {
        onAct.current?.(d.id, d.action as BlockAction);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // The full-size animated preview tab (if open) follows the same unsaved values.
  const channel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (!draftId || typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(draftChannelName(draftId));
    channel.current = ch;
    ch.onmessage = (e: MessageEvent<DraftMessage>) => {
      if (e.data?.type === "hello") ch.postMessage({ type: "draft", project: latest.current, focus: focus.current } satisfies DraftMessage);
    };
    const bye = () => ch.postMessage({ type: "closed" } satisfies DraftMessage);
    window.addEventListener("pagehide", bye);
    return () => {
      window.removeEventListener("pagehide", bye);
      bye();
      ch.close();
      channel.current = null;
    };
  }, [draftId]);
  useEffect(() => {
    channel.current?.postMessage({ type: "draft", project, focus: websiteFocus } satisfies DraftMessage);
  }, [project, websiteFocus]);

  const tabCls = (on: boolean) => `rounded-full border px-3 py-1 font-semibold ${on ? "border-fg/80 bg-fg/85 text-white" : "border-fg/25 hover:border-fg/60"}`;
  return (
    <div className="grid min-w-0 gap-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-fg/70" role="group" aria-label="Preview mode">
        <button type="button" aria-pressed={mode === "still"} className={tabCls(mode === "still")} onClick={() => setMode("still")}>
          Still · edit blocks
        </button>
        <button type="button" aria-pressed={mode === "motion"} className={tabCls(mode === "motion")} onClick={() => setMode("motion")}>
          Animated · scroll it
        </button>
        {draftId && (
          <span className="ml-auto flex flex-wrap gap-3">
            <a className="font-semibold text-accent underline" href={`/admin/preview/project/${draftId}/live`} target="_blank" rel="noopener">
              Animated, full size ↗
            </a>
            <a className="font-semibold text-accent underline" href={`/admin/preview/project/${draftId}`} target="_blank" rel="noopener">
              Saved version ↗
            </a>
          </span>
        )}
      </div>
      {mode === "still" ? (
        <PreviewFrame src="/admin/preview/project" reloadKey={0} fill title="Project page preview" label="Click any block to edit it · blue frame = the block you're editing" />
      ) : (
        <PreviewFrame src="/admin/preview/project?motion=1" reloadKey={1} title="Project page preview, animated" label="Your unsaved values, with the real scroll motion · scroll inside the screen" />
      )}
    </div>
  );
}
