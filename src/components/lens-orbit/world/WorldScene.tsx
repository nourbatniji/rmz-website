"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Pose } from "./world-camera";
import type { WorldConfig } from "./world-config";

/**
 * The interior of the lens for the shared-world prototype: ONE overview image plus one dedicated image per service, all inside a single "world" layer that the
 * camera moves and zooms. The glass is 722 design units (the lens is scaled as one object by its parent), so every number below is in those units and
 * the picture is identical at any rendered size.
 *
 * Geometry: the overview is cover-fitted in the glass first (rect = Wd × Hd at offX/offY); a normalised target is measured from THAT rectangle. The camera
 * centre is clamped so the zoomed window never leaves the image. A dedicated image sits in the world layer exactly on its window (side = glass / zoom, centred
 * on the target) so it follows the same transform as the overview and lands pixel-for-pixel on arrival. Images are never stretched (object-fit: cover).
 */
export const GLASS = 722;

/** Downloads at the same time: ONE essential picture at a time (the overview, then what is being asked for, in that queue order: they would only share the same bandwidth if
 *  run together, and the first would arrive later for nothing), plus at most ONE speculative picture, which only runs while nothing essential is pending. */
export const LENS_ESSENTIAL_LIMIT = 1;
export const LENS_SPECULATIVE_LIMIT = 1;
/** A service that only becomes the target while the visitor is scrolling past waits this long before it is requested; a deliberate selection never waits. */
const PASSIVE_DWELL_MS = 250;

/**
 * Preload + decode: an image is only revealed once it can paint without a flash; the overview underlay is always present.
 *
 * Scheduling (one place, no other request is made for these files except the overview's own <img>, which the browser shares with this one):
 *  1. "essential" pictures: the deliberately selected service (click / keyboard: immediately, ahead of everything), the overview, and the services the scroll
 *     has settled on (after a short dwell, so a service merely passed on the way is not requested);
 *  2. only when every essential picture is in: the services likely to come next, then the rest, at low priority.
 * At most LENS_ESSENTIAL_LIMIT + LENS_SPECULATIVE_LIMIT downloads run at once; the limit is never exceeded (no request bypasses it). A request that is not started yet is simply dropped from the plan
 * when the visitor moves on. Nothing in flight is ever cancelled (a finished download stays in the HTTP cache).
 */
function useDecoded({ enabled, overview, urgent, deliberate, soon, rest }: { enabled: boolean; overview: string; urgent: string[]; deliberate: boolean; soon: string[]; rest: string[] }) {
  const [ready, setReady] = useState<Set<string>>(() => new Set());
  const [tick, setTick] = useState(0);
  const started = useRef<Set<string>>(new Set());
  const inflight = useRef({ essential: 0, speculative: 0 });
  // a picture that FAILED (not one that is merely slow) no longer holds the speculative ones back
  const failed = useRef<Set<string>>(new Set());
  // passive changes of the target are admitted after a dwell; the first target and any deliberate selection at once
  const urgentKey = urgent.join("|");
  const [stableKey, setStableKey] = useState(urgentKey);
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current || deliberate) { firstRun.current = false; setStableKey(urgentKey); return; }
    const t = window.setTimeout(() => setStableKey(urgentKey), PASSIVE_DWELL_MS);
    return () => window.clearTimeout(t);
  }, [urgentKey, deliberate]);
  const admitted = deliberate || stableKey === urgentKey ? urgent : [];
  const essential = [...new Set([...(deliberate ? admitted : []), overview, ...admitted])];
  const key = [enabled, essential.join("|"), soon.join("|"), rest.join("|")].join("#");
  useEffect(() => {
    if (!enabled) return; // nothing is fetched until the lens is near the viewport
    const load = (src: string, important: boolean) => {
      started.current.add(src);
      const kind = important ? "essential" : "speculative";
      inflight.current[kind]++;
      const im = new Image();
      im.decoding = "async";
      im.fetchPriority = important ? "high" : "low";
      im.src = src;
      const finish = (ok: boolean) => {
        inflight.current[kind]--;
        // a file that fails to load or decode is never marked ready: its layer stays hidden and the overview underneath stays on screen
        if (ok) setReady((s) => (s.has(src) ? s : new Set(s).add(src)));
        else { failed.current.add(src); setTick((t) => t + 1); }
      };
      if (im.decode) im.decode().then(() => finish(true), () => finish(false));
      else { im.onload = () => finish(true); im.onerror = () => finish(false); }
    };
    for (const src of essential) {
      if (started.current.has(src)) continue;
      if (inflight.current.essential >= LENS_ESSENTIAL_LIMIT) break;
      load(src, true);
    }
    const essentialPending = essential.some((s) => !ready.has(s) && !failed.current.has(s));
    if (!essentialPending) {
      for (const src of [...soon, ...rest]) {
        if (started.current.has(src)) continue;
        if (inflight.current.speculative >= LENS_SPECULATIVE_LIMIT) break;
        load(src, false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` summarises the plan; `ready`/`tick` re-run it when a download ends
  }, [key, ready, tick]);
  return ready;
}

export function WorldScene({ cfg, pose, urgent, soon = [], deliberate = false }: { cfg: WorldConfig; pose: Pose; urgent: number[]; soon?: number[]; deliberate?: boolean }) {
  const { overview, services } = cfg;
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null); // measured size when the saved image has no width/height
  const known = overview.width > 0 && overview.height > 0;
  const ow = known ? overview.width : (nat?.w ?? 1);
  const oh = known ? overview.height : (nat?.h ?? 1);
  const s0 = Math.max(GLASS / ow, GLASS / oh);
  const Wd = ow * s0, Hd = oh * s0;
  const offX = (GLASS - Wd) / 2, offY = (GLASS - Hd) / 2;
  // the camera centre in glass units, clamped so a window of size GLASS/z stays inside the fitted overview
  const centre = (nx: number, ny: number, z: number) => {
    const hw = GLASS / (2 * z);
    return {
      x: Math.min(offX + Wd - hw, Math.max(offX + hw, offX + nx * Wd)),
      y: Math.min(offY + Hd - hw, Math.max(offY + hw, offY + ny * Hd)),
    };
  };
  const P = centre(pose.cx, pose.cy, pose.z);
  const world: CSSProperties = { position: "absolute", left: 0, top: 0, width: GLASS, height: GLASS, transformOrigin: "0 0", transform: `translate(${(GLASS / 2 - pose.z * P.x).toFixed(2)}px,${(GLASS / 2 - pose.z * P.y).toFixed(2)}px) scale(${pose.z.toFixed(4)})` };

  // The lens sits ~7,000 px down the page: its pictures (a dozen large PNGs) are requested only when it is about to be reached, never during the first view.
  const host = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = host.current?.closest("section") ?? host.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "50% 0px" }); // half a screen ahead: the service artboards are not fetched while the visitor is still far above
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const imgOf = (i: number) => services[i]?.image?.src;
  const pick = (ids: number[]) => ids.flatMap((i) => (imgOf(i) ? [imgOf(i)!] : []));
  // speculative order: the likely-next services first, then the rest
  const others = services.map((_, i) => i).filter((i) => !urgent.includes(i) && !soon.includes(i));
  const ready = useDecoded({ enabled: near, overview: overview.src, urgent: pick(urgent), deliberate, soon: pick(soon), rest: pick(others) });

  return (
    <div ref={host} data-world="" style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#0F0F0E" }}>
      <div style={world}>
        {/* eslint-disable-next-line @next/next/no-img-element -- camera-driven artwork, sized in glass units */}
        <img src={near ? overview.src : undefined} alt="" draggable={false} decoding="async" fetchPriority="high" onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} style={{ position: "absolute", display: "block", left: offX, top: offY, width: Wd, height: Hd, maxWidth: "none" }} />
        {services.map((s, i) => {
          if (!s.image) return null;
          const o = pose.blend[i] ?? 0;
          const win = GLASS / s.zoom;
          const c = centre(s.target.x, s.target.y, s.zoom);
          const show = o > 0.001 && ready.has(s.image.src); // not decoded yet: the layer stays hidden and the overview underneath (already decoded, same artwork) stays on screen // an image still loading (or failed) is simply not shown: the overview underneath stays
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={s.serviceId}
              src={near && ready.has(s.image.src) ? s.image.src : undefined}
              alt=""
              draggable={false}
              decoding="async"
              data-svc={i}
              style={{ position: "absolute", display: show ? "block" : "none", left: c.x - win / 2, top: c.y - win / 2, width: win, height: win, maxWidth: "none", objectFit: "cover", objectPosition: `${s.focal.x * 100}% ${s.focal.y * 100}%`, opacity: show ? o : 0 }}
            />
          );
        })}
      </div>
    </div>
  );
}
