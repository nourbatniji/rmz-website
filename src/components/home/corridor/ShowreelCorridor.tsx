"use client";

import { moveLayer } from "@/lib/motion-hint";

// styles: home-sections.css (bundled for the homepage; see that file)
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { loaderGate } from "@/components/brand/page-loader/loader-gate";
import type { CorridorContent } from "@/content/types";
import { versionedMedia } from "@/lib/media/versioned";
import { useMedia, useTabHidden } from "@/lib/use-media";
import { frameScrollY } from "@/lib/scroll-y";

/**
 * ShowreelCorridor — a three-wall video corridor. The SAME video is the surface of the front wall and of both side walls.
 *
 *  • Geometry: three 2.4 : 1 planes (1680 × 700 scene units) in real CSS 3D — see corridor.css. A 2.4 : 1 master fills every
 *    wall exactly; any other ratio is centre-cropped (never stretched, never letterboxed).
 *  • One hidden <video> is the single playback source; every wall's <canvas> is painted from it in the same animation frame,
 *    so all three always show the same frame (play / pause / buffering / loop / tab visibility act on that one element).
 *    Muted → no audio source and no sound control. Playback is independent of scroll and never rewinds with it.
 *  • Timeline (NATIVE scroll — tall track + sticky pin, no wheel/touch listeners, no scroll lock):
 *      approach → stationary scroll-linked text reveal → readable hold → release. Fully reversible.
 *  • The final arrival composition (headline above, borderless front video, paragraph below) is solved in layout FIRST; the
 *    camera's end translation is derived from it, so the front video grows smoothly and is never resized to make room.
 *  • Reduced motion: no pin, no camera movement, no autoplay — the completed composition is shown directly.
 *  • No video: poster (or a labelled placeholder) on all three walls, no controls, no duration.
 * Work only happens while it is needed: the video element is created when the section is half a screen away (metadata only), it buffers and plays only
 * while the section is actually on screen, and the frame loop runs only while the camera is moving or a new video frame has arrived (requestVideoFrameCallback);
 * an idle corridor costs nothing. The canvases are sized to what they show (≤ 1440 × 600), and nothing in the loop reads layout.
 */

const WALL_W = 1680; // front/side wall width in scene units (2.4 : 1 with WALL_H)
const WALL_H = 700;
const WALL_RATIO = WALL_W / WALL_H; // 2.4
const WALL_Z = -1500; // front wall depth
const WALL_YC = 110 + WALL_H / 2; // front wall centre (scene y)
const ORIGIN_Y = 480; // perspective origin (48 % of the 1000-high stage)
const PERSPECTIVE = 1000;
const MOBILE_QUERY = "(max-width: 1023px)"; // phones and tablets use the stacked arrival layout
// Scroll timeline in px: approach, then the stationary text reveal, then a readable hold (then release).
const DESKTOP = { approach: 1600, reveal: 450 };
const MOBILE = { approach: 2500, reveal: 400 };
// Canvas backing stores: the front wall is never shown larger than ~1440 × 600 CSS px; the side walls are seen edge-on.
const FRONT_PX = { w: 1440, h: 600 };
const SIDE_PX = { w: 720, h: 300 };

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (x: number) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};

export function ShowreelCorridor({ content }: { content: CorridorContent }) {
  const reduced = useMedia("(prefers-reduced-motion: reduce)", false);
  const tabHidden = useTabHidden();
  const rootRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [nearSeen, setNear] = useState(false); // load the video only once the section is close…
  const holding = useSyncExternalStore(loaderGate.subscribe, loaderGate.isHolding, () => false);
  const near = nearSeen && !holding; // …and never while the loader is up: the first view has the connection to itself (scroll is locked under the cover anyway)
  const [inView, setInView] = useState(false);
  const [videoOk, setVideoOk] = useState(false); // true once the configured video has real frames
  const [playing, setPlaying] = useState(false);
  const [userPaused, setUserPaused] = useState<boolean | null>(null);
  const paused = userPaused ?? reduced;
  const hasVideo = !!content.video && videoOk;
  const dirty = useRef(true);
  const hasVideoRef = useRef(false);
  const cpRef = useRef(reduced ? 1 : 0); // camera progress persists if the engine restarts
  const rrRef = useRef(reduced ? 1 : 0);
  const onResizeRef = useRef<(() => void) | null>(null);

  // Visibility: near (start loading) and in view (run the frame loop and playback).
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    // near: half a screen away → create the video element (metadata only); in view: actually on screen → buffer, play and run the frame loop
    const far = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "50% 0px" });
    // (a box that only touches the viewport's edge counts as intersecting: the section starts exactly at the fold, so require 2 px of it on screen)
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: "-2px 0px" });
    far.observe(el);
    io.observe(el);
    return () => {
      far.disconnect();
      io.disconnect();
    };
  }, []);

  // The single video element → state. Buffering/seeking just leave the last frame on every wall until the next frame.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onReady = () => {
      if (v.videoWidth > 0) setVideoOk(true);
      dirty.current = true;
    };
    const onPlay = () => setPlaying(!v.paused);
    const onErr = () => {
      setVideoOk(false);
      setPlaying(false);
      dirty.current = true;
    };
    v.addEventListener("loadeddata", onReady);
    v.addEventListener("seeked", onReady);
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPlay);
    v.addEventListener("error", onErr);
    onReady();
    return () => {
      v.removeEventListener("loadeddata", onReady);
      v.removeEventListener("seeked", onReady);
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPlay);
      v.removeEventListener("error", onErr);
    };
  }, [near, content.video]);

  // Playback policy: plays only while in view, not user-paused, tab visible; reduced-motion visitors start paused.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !content.video) return;
    if (inView && !paused && !tabHidden) v.play().catch(() => {});
    else v.pause();
  }, [inView, paused, tabHidden, near, content.video]);

  useEffect(() => {
    hasVideoRef.current = hasVideo;
    dirty.current = true;
  }, [hasVideo]);

  // Engine: scroll-linked camera + one painting pass for all walls. Runs only while the section is in view, and only does work when something changed.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !inView) return;
    const q = (s: string) => root.querySelector<HTMLElement>(s);
    const mq = window.matchMedia(MOBILE_QUERY);
    let raf = 0;
    let vfc = 0;
    let cp = reduced ? 1 : cpRef.current;
    let hh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 92;

    // ── painting: one source, every wall, same tick. Canvases and their contexts are looked up once. ──
    const front = root.querySelector<HTMLCanvasElement>("canvas[data-vs='front']");
    const sides = [...root.querySelectorAll<HTMLCanvasElement>("canvas[data-vs='left'], canvas[data-vs='right']")];
    const fctx = front?.getContext("2d") ?? null;
    const sctx = sides.map((c) => c.getContext("2d"));
    let poster: HTMLImageElement | null = null;
    if (content.poster) {
      poster = new Image();
      poster.decoding = "async";
      poster.onload = () => {
        const done = () => { dirty.current = true; wake(); };
        poster!.decode().then(done, done);
      };
      poster.src = versionedMedia(content.poster.src);
    }
    document.fonts?.ready.then(() => {
      dirty.current = true;
      onResizeRef.current?.();
    });
    const family = getComputedStyle(root).fontFamily;
    const drawPlaceholder = (g: CanvasRenderingContext2D, W: number, H: number) => {
      const gr = g.createLinearGradient(0, 0, W, H);
      gr.addColorStop(0, "#1d1b18");
      gr.addColorStop(1, "#0F0F0E");
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      g.strokeStyle = "rgba(243,232,204,.2)";
      g.lineWidth = Math.max(2, H * 0.004);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(W, H);
      g.moveTo(W, 0);
      g.lineTo(0, H);
      g.stroke();
      g.strokeStyle = "rgba(243,232,204,.34)"; // placeholder only: makes the wall edges and junctions readable
      g.lineWidth = Math.max(3, H * 0.008);
      g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, W - g.lineWidth, H - g.lineWidth);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#0F0F0E";
      g.fillRect(W / 2 - H * 0.62, H / 2 - H * 0.2, H * 1.24, H * 0.4);
      g.fillStyle = "#F3E8CC";
      g.font = `900 ${H * 0.17}px ${family}`;
      g.fillText("SHOWREEL", W / 2, H / 2 - H * 0.045);
      g.fillStyle = "#FFCA26";
      g.font = `600 ${H * 0.055}px ${family}`;
      g.fillText("2.4:1 VIDEO PLACEHOLDER", W / 2, H / 2 + H * 0.09);
    };
    const paint = () => {
      // Read the video ONCE per tick (front wall); the side walls copy that exact bitmap. drawImage(video) can pick up a newer
      // decoded frame between calls, so painting each wall from the video separately could leave one wall a frame ahead.
      if (!front || !fctx) return;
      const v = videoRef.current;
      const W = front.width;
      const H = front.height;
      const vr = !!v && v.readyState >= 2 && v.videoWidth > 0;
      const pr = !!poster && poster.complete && poster.naturalWidth > 0;
      if (vr || pr) {
        const src = (vr ? v : poster) as CanvasImageSource;
        const sw = vr ? v!.videoWidth : poster!.naturalWidth;
        const sh = vr ? v!.videoHeight : poster!.naturalHeight;
        const k = Math.max(W / sw, H / sh); // cover: fills the wall exactly at 2.4 : 1, never stretches, never letterboxes
        fctx.drawImage(src, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k);
      } else drawPlaceholder(fctx, W, H);
      sides.forEach((c, i) => sctx[i]?.drawImage(front, 0, 0, c.width, c.height));
    };

    // ── final composition, solved in layout BEFORE any approach ──
    const pinEl = q("[data-pin]");
    const trackEl = q("[data-track]");
    const fitEl = q("[data-fit]");
    const sceneEl = q("[data-scene]");
    const leadEl = q("[data-lead]");
    const kickEl = q("[data-kicker]");
    const fadeEl = q("[data-fade]");
    const ahEl = q("[data-ah]");
    const apEl = q("[data-ap]");
    let endT = 1250;
    let endDy = 0;
    let trackTop = 0; // the track's top in page coordinates (measured on layout, so the loop never has to read layout)
    const layout = () => {
      if (!pinEl || !fitEl || !ahEl || !apEl || !pinEl.clientWidth) return;
      // reads first …
      const w = pinEl.clientWidth;
      const h = pinEl.clientHeight;
      if (trackEl) trackTop = trackEl.getBoundingClientRect().top + window.scrollY;
      const mobile = mq.matches;
      // Stage scale: desktop fits the 1440 × 1000 stage; mobile starts with the far wall ≈ 62 % of the screen width.
      const s = mobile ? Math.min(1, h / 1000, (0.62 * w) / (WALL_W * 0.4)) : Math.min(1, w / 1440, h / 1000);
      const top = Math.max(0, (h - 1000 * s) / 2);
      // Arrival stack: headline · front video (2.4 : 1, borderless, as wide as fits) · paragraph.
      const pad = clamp(w * 0.05, 16, 64);
      const padT = Math.round(clamp(h * 0.03, 12, 28));
      const padB = Math.round(clamp(h * 0.07, 56, 76)); // clear of the controls row
      const gap = Math.round(clamp(h * 0.03, 12, 30));
      // Text sizes depend on the pin. ResizeObserver measures their final wrapping in a separate pass.
      const hH = ahEl.offsetHeight;
      const hP = apEl.offsetHeight;
      fitEl.style.transform = `scale(${s})`;
      fitEl.style.top = `${top}px`;
      ahEl.style.fontSize = `${Math.round(Math.min(clamp(h * 0.085, 28, 76), w * 0.1))}px`;
      ahEl.style.width = `${Math.min(1100, w - 2 * pad)}px`;
      apEl.style.fontSize = `${Math.round(clamp(h * 0.02, 14, 18))}px`;
      apEl.style.width = `${Math.min(640, w - 2 * pad)}px`;
      const availH = h - padT - padB - hH - hP - 2 * gap;
      const Wt = Math.max(240, Math.min(w, availH * WALL_RATIO));
      const Ht = Wt / WALL_RATIO;
      const top0 = padT + Math.max(0, (h - padT - padB - (hH + gap + Ht + gap + hP)) / 2);
      const yt = top0 + hH + gap + Ht / 2; // where the front wall's centre must end up
      ahEl.style.top = `${top0}px`;
      apEl.style.top = `${yt + Ht / 2 + gap}px`;
      // Camera end state: perspective scale of the front wall = PERSPECTIVE / (PERSPECTIVE − WALL_Z − … T)
      const sc = Wt / (WALL_W * s);
      endT = PERSPECTIVE - WALL_Z - PERSPECTIVE / sc;
      endDy = ((yt - top) / s - ORIGIN_Y) / sc + ORIGIN_Y - WALL_YC;
    };
    const reveal = (el: HTMLElement | null, u: number, dist: number) => {
      if (!el) return;
      const e = 1 - Math.pow(1 - clamp(u), 3);
      el.style.opacity = String(e);
      el.style.transform = `translateY(${((1 - e) * dist).toFixed(1)}px)`;
    };
    const apply = (p: number, r: number) => {
      if (sceneEl) moveLayer(sceneEl, `translate3d(0,${(endDy * p).toFixed(2)}px,${(endT * p).toFixed(1)}px)`);
      const out = 1 - smooth((p - 0.55) / 0.3); // approach copy leaves before arrival → never two headlines
      if (leadEl) leadEl.style.opacity = String(out);
      if (kickEl) kickEl.style.opacity = String(out);
      if (fadeEl) fadeEl.style.opacity = String(1 - smooth((p - 0.15) / 0.35));
      const dist = mq.matches ? 30 : 34;
      reveal(ahEl, r / 0.6, dist);
      reveal(apEl, (r - 0.25) / 0.6, dist * 0.65);
    };

    // Timeline (native scroll): approach → stationary reveal → hold → release. Video playback is independent of it.
    let lastP = -1;
    let lastR = -1;
    let rr = reduced ? 1 : rrRef.current;
    const targets = () => {
      const T = mq.matches ? MOBILE : DESKTOP;
      if (reduced || !trackEl) return { tp: 1, tr: 1 };
      const off = Math.max(0, hh - (trackTop - frameScrollY())); // shared per-frame read (lib/scroll-y): no second layout after other effects wrote
      return { tp: clamp(off / T.approach), tr: clamp((off - T.approach) / T.reveal) };
    };
    const tick = () => {
      raf = 0;
      const { tp, tr } = targets();
      if (reduced) {
        cp = tp;
        rr = tr;
      } else {
        cp += (tp - cp) * (mq.matches ? 0.2 : 0.1);
        if (Math.abs(tp - cp) < 0.0004) cp = tp;
        rr += (tr - rr) * 0.12;
        if (Math.abs(tr - rr) < 0.0004) rr = tr;
      }
      if (cp !== lastP || rr !== lastR || dirty.current) {
        apply(cp, rr * smooth((cp - 0.96) / 0.04)); // text never starts before the camera has arrived
        lastP = cp;
        lastR = rr;
      }
      if (dirty.current) {
        paint();
        dirty.current = false;
      }
      // keep ticking only while the camera is still easing towards the scroll position (or a video without frame callbacks is playing)
      const v = videoRef.current;
      const polling = !!v && !v.paused && !("requestVideoFrameCallback" in v);
      if (cp !== tp || rr !== tr || polling) {
        if (polling) dirty.current = true;
        raf = requestAnimationFrame(tick);
      }
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    // New video frames: painted exactly when the decoder has one (no repaint of an unchanged frame, no frame skipped).
    const v = videoRef.current;
    const onFrame = () => {
      dirty.current = true;
      wake();
      if (v) vfc = (v as HTMLVideoElement & { requestVideoFrameCallback: (cb: () => void) => number }).requestVideoFrameCallback(onFrame);
    };
    if (v && "requestVideoFrameCallback" in v) onFrame();
    const onVideo = () => { dirty.current = true; wake(); };
    v?.addEventListener("play", onVideo);
    v?.addEventListener("seeked", onVideo);
    v?.addEventListener("loadeddata", onVideo);

    const onResize = () => {
      hh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 92;
      layout();
      lastP = -1;
      dirty.current = true;
      wake();
    };
    onResizeRef.current = onResize;
    const ro = new ResizeObserver(onResize);
    if (pinEl) ro.observe(pinEl);
    // The composition depends on the arrival text's measured height: re-solve when fonts/wrapping change it.
    for (const el of [ahEl, apEl]) if (el) ro.observe(el);
    mq.addEventListener("change", onResize);
    window.addEventListener("scroll", wake, { passive: true });
    onResize();
    return () => {
      cpRef.current = cp;
      rrRef.current = rr;
      onResizeRef.current = null;
      cancelAnimationFrame(raf);
      if (v && vfc && "cancelVideoFrameCallback" in v) (v as HTMLVideoElement & { cancelVideoFrameCallback: (id: number) => void }).cancelVideoFrameCallback(vfc);
      v?.removeEventListener("play", onVideo);
      v?.removeEventListener("seeked", onVideo);
      v?.removeEventListener("loadeddata", onVideo);
      window.removeEventListener("scroll", wake);
      ro.disconnect();
      mq.removeEventListener("change", onResize);
    };
  }, [inView, reduced, content, near]);

  const togglePlay = () => setUserPaused(!paused);
  const isPlaying = playing && !paused;

  return (
    <section ref={rootRef} id="showreel" aria-label={`${content.headline.lead} ${content.headline.emphasis}`} className={`cor-root ${reduced ? "cor-static" : ""}`}>
      {near && content.video && (
        // metadata only until the section is on screen; then it buffers and plays
        <video ref={videoRef} className="cor-vid" src={versionedMedia(content.video.src)} muted loop playsInline preload={inView ? "auto" : "metadata"} aria-hidden="true" tabIndex={-1} />
      )}
      <div data-track="" className="cor-track">
        <div data-pin="" className="cor-pin">
          <div data-fit="" className="cor-fit" aria-hidden="true">
            <div className="cor-world">
              <div data-scene="" className="cor-scene">
                {/* Front wall, left wall, right wall: the SAME video on each, un-mirrored. */}
                <div className="cor-wall cor-front">
                  <canvas data-vs="front" width={FRONT_PX.w} height={FRONT_PX.h} />
                </div>
                <div className="cor-wall cor-wl">
                  <canvas data-vs="left" width={SIDE_PX.w} height={SIDE_PX.h} />
                  <div className="cor-shade" />
                </div>
                <div className="cor-wall cor-wr">
                  <canvas data-vs="right" width={SIDE_PX.w} height={SIDE_PX.h} />
                  <div className="cor-shade" />
                </div>
              </div>
            </div>
          </div>
          <div data-fade="" className="cor-fade" aria-hidden="true" />
          <div className="cor-ui">
            <p data-kicker="" className="cor-nm cor-kicker">
              {content.kicker}
            </p>
            <div data-lead="" className="cor-lead">
              <h2 className="cor-nk">
                {content.headline.lead}
                <span className="cor-iv">{content.headline.emphasis}</span>
              </h2>
              <p className="cor-nl">{content.intro}</p>
            </div>
            <h3 data-ah="" className="cor-nk cor-ah">
              {content.arrivalHeadline}
            </h3>
            <p data-ap="" className="cor-nl cor-ap">
              {content.arrivalDescription}
            </p>
            <div className="cor-ctl">
              {hasVideo && (
                <button type="button" className="cor-btn" onClick={togglePlay} aria-pressed={isPlaying} aria-label={isPlaying ? "Pause showreel video" : "Play showreel video"}>
                  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                    {isPlaying ? (
                      <>
                        <rect x="1" y="1" width="4" height="12" fill="currentColor" />
                        <rect x="9" y="1" width="4" height="12" fill="currentColor" />
                      </>
                    ) : (
                      <path d="M2 1 L13 7 L2 13 Z" fill="currentColor" />
                    )}
                  </svg>
                  <span>{isPlaying ? "Pause" : "Play"}</span>
                </button>
              )}
              <div className="cor-sq" aria-hidden="true">
                <span style={{ background: "#FFCA26" }} />
                <span style={{ background: "#F86015" }} />
                <span style={{ background: "#9ACC42" }} />
              </div>
            </div>
          </div>
          <p className="sr-only">{content.accessibleDescription}</p>
        </div>
      </div>
    </section>
  );
}
