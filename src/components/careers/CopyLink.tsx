"use client";

import { useState, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/** The role's shareable address and a "Copy link" button. The address shows the site it is opened on (rmz.solutions before hydration). */
export function CopyLink({ path }: { path: string }) {
  const host = useSyncExternalStore(
    noSubscribe,
    () => window.location.host.replace(/^www\./, ""),
    () => "rmz.solutions",
  );
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");

  async function copy() {
    const url = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      setState("done");
    } catch {
      setState("fail");
    }
    window.setTimeout(() => setState("idle"), 2000);
  }

  return (
    <>
      <button type="button" className="cr-copy" onClick={copy}>
        <span>
          {host}
          {path}
        </span>
        <u>{state === "done" ? "Link copied" : state === "fail" ? "Copy failed" : "Copy link"}</u>
      </button>
      <span className="cr-sr" role="status">
        {state === "done" ? "Link copied" : state === "fail" ? "The link could not be copied" : ""}
      </span>
    </>
  );
}
