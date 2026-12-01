"use client";

import { useEffect, useRef, useState } from "react";
import type { WorkProject } from "@/content/work-types";
import { PreviewFrame } from "./PreviewFrame";

/** Same-origin channel that carries the editor's current (unsaved) values to the animated preview tab of the same project. */
export const draftChannelName = (projectId: string) => `rmz-project-draft:${projectId}`;
export type DraftMessage = { type: "hello" } | { type: "draft"; project: WorkProject; focus: string | null } | { type: "closed" };

/**
 * The project page as it will look, updating the moment you change anything (saved or not).
 * The editor sends its current values into a same-origin preview frame; nothing is written anywhere.
 * Two modes: "Still" draws every stage as an inspectable plate (pictures carry numbers; `highlight` outlines one and clicking
 * a picture calls `onSlotClick`); "Animated" runs the real page with its scroll motion inside a true-size screen.
 * With `draftId`, the same values also go to /admin/preview/project/<id>/live (a full-size animated preview in its own tab).
 */
export function ProjectLivePane({ project, highlight, onSlotClick, websiteFocus = null, draftId, motionDefault = false }: { project: WorkProject; highlight?: string | null; onSlotClick?: (id: string) => void; /** Website presentation: the stage the editor has open. */ websiteFocus?: string | null; /** Project id: share the unsaved values with the full-size animated preview tab. */ draftId?: string; motionDefault?: boolean }) {
  const [mode, setMode] = useState<"still" | "motion">(motionDefault ? "motion" : "still");
  const frameWindow = useRef<Window | null>(null);
  const latest = useRef(project);
  const lit = useRef<string | null>(highlight ?? null);
  const onClick = useRef(onSlotClick);
  const focus = useRef<string | null>(websiteFocus);

  useEffect(() => {
    onClick.current = onSlotClick;
  });

  useEffect(() => {
    latest.current = project;
    frameWindow.current?.postMessage({ type: "rmz-project-preview", project }, window.location.origin);
  }, [project]);

  useEffect(() => {
    focus.current = websiteFocus;
    frameWindow.current?.postMessage({ type: "rmz-website-focus", key: websiteFocus }, window.location.origin);
  }, [websiteFocus]);

  useEffect(() => {
    lit.current = highlight ?? null;
    frameWindow.current?.postMessage({ type: "rmz-slot-highlight", id: lit.current }, window.location.origin);
  }, [highlight]);

  useEffect(() => {
    // The frame announces itself once it is ready (and again if it reloads, e.g. after switching Desktop/Mobile).
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { type?: string; id?: unknown } | null;
      if (d?.type === "rmz-preview-ready") {
        frameWindow.current = e.source as Window;
        frameWindow.current.postMessage({ type: "rmz-project-preview", project: latest.current }, window.location.origin);
        frameWindow.current.postMessage({ type: "rmz-slot-highlight", id: lit.current }, window.location.origin);
        frameWindow.current.postMessage({ type: "rmz-website-focus", key: focus.current }, window.location.origin);
      } else if (d?.type === "rmz-slot-click" && e.source === frameWindow.current && typeof d.id === "string") {
        onClick.current?.(d.id);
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
          Still · inspect every part
        </button>
        <button type="button" aria-pressed={mode === "motion"} className={tabCls(mode === "motion")} onClick={() => setMode("motion")}>
          Animated · scroll it
        </button>
        {draftId && (
          <a className="ml-auto font-semibold text-accent underline" href={`/admin/preview/project/${draftId}/live`} target="_blank" rel="noopener">
            Open animated preview full size ↗
          </a>
        )}
      </div>
      {mode === "still" ? (
        <PreviewFrame src="/admin/preview/project" reloadKey={0} fill title="Project page preview" label="Updates as you type · hover or edit a picture or text to outline it here · click a picture to jump to its uploader" />
      ) : (
        <PreviewFrame src="/admin/preview/project?motion=1" reloadKey={1} title="Project page preview, animated" label="Your unsaved values, with the real scroll motion · scroll inside the screen" />
      )}
    </div>
  );
}
