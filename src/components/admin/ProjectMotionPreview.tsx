"use client";

import { useEffect, useState } from "react";
import type { WorkProject } from "@/content/work-types";
import { ProjectCase } from "@/components/work/ProjectCase";

/**
 * Runs INSIDE the editor's preview frame in its "Animated" mode: the real project page, with its scroll motion, drawn from whatever
 * the editor last sent (its unsaved values). No editing tools; links are inert. A website-block stage opened in the editor jumps the
 * sequence straight to it.
 */
export function ProjectMotionPreview() {
  const [project, setProject] = useState<WorkProject | null>(null);
  const [focus, setFocus] = useState<string | null>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const d = e.data as { type?: string; project?: WorkProject; key?: unknown } | null;
      if (d?.type === "rmz-project-preview" && d.project) setProject(d.project);
      if (d?.type === "rmz-website-focus") setFocus(typeof d.key === "string" ? d.key : null);
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "rmz-preview-ready" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  if (!project) return <div className="min-h-screen" style={{ background: "#0f0f0e" }} />;
  return (
    <div onClickCapture={(e) => (e.target as Element).closest("a") && e.preventDefault()}>
      <style>{"html,body{background:#0f0f0e}"}</style>
      <ProjectCase project={project} prev={project} next={project} contact={{ label: "Contact", href: "#" }} seed={0} websiteFocus={focus} />
    </div>
  );
}
