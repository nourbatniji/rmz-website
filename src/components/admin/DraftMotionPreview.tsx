"use client";

import { useEffect, useState } from "react";
import type { WorkProject } from "@/content/work-types";
import { ProjectCase } from "@/components/work/ProjectCase";
import { draftChannelName, type DraftMessage } from "./ProjectLivePane";

/**
 * Full-size animated preview. Asks the open editor of this project (same browser) for its current values and follows every change;
 * with no editor open it shows the saved version. The production page component draws it, motion included.
 */
export function DraftMotionPreview({ id, saved, status }: { id: string; saved: WorkProject; status: "draft" | "published" }) {
  const [project, setProject] = useState<WorkProject>(saved);
  const [source, setSource] = useState<"saved" | "editor">("saved");
  const [focus, setFocus] = useState<string | null>(null);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(draftChannelName(id));
    ch.onmessage = (e: MessageEvent<DraftMessage>) => {
      const d = e.data;
      if (d?.type === "draft" && d.project) {
        setProject(d.project);
        setSource("editor");
        setFocus(d.focus ?? null);
      } else if (d?.type === "closed") setSource((s) => (s === "editor" ? "saved" : s));
    };
    ch.postMessage({ type: "hello" } satisfies DraftMessage);
    return () => ch.close();
  }, [id]);

  return (
    <div onClickCapture={(e) => (e.target as Element).closest("a[href='#']") && e.preventDefault()}>
      <p
        role="status"
        style={{ position: "fixed", zIndex: 80, left: 12, bottom: 12, margin: 0, padding: "6px 10px", background: "#FFCA26", color: "#0F0F0E", font: "700 11px var(--font-sans)", letterSpacing: "0.12em", textTransform: "uppercase" }}
      >
        {source === "editor" ? "Animated preview · unsaved editor values, live" : `Animated preview · saved version (${status === "published" ? "published" : "draft, not public"}) · open the editor to follow unsaved changes`}
      </p>
      <ProjectCase project={project} prev={project} next={project} contact={{ label: "Contact", href: "#" }} seed={0} websiteFocus={focus} />
    </div>
  );
}
