"use client";

import { useEffect, useRef } from "react";
import type { WorkProject } from "@/content/work-types";
import { PreviewFrame } from "./PreviewFrame";

export type BlockAction = "up" | "down" | "dup" | "hide" | "done";
const ACTIONS: BlockAction[] = ["up", "down", "dup", "hide", "done"];

/**
 * The project page as it will look, updating the moment you change anything (saved or not).
 * The editor sends its current values into a same-origin preview frame; nothing is written anywhere.
 * `selected` is the block being edited: framed in blue in the frame, with a bar whose buttons call `onAction`.
 * `highlight` outlines a block or picture the pointer is on in the editor; clicking a block or picture in the frame calls `onSlotClick`.
 * `follow` + `selectKey`: scroll the frame to the selected block (when it was picked in the editor, not on the page itself).
 */
export function ProjectLivePane({ project, highlight, selected, follow, selectKey, onSlotClick, onAction }: { project: WorkProject; highlight?: string | null; selected?: string | null; follow?: boolean; selectKey?: number; onSlotClick?: (id: string) => void; onAction?: (id: string, action: BlockAction) => void }) {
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
    // The frame announces itself once it is ready (and again if it reloads, e.g. after switching Desktop/Mobile).
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { type?: string; id?: unknown; action?: unknown } | null;
      if (d?.type === "rmz-preview-ready") {
        frameWindow.current = e.source as Window;
        frameWindow.current.postMessage({ type: "rmz-project-preview", project: latest.current }, window.location.origin);
        frameWindow.current.postMessage({ type: "rmz-slot-highlight", id: lit.current }, window.location.origin);
        frameWindow.current.postMessage({ type: "rmz-select", id: sel.current, scroll: true }, window.location.origin);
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

  return <PreviewFrame src="/admin/preview/project" reloadKey={0} fill title="Project page preview" label="Click any block to edit it · blue frame = the block you're editing" />;
}
