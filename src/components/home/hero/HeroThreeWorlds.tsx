"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { preconnect } from "react-dom";
import type { HeroContent } from "@/content/types";
import { loaderGate } from "@/components/brand/page-loader/loader-gate";
import { pingPongProgress } from "./config";
import { corsReady, frameUrl, pickPoster } from "./frame-store";
import { PrismEngine } from "./prism-engine";
import { PrismGL } from "./prism-gl";
import { frameScrollY } from "@/lib/scroll-y";
// styles: home-sections.css (bundled for the homepage; see that file)

/**
 * HeroThreeWorlds — the homepage hero ("Three Worlds"): a full-bleed, ribbed 3-sided prism of three banners with the headline INSIDE the picture,
 * selectors bottom-left and the counter bottom-right. One component, shared by the homepage and the lab route (/lab/hero-three-worlds, which turns
 * on `preview` for the review controls and may pass `ghostBanner`).
 *
 * Picture engine = ./prism-engine (offscreen cover-crop, per-banner FrameStore, ribs) + ./config (page scroll → ping-pong frame progress); the prism rotation
 * constants and controls (auto-change, chips, arrow keys, swipe, click-to-turn, pause, reduced motion) are the long-standing hero behaviour.
 * Copy and imagery come from the homepage content (HeroContent: banner phrases, tagline, CTA, posters, sequences).
 */

const FACES = 3;
const RADIUS_PER_RIB = 0.288675;
const ROTATE_MS = 1100;
const STAGGER = 0.6;
const TRANSITION_MS = Math.round(ROTATE_MS * (1 + STAGGER));
const AUTO_MS = 5000;

// Opening (once per tab session, on entry at the top). One coordinated timeline of live text and the REAL prism (see hero-worlds.css):
//   01 WORD      0–100 ms     the final red word "perspective." large and centred on the hero's near-black.
//   02 PHOTO     100–850      a sweep (left → right) fills the WHOLE word with the banner photograph — ONE image plane clipped by the complete text, never per letter — and it holds
//                             for ≈450 ms with a very subtle horizontal drift. The plane is cover-fitted into the word's own box (centred unless a focal point exists), so it works
//                             for any banner image.
//   03 RETURN    850–1150     the red sweeps back across the lettering while the prism begins turning (OPEN_HOLD_MS) — the word is solid red again before it travels.
//   04 WORLD     850–2610     the existing prism transition (geometry, shading, stagger, easing): faces start turned away (the front face is empty) and turn the UPRIGHT first banner in.
//   05 TRAVEL    1700–2300    the SAME word (FLIP from its measured final bounds) settles into the headline during the prism's final portion.
//   06 LIVE      2150–2780    "A DIFFERENT" rises, then description, CTA, controls → the exact normal hero.
// The text and header live outside the rotating scene; frame-on-scroll and the normal prism are untouched.
const READY_WAIT_MS = 900; // first image not painted by then → show the normal hero instead (no waiting)
const OPEN_DONE_MS = 2850;
const OPEN_HOLD_MS = 850; // the prism starts turning when the world begins to appear (after beats 01–02) // everything finished → hand over to the normal behaviour (countdown starts)
// the opening's prism turn is the normal one (same duration and stagger); the WebGL renderer reads these
const OPEN_ROTATE_MS = ROTATE_MS;
const OPEN_STAGGER = STAGGER;
/** Preview-only review stages: the REAL animations are paused at these times (06 = finished). */
const STAGES = [
  { id: 1, label: "Word", t: 60 },
  { id: 2, label: "Photo", t: 650 },
  { id: 3, label: "Return", t: 1010 },
  { id: 4, label: "World", t: 1500 },
  { id: 5, label: "Travel", t: 2050 },
  { id: 6, label: "Live", t: null },
] as const;
const OPEN_KEY = "rmz-home-hero-opening-v1"; // once per tab session; the lab route passes its own key
type Phase = "pending" | "measure" | "armed" | "running" | "done"; // pending: server render / before the decision · measure: reading the headline's final bounds · armed: start pose, waiting for the first image · running · done
type Pose = { fx: number; fy: number; fs: number; ox: number; oy: number; gw: number; gh: number; gx: number; gy: number; gd: number; gsrc: string };
type View = number | null;

/** Fallback copy when the content has no phrase/tagline/CTA for a banner (older saved content). Normally these come from HeroContent. */
const PHRASES: Record<string, { lead: string; emphasis: string }> = {
  identity: { lead: "A DIFFERENT", emphasis: "perspective." },
  campaign: { lead: "IMPOSSIBLE", emphasis: "to ignore." },
  digital: { lead: "BEYOND THE", emphasis: "expected." },
};
const DESCRIPTION = "Strategy, identity, campaigns & digital experiences.";
const CTA_LABEL = "Explore our work";
const CTA_HREF = "#work";

/** The origin of an absolute URL (null for this site's own paths). */
function originOf(src: string): string | null {
  if (!/^https?:\/\//.test(src)) return null;
  try {
    return new URL(src).origin;
  } catch {
    return null;
  }
}

/** Hosts that answer image requests with CORS (this site, the Vercel Blob stores). Works on the server too (no window). */
function isCorsHost(src: string): boolean {
  if (src.startsWith("/") && !src.startsWith("//")) return true;
  try {
    return new URL(src).hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

/** Phones: a banner's optional mobile artwork (portrait poster / frames, set in the dashboard) replaces its desktop artwork below this width. Must match Tailwind's `max-md`. */
const PHONE_QUERY = "(max-width: 767.98px)";
const PHONE_MIN_WIDTH = 768;

function useMedia(query: string, server: boolean) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => server,
  );
}
function useTabHidden() {
  return useSyncExternalStore(
    (cb) => {
      document.addEventListener("visibilitychange", cb);
      return () => document.removeEventListener("visibilitychange", cb);
    },
    () => document.hidden,
    () => false,
  );
}

type HeroProps = {
  hero: HeroContent;
  /** Lab only: show the Replay / stage review controls. Never set on the homepage. */
  preview?: boolean;
  /** Lab only: which existing banner's image fills the word (default 0 = the first banner, i.e. the current banner image). */
  ghostBanner?: number;
  /** sessionStorage key for "play the opening once per tab session". */
  sessionKey?: string;
};

export function HeroThreeWorlds({ hero, preview = false, ghostBanner = 0, sessionKey = OPEN_KEY }: HeroProps) {
  // Phones show each banner's mobile artwork when it has one (a mobile poster without mobile frames = that still picture only). Everything else is unchanged.
  const phone = useMedia(PHONE_QUERY, false);
  const banners = useMemo(
    () =>
      phone
        ? hero.banners.map((b) =>
            b.mobilePoster || b.mobileSequence
              ? { ...b, poster: b.mobilePoster ?? b.poster, posterSizes: b.mobilePoster ? undefined : b.posterSizes, sequence: b.mobileSequence ?? (b.mobilePoster ? null : b.sequence) }
              : b,
          )
        : hero.banners,
    [phone, hero.banners],
  );
  const wide = useMedia("(min-width: 1024px)", true);
  const mid = useMedia("(min-width: 640px)", true);
  const reduced = useMedia("(prefers-reduced-motion: reduce)", false);
  const tabHidden = useTabHidden();
  // True while the homepage loader cover is up (server snapshot false: the hero's own server render never depends on it). Nothing of the opening or the auto-change
  // countdown may run behind the cover; see "Loader handoff" below. Always false on the lab route and in the admin preview (no cover exists there).
  const holding = useSyncExternalStore(loaderGate.subscribe, loaderGate.isHolding, () => false);
  const ribCount = wide ? 30 : mid ? 20 : 12;

  const [turns, setTurns] = useState(0);
  const [ready, setReady] = useState(false);
  const [userPaused, setUserPaused] = useState<boolean | null>(null);
  const [announce, setAnnounce] = useState("");
  const [leaving, setLeaving] = useState<number[]>([]);
  const [boot, setBoot] = useState(true);
  const [phase, setPhaseState] = useState<Phase>("pending");
  const [intro, setIntro] = useState(false);
  const [pose, setPose] = useState<Pose | null>(null);
  const [view, setView] = useState<View>(null); // preview-only: which review pose is held
  const heldRef = useRef<number | null>(null); // preview-only: animation time being held (null = play normally)
  const phaseRef = useRef<Phase>("pending");
  const setPhase = (p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  };
  const paused = userPaused ?? reduced;
  const face = ((turns % FACES) + FACES) % FACES;

  const sectionRef = useRef<HTMLElement>(null);
  const wallRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLCanvasElement[][]>([]);
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const posterRef = useRef<HTMLImageElement>(null);
  const engineRef = useRef<PrismEngine | null>(null);
  const lastTurn = useRef<{ to: number; instant: boolean } | null>(null);
  // Renderer: "gl" = one WebGL canvas for the whole wall (the default; the server HTML has just that one canvas). "2d" = the fallback where WebGL is not
  // available (or its context is lost): one canvas per rib face, rotated with CSS 3D transforms, created only then.
  const [renderer, setRenderer] = useState<"gl" | "2d">("gl");
  const swipe = useRef<{ x: number; moved: boolean } | null>(null);
  const settle = useRef(0);
  const lastFace = useRef(0);
  /** Finish the opening NOW (every running transition/animation jumps to its end state). Never touches scroll. */
  const finishOpening = () => {
    if (phaseRef.current === "done") return;
    engineRef.current?.finishTurn();
    try {
      sectionRef.current?.getAnimations({ subtree: true }).forEach((a) => {
        try { a.finish(); } catch { /* ignore */ }
      });
    } catch { /* ignore */ }
    setPhase("done");
  };

  /** The loader gave up waiting (its bounded timeout): the usable static hero — no opening, no delayed entrance of the copy. */
  const abandonOpening = () => {
    if (phaseRef.current === "done") return;
    setIntro(false);
    finishOpening();
  };

  const turn = (delta: number, manual: boolean) => {
    finishOpening(); // a selection during the opening finishes it first, then is honoured
    settle.current = TRANSITION_MS;
    setBoot(false);
    setTurns((t) => t + delta);
    const nf = (((turns + delta) % FACES) + FACES) % FACES;
    if (manual) setAnnounce(`Banner ${nf + 1} of ${FACES}: ${banners[nf].label}`);
  };

  // Phrase layers follow `face` (the only input): the old face starts leaving, the new one is no longer leaving.
  useEffect(() => {
    const prev = lastFace.current;
    lastFace.current = face;
    if (prev === face) return;
    window.setTimeout(() => setLeaving((l) => [...l.filter((x) => x !== face && x !== prev), prev]), 0);
  }, [face]);

  // Decide whether to play: once per tab session, only on entry at the top (not reload/back-forward, not restored scroll, not an anchor entry, not reduced motion).
  // Layout effect = before the first paint of the hydrated hero, so the completed headline never flashes before the opening state is in place.
  useLayoutEffect(() => {
    let skip = false;
    try {
      skip = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (nav && nav.type !== "navigate") skip = true;
      if (window.location.hash) skip = true;
      if (window.scrollY > 8) skip = true;
      if (sessionStorage.getItem(sessionKey)) skip = true;
    } catch { /* storage blocked etc.: play (still harmless) */ }
    const fontsOk = () => !document.fonts || document.fonts.status === "loaded";
    const held = loaderGate.isHolding(); // the loader cover is up: its own bounded timeout owns the waiting, so the hero's local timers start only after it leaves
    if (phaseRef.current === "pending") {
      if (skip) {
        setPhase("done"); // eslint-disable-line react-hooks/set-state-in-effect
      } else {
        try { sessionStorage.setItem(sessionKey, "1"); } catch { /* ignore */ }
        setIntro(true);
        if (fontsOk()) setPhase("measure");
        else {
          // fonts not ready yet: give them a moment, otherwise show the normal hero (the measurement needs the real glyphs)
          Promise.race([document.fonts.ready, held ? loaderGate.whenReleased() : new Promise((r) => window.setTimeout(r, 700))]).then(() => {
            if (phaseRef.current !== "pending") return;
            if (loaderGate.outcome() === "timeout") abandonOpening();
            else setPhase(fontsOk() ? "measure" : "done");
          });
        }
      }
    }
    // Static fallback: if anything stalls before the decision, show the normal hero (poster).
    let wd = 0;
    let unsub = () => {};
    const armWatchdog = () => { wd = window.setTimeout(() => { if (phaseRef.current === "pending" || phaseRef.current === "measure") setPhase("done"); }, 2500); };
    if (held) unsub = loaderGate.subscribe(() => { if (!loaderGate.isHolding()) { unsub(); armWatchdog(); } });
    else armWatchdog();
    return () => { window.clearTimeout(wd); unsub(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- decided once on mount; sessionKey is a constant for a given page
  }, []);

  // Measure the REAL final bounds of "perspective." (fonts are ready) and derive the start pose of the very same element: large and centred in the hero.
  /* eslint-disable react-hooks/set-state-in-effect -- reading layout then arming must happen before paint */
  useLayoutEffect(() => {
    if (phase !== "measure") return;
    const sec = sectionRef.current;
    const sp = sec?.querySelector(".hw-phrase[data-state=active] .hw-line.t-italic > span");
    const wr = sp?.parentElement;
    if (!sec || !sp || !wr) { setPhase("done"); return; }
    const range = document.createRange();
    range.selectNodeContents(sp);
    const tr = range.getBoundingClientRect(); // the text's own box (the span is block-level: its rect is the column width)
    const wb = wr.getBoundingClientRect();
    const sb = sec.getBoundingClientRect();
    if (!tr.width || !tr.height) { setPhase("done"); return; }
    const usable = sb.width - 2 * tr.left; // tr.left is the page gutter: the headline's left edge
    const fs = Math.min((usable * (sb.width < 640 ? 0.92 : 0.85)) / tr.width, (sb.height * 0.5) / tr.height, 4); // ~85 % of the usable width, whole word inside the viewport
    const cx = sb.left + sb.width / 2, cy = sb.top + sb.height / 2;
    const fx = cx - (fs * tr.width) / 2 - tr.left, fy = cy - (fs * tr.height) / 2 - tr.top;
    // One image plane for the whole word: the banner's image cover-fitted into the word's own box (+6 % width of room for a subtle drift). Content-independent: only the
    // image's size is used; the crop is centred (no focal-point field exists on a banner today — add one here if it ever does).
    const poster = banners[Math.min(ghostBanner, banners.length - 1)]?.poster;
    let g = { gw: 0, gh: 0, gx: 0, gy: 0, gd: 0 };
    if (poster && poster.width && poster.height) {
      const k = Math.max((tr.width * 1.06) / poster.width, tr.height / poster.height);
      const gw = poster.width * k, gh = poster.height * k;
      const spare = gw - tr.width;
      g = { gw, gh, gx: -spare * 0.2, gy: (tr.height - gh) * 0.5, gd: -spare * 0.6 };
    }
    // the word is filled with the poster file the page already has (the <img> below picked it from its sizes), so the opening downloads nothing extra
    const gb = banners[Math.min(ghostBanner, banners.length - 1)];
    const gsrc = (ghostBanner === 0 && posterRef.current?.currentSrc) || (gb ? pickPoster(gb, Math.round(sb.width * (window.devicePixelRatio || 1))) : "");
    setPose({ fs, fx, fy, ox: tr.left - wb.left, oy: tr.top - wb.top, ...g, gsrc });
    setPhase("armed");
  }, [phase, banners, ghostBanner]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Armed → running once the first image has painted (the engine's existing readiness). Two frames are allowed to paint the start pose first. If the image is not
  // ready within READY_WAIT_MS the normal hero is shown instead — no loader, no gate.
  // Loader handoff: while the cover is up the hero stays armed (start pose, nothing running, no ready-timeout). When the cover has left, this effect runs again and starts
  // the opening exactly once — `phase` only ever moves forward — or, if the loader was dismissed by its timeout, the static hero is shown instead (next effect).
  useEffect(() => {
    if (phase !== "armed" || holding || loaderGate.isHolding()) return;
    if (loaderGate.outcome() === "timeout") { abandonOpening(); return; }
    let r1 = 0, r2 = 0, to = 0;
    if (ready) {
      r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => { if (phaseRef.current === "armed") setPhase("running"); }); });
    } else {
      to = window.setTimeout(() => { if (phaseRef.current === "armed") setPhase("done"); }, READY_WAIT_MS);
    }
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); window.clearTimeout(to); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- abandonOpening only touches refs/setState
  }, [phase, ready, holding]);

  useEffect(() => {
    if (holding || loaderGate.outcome() !== "timeout") return;
    abandonOpening(); // the loader gave up waiting: the usable static hero (poster, word, copy), no opening
    // eslint-disable-next-line react-hooks/exhaustive-deps -- abandonOpening only touches refs/setState
  }, [holding]);

  useEffect(() => {
    if (phase !== "running") return;
    if (heldRef.current !== null) {
      // preview-only review pose: pause the REAL animations at the chosen time (no auto-completion while held)
      const t = heldRef.current;
      const id = requestAnimationFrame(() => {
        sectionRef.current?.getAnimations({ subtree: true }).forEach((a) => { a.pause(); a.currentTime = t; });
        engineRef.current?.holdTurn(t);
      });
      return () => cancelAnimationFrame(id);
    }
    const t = window.setTimeout(() => { if (phaseRef.current === "running") setPhase("done"); }, OPEN_DONE_MS);
    return () => window.clearTimeout(t);
  }, [phase]);

  // Any scroll / wheel / touch / key / pointer input finishes the opening immediately. Nothing is prevented, scroll is never locked or reset.
  useEffect(() => {
    if (phase !== "armed" && phase !== "running") return;
    const fin = (e: Event) => {
      if ((e.target as Element | null)?.closest?.("[data-hw-preview]")) return; // the preview-only controls are not user input to the page
      finishOpening();
    };
    const onScroll = () => { if (window.scrollY > 2) finishOpening(); };
    const evs = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    evs.forEach((e) => window.addEventListener(e, fin, { passive: true }));
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      evs.forEach((e) => window.removeEventListener(e, fin));
      window.removeEventListener("scroll", onScroll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- finishOpening only touches refs/setState
  }, [phase]);

  // Prototype-only review controls. Replay: back to the top + first banner, then measure → arm → run. WORD / WORLD: the same run, with the real animations held at
  // 250 ms / 940 ms. FINAL: the finished normal hero.
  const restart = () => {
    finishOpening();
    window.scrollTo({ top: 0, behavior: "instant" });
    lastFace.current = 0;
    settle.current = 0;
    setLeaving([]);
    setBoot(true);
    setTurns(0);
    setIntro(true);
    setPhase("measure");
  };
  const replay = () => {
    heldRef.current = null;
    engineRef.current?.holdTurn(null);
    setView(null);
    restart();
  };
  const review = (id: number) => {
    setView(id);
    const t = STAGES.find((x) => x.id === id)?.t ?? null;
    if (t === null) {
      heldRef.current = null;
      engineRef.current?.holdTurn(null);
      finishOpening();
      return;
    }
    heldRef.current = t;
    if (phaseRef.current === "running") {
      sectionRef.current?.getAnimations({ subtree: true }).forEach((a) => { a.pause(); a.currentTime = t; });
      engineRef.current?.holdTurn(t);
    }
    else if (phaseRef.current === "done" || phaseRef.current === "pending") restart();
  };

  useEffect(() => {
    if (window.matchMedia(PHONE_QUERY).matches !== phone) return; // hydration is about to re-render with the phone/desktop artwork: don't start loading the wrong one
    const wall = wallRef.current!;
    const dpr = window.devicePixelRatio || 1;
    // WebGL first; the 2D renderer only where it is not available. The GL renderer asks the engine what each face shows on every frame it draws.
    // WebGL can only read pictures served with CORS: if a banner's files live somewhere else, the 2D renderer draws them instead
    const corsOk = banners.every((b) => corsReady(b.poster?.src ?? "") && (!b.sequence || corsReady(frameUrl(b.sequence, 0))));
    const canvas = renderer === "gl" && corsOk ? glCanvasRef.current : null;
    const gl = canvas ? PrismGL.create(canvas, () => engineRef.current?.faceSources() ?? []) : null;
    if (renderer === "gl" && !gl) {
      setRenderer("2d"); // capability detection, once
      return;
    }
    const engine = new PrismEngine(banners, () => setReady(true), {
      deferSequences: loaderGate.isHolding(),
      frameWidth: Math.round(wall.clientWidth * Math.min(dpr, 1.5)), // the smallest saved frame size that covers the wall
      firstPoster: () => posterRef.current?.currentSrc || "", // the poster the page already loaded (same srcset choice), never a second copy
    });
    engineRef.current = engine;
    if (gl) {
      engine.setGL(gl);
      gl.onContextLost(() => setRenderer("2d"));
    }
    const section = sectionRef.current!;
    let intersecting = false;
    let bottom = 0;
    // Scroll can precede the observer by a frame. A jump past the hero must not start another batch.
    const progress = () => {
      const y = frameScrollY();
      const visible = intersecting && !document.hidden && y < bottom;
      if (!visible) engine.setVisible(false);
      engine.setProgress(pingPongProgress(y));
      if (visible) engine.setVisible(true);
    };
    const ro = new ResizeObserver(() => {
      bottom = section.getBoundingClientRect().bottom + window.scrollY;
      engine.resize(wall.clientWidth, wall.clientHeight, window.devicePixelRatio || 1);
      progress();
    });
    ro.observe(wall);
    ro.observe(section);
    engine.resize(wall.clientWidth, wall.clientHeight, dpr);
    const io = new IntersectionObserver(([e]) => {
      intersecting = e.isIntersecting;
      if (intersecting) window.addEventListener("scroll", progress, { passive: true });
      else window.removeEventListener("scroll", progress);
      bottom = e.boundingClientRect.bottom + window.scrollY;
      progress();
    });
    document.addEventListener("visibilitychange", progress);
    io.observe(section);
    progress();
    lastTurn.current = null; // a new engine (renderer change) takes the current rotation at once
    return () => {
      window.removeEventListener("scroll", progress);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", progress);
      engine.dispose();
      gl?.dispose();
      engineRef.current = null;
    };
  }, [banners, renderer, phone]);

  // First-view readiness for the loader (no-ops when no loader is up): the renderer has painted, and the first hero image is decoded. Failure counts as settled — a missing
  // image shows the existing poster/placeholder and must never keep the loader up. Only then do the remaining frames (non-essential) start loading, in their usual order.
  useEffect(() => {
    if (ready) loaderGate.signal("renderer");
  }, [ready]);
  useEffect(() => {
    let live = true;
    const settle = () => {
      if (!live) return;
      loaderGate.signal("image");
      engineRef.current?.startSequences();
    };
    const im = posterRef.current; // the poster <img> of the server HTML: decoding it costs no second download
    if (!im) {
      settle();
      return () => { live = false; };
    }
    (im.decode ? im.decode() : new Promise<void>((res, rej) => { if (im.complete) res(); else { im.onload = () => res(); im.onerror = rej; } })).then(settle, settle);
    return () => { live = false; };
  }, [banners, renderer, phone]);

  useEffect(() => {
    if (renderer === "2d") {
      const grid = gridRef.current.map((row) => row.slice(0, ribCount));
      engineRef.current?.setCanvases(grid);
    } else engineRef.current?.setRibs(ribCount);
  }, [ribCount, renderer]);
  // While the opening is armed the prism is held one face "before" the first banner (turns − 1): the face in front is left empty (the wall shows only the near-black hero)
  // and the first banner's faces are turned away. The opening's single prism transition (turns − 1 → turns) then turns the UPRIGHT first banner into view: the turning
  // faces ARE the reveal. Text/selectors keep using `face` (the first banner) throughout.
  const shift = phase === "armed" ? -1 : 0;
  const prismFace = (((turns + shift) % FACES) + FACES) % FACES;
  useEffect(() => {
    engineRef.current?.setBlankFace(phase === "armed" || phase === "running" ? 2 : null);
    // A WebGL fallback creates a new engine even when the opening phase hasn't changed.
    engineRef.current?.setActive(prismFace);
  }, [phase, prismFace, renderer, banners]);
  // WebGL renderer: the rib rotation that the 2D renderer gets from CSS transitions (same durations, stagger, delay and easing).
  useEffect(() => {
    const e = engineRef.current;
    if (!e || renderer !== "gl") return;
    const to = turns + shift;
    const instant = reduced || phase === "armed" || lastTurn.current === null;
    if (lastTurn.current && lastTurn.current.to === to && !instant) return; // same target: a running turn is never restarted (as with a CSS transition)
    lastTurn.current = { to, instant };
    const opening = phase === "running";
    e.turnTo(to, { instant, delay: opening ? OPEN_HOLD_MS : 0, duration: opening ? OPEN_ROTATE_MS : ROTATE_MS, stagger: opening ? OPEN_STAGGER : STAGGER });
  }, [turns, shift, phase, reduced, renderer]);

  useEffect(() => {
    if (paused || tabHidden || holding || loaderGate.isHolding() || phase !== "done") return; // the countdown starts once the opening has completed (and the loader cover has left)
    const id = window.setTimeout(() => turn(1, false), AUTO_MS + settle.current);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `turn` only touches refs/setState
  }, [turns, paused, tabHidden, phase, holding]);

  const go = (target: number) => {
    let d = (target - face + FACES) % FACES;
    if (d === 2) d = -1;
    if (d !== 0) turn(d, true);
  };
  // Admin preview only (the page runs inside the dashboard's same-origin frame): the editor tells the frame which banner is open. Show it, and hold auto-change so the banner being edited
  // stays on screen. Nothing happens on the public site (no parent frame, no such messages).
  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });
  useEffect(() => {
    let framed = false;
    try {
      framed = window.parent !== window && window.parent.location.origin === window.location.origin;
    } catch {
      framed = false;
    }
    if (!framed) return;
    const hold = window.setTimeout(() => setUserPaused(true), 0);
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const d = e.data as { type?: string; id?: unknown } | null;
      if (d?.type !== "rmz-open-service" || typeof d.id !== "string") return;
      const i = banners.findIndex((b) => b.id === d.id);
      if (i >= 0) goRef.current(i);
    };
    window.addEventListener("message", onMsg);
    return () => {
      window.clearTimeout(hold);
      window.removeEventListener("message", onMsg);
    };
  }, [banners]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); turn(1, true); }
    if (e.key === "ArrowLeft") { e.preventDefault(); turn(-1, true); }
  };

  const rib = `calc(100cqw / ${ribCount})`;
  const radius = `calc(${rib} * ${RADIUS_PER_RIB})`;
  const current = banners[face];
  // The poster <img> of the server HTML is chosen by CSS media (desktop file, or the mobile poster inside <picture>), never by JS, so a phone never downloads the desktop poster.
  const poster = hero.banners[0].poster;
  const posterMobile = hero.banners[0].mobilePoster ?? null;
  const posterSizes = (hero.banners[0].posterSizes ?? []).filter((v) => !v.from || v.from === poster?.src); // copies of a replaced poster are ignored
  const posterSet = poster && posterSizes.length ? [...posterSizes.map((v) => `${v.src} ${v.width}w`), ...(poster.width ? [`${poster.src} ${poster.width}w`] : [])].join(", ") : undefined;
  // the same request mode everywhere (preload, <img>, renderer): CORS where the host allows it, so the WebGL renderer can use the very same download
  const posterCors = poster && isCorsHost(poster.src) && (!posterMobile || isCorsHost(posterMobile.src)) ? "anonymous" : undefined;
  // The hero's pictures live on the Vercel Blob store: open that connection while the HTML is still arriving (emitted into <head> by React).
  const mediaOrigin = originOf(poster?.src ?? (banners[0].sequence && "frames" in banners[0].sequence ? banners[0].sequence.frames[0] : ""));
  if (mediaOrigin) preconnect(mediaOrigin, { crossOrigin: "anonymous" });
  const phraseOf = (b: HeroContent["banners"][number]) =>
    b.phraseLead && b.phraseEmphasis ? { lead: b.phraseLead, emphasis: b.phraseEmphasis } : (PHRASES[b.id] ?? hero.headline);

  return (
    <section
      ref={sectionRef}
      aria-label="Introduction"
      onKeyDown={onKeyDown}
      data-boot={boot ? "1" : "0"}
      data-open={phase}
      style={pose ? ({ "--fx": `${pose.fx}px`, "--fy": `${pose.fy}px`, "--fs": pose.fs, "--ox": `${pose.ox}px`, "--oy": `${pose.oy}px`, "--gsize": `${pose.gw}px ${pose.gh}px`, "--gx": `${pose.gx}px`, "--gy": `${pose.gy}px`, "--gdrift": `${pose.gd}px`, "--gimg": `url("${pose.gsrc}")` } as React.CSSProperties) : undefined}
      data-intro={intro ? "1" : "0"}
      className="hw-root relative flex h-svh min-h-[560px] flex-col overflow-hidden bg-ink"
    >
      {poster && <link rel="preload" as="image" href={poster.src} imageSrcSet={posterSet} imageSizes={posterSet ? "100vw" : undefined} fetchPriority="high" crossOrigin={posterCors} media={posterMobile ? `(min-width: ${PHONE_MIN_WIDTH}px)` : undefined} />}
      {posterMobile && <link rel="preload" as="image" href={posterMobile.src} fetchPriority="high" crossOrigin={posterCors} media={PHONE_QUERY} />}

      <div ref={wallRef} className="relative min-h-0 flex-1 [container-type:inline-size]">
        {/* the picture (poster + prism): masked only while the opening reveals it; unmasked, untouched otherwise */}
        <div className="hw-image absolute inset-0">
        {/* the poster (frame 1) covers the wait; during the opening the prism itself is the reveal. An <img> with the same srcset as the preload, so exactly one
            file is downloaded for it, and the renderer reuses that file (currentSrc). */}
        {poster ? (
          <picture>
            {posterMobile && <source media={PHONE_QUERY} srcSet={posterMobile.src} />}
          <img
            ref={posterRef}
            aria-hidden="true"
            alt=""
            data-hw-poster=""
            src={poster.src}
            srcSet={posterSet}
            sizes={posterSet ? "100vw" : undefined}
            width={poster.width}
            height={poster.height}
            crossOrigin={posterCors}
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500"
            style={{ opacity: phase === "armed" || phase === "running" ? 0 : ready ? 0 : 1, backgroundColor: "#1a1a18" }}
          />
          </picture>
        ) : (
          <div aria-hidden="true" data-hw-poster="" className="absolute inset-0 transition-opacity duration-500" style={{ opacity: ready ? 0 : 1, backgroundColor: "#1a1a18" }} />
        )}

        <button
          type="button"
          className="absolute inset-0 block cursor-pointer touch-pan-y [perspective:1900px] [perspective-origin:50%_50%]"
          aria-label={`Rib wall, banner ${face + 1} of ${FACES}: ${current.label}. Press to turn to the next banner, or use the left and right arrow keys.`}
          onClick={() => {
            if (swipe.current?.moved) return;
            turn(1, true);
          }}
          onPointerDown={(e) => { swipe.current = { x: e.clientX, moved: false }; }}
          onPointerUp={(e) => {
            const s = swipe.current;
            if (!s) return;
            const dx = e.clientX - s.x;
            if (Math.abs(dx) > 40) {
              s.moved = true;
              turn(dx < 0 ? 1 : -1, true);
            }
          }}
        >
          {renderer === "gl" ? (
            // the whole rib wall: one WebGL canvas (prism-gl.ts) — the rotation is animated there with the same timing the CSS transitions below use
            <canvas ref={glCanvasRef} aria-hidden="true" className="absolute inset-0 block h-full w-full" />
          ) : (
          <div className="absolute inset-0 [transform-style:preserve-3d]" style={{ transform: `translateZ(calc(${radius} * -1))` }}>
            {Array.from({ length: ribCount }, (_, i) => (
              <div
                key={i}
                className="absolute top-0 h-full [transform-style:preserve-3d]"
                style={{
                  left: `calc(${rib} * ${i})`,
                  width: rib,
                  transform: `rotateY(${-120 * (turns + shift)}deg)`,
                  transition: reduced || phase === "armed"
                    ? "none"
                    : phase === "running"
                      ? `transform ${OPEN_ROTATE_MS}ms cubic-bezier(.65,0,.35,1) ${OPEN_HOLD_MS + Math.round((i / (ribCount - 1)) * OPEN_STAGGER * OPEN_ROTATE_MS)}ms`
                      : `transform ${ROTATE_MS}ms cubic-bezier(.65,0,.35,1) ${Math.round((i / (ribCount - 1)) * STAGGER * ROTATE_MS)}ms`,
                }}
              >
                {banners.map((b, bi) => (
                  <canvas
                    key={b.id}
                    aria-hidden="true"
                    ref={(el) => {
                      if (!el) return;
                      (gridRef.current[bi] ??= [])[i] = el;
                    }}
                    className="absolute left-0 top-0 h-full w-full [backface-visibility:hidden]"
                    style={{ transform: `rotateY(${120 * bi}deg) translateZ(${radius})` }}
                  />
                ))}
              </div>
            ))}
          </div>
          )}
        </button>
        </div>

        {/* restrained local contrast (copy side + bottom controls only) */}
        <div aria-hidden="true" className="hw-shade pointer-events-none absolute inset-0" />
        <div aria-hidden="true" className="hw-shade-b pointer-events-none absolute inset-x-0 bottom-0 h-40" />

        {/* ── Copy: inside the picture ─────────────────────────────── */}
        <div className="pointer-events-none absolute inset-x-(--gutter) bottom-[148px] md:bottom-auto md:top-1/2 md:-translate-y-[46%]">
          <div className="max-w-[min(92vw,640px)]">
            <div className="relative">
            {/* copy-attached scrim: lives in the text layout (not in the prism/image layer), centred behind the red word, fades to nothing */}
            <div aria-hidden="true" className="hw-scrim pointer-events-none absolute" />
            <h1 className="hw-phrases relative">
              {banners.map((b, i) => {
                const p = phraseOf(b);
                const state = i === face ? "active" : leaving.includes(i) ? "out" : "idle";
                return (
                  <span
                    key={b.id}
                    className="hw-phrase"
                    data-state={state}
                    aria-hidden={i === face ? undefined : true}
                    onAnimationEnd={(e) => {
                      if (state === "out" && e.animationName === "hw-out") setLeaving((l) => (l.includes(i) ? l.filter((x) => x !== i) : l));
                    }}
                  >
                    <span className="hw-line t-display text-[clamp(38px,11.4vw,50px)] text-cream md:text-[clamp(46px,5.3vw,84px)] md:max-lg:text-[clamp(58px,8.2vw,76px)]" style={{ ["--l" as string]: 0 }}>
                      <span>{p.lead}</span>
                    </span>
                    <span className="hw-line t-italic mt-1.5 text-[clamp(46px,13.6vw,60px)] text-red md:mt-2 md:text-[clamp(58px,6.7vw,104px)] md:max-lg:text-[clamp(74px,10.4vw,96px)]" style={{ ["--l" as string]: 1 }}>
                      <span>{p.emphasis}</span>
                      <span className="hw-ghost" aria-hidden="true">{p.emphasis}</span>
                    </span>
                  </span>
                );
              })}
            </h1>
            </div>
            <p style={{ ["--rd" as string]: 0 }} className="t-body hw-rise mt-5 max-w-[420px] text-[15px] text-cream md:mt-7 md:text-[18px] md:max-lg:max-w-[520px] md:max-lg:text-[21px]">{hero.tagline || DESCRIPTION}</p>
            <a
              href={hero.ctaHref || CTA_HREF}
              style={{ ["--rd" as string]: 1 }}
              className="hw-link hw-rise pointer-events-auto t-meta mt-4 inline-flex min-h-11 items-center gap-1.5 text-[11px] text-cream md:mt-5 md:min-h-8 md:text-[12px]"
            >
              <span className="hw-link-t">{hero.ctaLabel || CTA_LABEL} <span aria-hidden="true">↗</span></span>
            </a>
          </div>
        </div>

        {/* ── Selectors bottom-left; pause + counter bottom-right ───── */}
        <div style={{ ["--rd" as string]: 2 }} className="hw-rise absolute inset-x-(--gutter) bottom-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-1 md:bottom-7">
          <div className="flex flex-wrap gap-x-5 gap-y-0 md:gap-x-8" role="group" aria-label="Banners">
            {banners.map((b, i) => (
              <button
                key={b.id}
                type="button"
                aria-pressed={i === face}
                onClick={() => go(i)}
                className={`t-meta relative flex min-h-11 items-center whitespace-nowrap text-[11px] transition-opacity md:min-h-9 ${i === face ? "text-cream opacity-100" : "text-cream opacity-55 hover:opacity-100"}`}
              >
                <span aria-hidden="true" className={`absolute inset-x-0 top-1.5 h-[2px] origin-left transition-transform duration-500 md:top-1 ${i === face ? "scale-x-100" : "scale-x-0"}`} style={{ background: b.accent }} />
                {b.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-5 md:gap-7">
            <button
              type="button"
              onClick={() => setUserPaused(!paused)}
              aria-label={paused ? "Resume automatic banner changes" : "Pause automatic banner changes"}
              className="t-meta flex min-h-11 items-center gap-2 text-[11px] text-cream/80 transition-colors hover:text-yellow md:min-h-9"
            >
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" fill="currentColor">
                {paused ? <path d="M1 0 L10 5 L1 10 Z" /> : <><rect x="0.5" y="0" width="3" height="10" /><rect x="6.5" y="0" width="3" height="10" /></>}
              </svg>
              <span className="hidden sm:inline">{paused ? "Resume" : "Pause"} auto-change</span>
            </button>
            <div className="t-meta pointer-events-none flex items-center gap-3 text-[11px]" aria-hidden="true">
              <span className="block h-px w-7 bg-yellow" />
              <span>0{face + 1} / 0{FACES}</span>
            </div>
          </div>
        </div>
      </div>

      {/* lab-only review controls (never rendered on the homepage) */}
      {preview && (
      <div data-hw-preview="" className="t-meta absolute right-(--gutter) top-[84px] z-10 flex items-center gap-px text-[10px] md:top-[116px]" role="group" aria-label="Opening stages 01–06 (preview only)">
        {STAGES.map((st) => (
          <button key={st.id} type="button" aria-pressed={view === st.id} title={st.label} onClick={() => review(st.id)} className={`min-h-9 border border-cream/25 bg-ink/50 px-2 backdrop-blur-sm transition-colors md:px-2.5 ${view === st.id ? "text-cream" : "text-cream/60 hover:text-cream"}`}>
            0{st.id}<span className="hidden lg:inline"> {st.label}</span>
          </button>
        ))}
        <button type="button" onClick={replay} className="min-h-9 border border-cream/25 bg-ink/50 px-2.5 text-cream/70 backdrop-blur-sm transition-colors hover:text-cream md:px-3">
          ↻ Replay<span className="hidden opacity-60 md:inline"> · preview only</span>
        </button>
      </div>
      )}
      <noscript>
        <style>{`.hw-root [data-hw-poster]{opacity:1!important}.hw-root .hw-image{opacity:1!important}.hw-root .hw-rise{animation:none!important;opacity:1!important}.hw-root .hw-line.t-italic{visibility:visible!important}.hw-root .hw-phrase[data-state="active"] .hw-line>span{animation:none!important;transform:none!important}`}</style>
      </noscript>

      <p className="sr-only" aria-live="polite">{announce}</p>
      <p className="sr-only">{current.description}</p>
    </section>
  );
}
