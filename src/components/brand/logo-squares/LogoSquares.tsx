"use client";

import { useEffect, useRef, useState } from "react";
import { loaderGate } from "@/components/brand/page-loader/loader-gate";
import type { LogoSquaresSettings } from "@/content/types";
import "./logo-squares.css";

/**
 * The logo's three squares (yellow, orange, green) travelling through the homepage — docs/logo-squares.md.
 * They wait, invisible, under the header logo (the logo itself is never changed), come out on the first scroll, wander between sections and land on
 * one spot inside each section; at the end they land on the logo in the footer. Desktop has a spot in every section; phones and tablets a light version.
 *
 * Mounted once by the full homepage. Nothing is rendered on the server, with reduced motion, or when switched off in the dashboard
 * (Header and menu → Logo squares): the page is then exactly as without it. The engine is loaded only after the page loader has gone, when the
 * browser is idle, and only reads the page: no section, scroll or input is touched.
 */
export function LogoSquares({ settings }: { settings?: LogoSquaresSettings }) {
  const enabled = settings?.enabled ?? true;
  const speed = settings?.speed === "slow" ? "slow" : "fast";
  const [on, setOn] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // wait for the loader to go (the first view has the page to itself), and never with reduced motion
  useEffect(() => {
    if (!enabled) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let live = true;
    if (!mq.matches) loaderGate.whenReleased().then(() => live && setOn(!mq.matches));
    const onChange = () => setOn(!mq.matches);
    mq.addEventListener("change", onChange);
    return () => {
      live = false;
      mq.removeEventListener("change", onChange);
    };
  }, [enabled]);

  useEffect(() => {
    const el = root.current;
    if (!on || !el) return;
    let stop: (() => void) | null = null;
    let dead = false;
    const run = () => {
      import("./squares-engine").then(({ startSquares }) => {
        if (!dead) stop = startSquares(Array.from(el.children) as HTMLElement[], speed);
      });
    };
    const idle = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(run, { timeout: 1500 }) : window.setTimeout(run, 300);
    return () => {
      dead = true;
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
      window.clearTimeout(idle);
      stop?.();
    };
  }, [on, speed]);

  if (!enabled || !on) return null;
  return (
    <div ref={root} className="lsq" aria-hidden="true">
      <span className="lsq-q" />
      <span className="lsq-q" />
      <span className="lsq-q" />
    </div>
  );
}
