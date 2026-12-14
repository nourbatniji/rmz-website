"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PROJECT, SECTIONS, TOUR, pad2, sectionName } from "./project";
import { COMMON_GAPS, LabNotes, Visit, useNarrow, useReducedMotion } from "./primitives";

/**
 * C — THE LIVE EXHIBIT (lab only).
 * One bold exhibit with two ways in.
 *   Watch:   the real screen recording of the site, cut into chapters (one per homepage section). It loads only when
 *            the exhibit is on screen, plays muted, and never autoplays with reduced motion.
 *   Explore: the real site in ONE iframe, mounted only while Explore is chosen and removed again on Watch. Desktop
 *            shows it at a true 1440 × 900 viewport scaled to fit; phones get the site's own mobile layout.
 * Signature: switching to Explore opens a red iris from the toggle itself. The red holds as a "going live" card
 * for as long as the real site takes to load (honest waiting, nothing simulated), then a second iris opens the
 * live site from the same point. Back to Watch closes both irises into the toggle and the tour resumes.
 * If the site cannot be embedded (PROJECT.embeddable false, or it fails to load) Explore becomes a clear visit action.
 */

type Mode = "watch" | "covering" | "explore" | "closing" | "failed";
const COVER_MS = 520;
const OPEN_MS = 720;
const LOAD_TIMEOUT_MS = 12000;
const useIso = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function LiveExhibit() {
  const reduced = useReducedMotion();
  const narrow = useNarrow();
  const [mode, setMode] = useState<Mode>("watch");
  const [live, setLive] = useState(false); // iframe mounted
  const [loaded, setLoaded] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const shown = useRef(false);
  const loadedRef = useRef(false);
  const coveredRef = useRef(false);
  // The live iris opens only when BOTH the red cover has finished and the real site has loaded.
  const tryOpen = () => {
    if (coveredRef.current && loadedRef.current) setMode((m) => (m === "covering" ? "explore" : m));
  };
  const [scale, setScale] = useState(1);

  // Iris origin: the centre of the Explore toggle, in the frame's own coordinates (may lie outside the frame).
  const setOrigin = () => {
    const f = frame.current;
    const b = toggle.current;
    if (!f || !b) return;
    const fr = f.getBoundingClientRect();
    const br = b.getBoundingClientRect();
    const ox = br.left + br.width / 2 - fr.left;
    const oy = br.top + br.height / 2 - fr.top;
    const h = Math.max(fr.height, window.innerHeight * 0.72); // phones: the frame grows to 72svh for Explore
    const r = Math.max(...[[0, 0], [fr.width, 0], [0, h], [fr.width, h]].map(([x, y]) => Math.hypot(x - ox, y - oy)));
    f.style.setProperty("--ox", `${ox}px`);
    f.style.setProperty("--oy", `${oy}px`);
    f.style.setProperty("--R", `${Math.ceil(r + 2)}px`);
  };

  // Desktop Explore: the site sees a true 1440-wide viewport, scaled to the frame.
  useIso(() => {
    const f = frame.current;
    if (!f) return;
    const ro = new ResizeObserver(() => setScale(narrow ? 1 : f.clientWidth / 1440));
    ro.observe(f);
    return () => ro.disconnect();
  }, [narrow]);

  // Watch: start the tour only once the exhibit is on screen (no preloading of the video), muted.
  useEffect(() => {
    const f = frame.current;
    const v = video.current;
    if (!f || !v) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && mode === "watch" && !reduced && !shown.current) {
          shown.current = true;
          v.play().catch(() => {});
        }
        if (!e.isIntersecting && !v.paused) v.pause();
      },
      { threshold: 0.4 },
    );
    io.observe(f);
    return () => io.disconnect();
  }, [mode, reduced]);

  // Explore flow.
  useEffect(() => {
    if (mode !== "covering") return;
    const t = window.setTimeout(() => {
      coveredRef.current = true;
      tryOpen();
    }, reduced ? 0 : COVER_MS);
    const fail = window.setTimeout(() => setMode((m) => (m === "covering" ? "failed" : m)), LOAD_TIMEOUT_MS);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(fail);
    };
  }, [mode, reduced]);
  useEffect(() => {
    if (mode !== "closing") return;
    const t = window.setTimeout(() => {
      setLive(false);
      setLoaded(false);
      loadedRef.current = false;
      coveredRef.current = false;
      setMode("watch");
      if (!reduced) video.current?.play().catch(() => {});
    }, reduced ? 0 : OPEN_MS + COVER_MS);
    return () => window.clearTimeout(t);
  }, [mode, reduced]);

  const explore = () => {
    if (mode !== "watch") return;
    video.current?.pause();
    if (!PROJECT.embeddable) {
      setMode("failed");
      return;
    }
    setOrigin();
    loadedRef.current = false;
    coveredRef.current = false;
    setLoaded(false);
    setLive(true);
    setMode("covering");
  };
  const watch = () => {
    if (mode === "watch" || mode === "closing") return;
    setOrigin();
    setMode("closing");
  };

  const onTime = () => {
    const v = video.current;
    if (!v) return;
    setTime(v.currentTime);
    let c = 0;
    TOUR.chapters.forEach((ch, i) => {
      if (v.currentTime >= ch.t - 0.05) c = i;
    });
    setChapter(c);
  };
  const seek = (i: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = TOUR.chapters[i].t + 0.01;
    setChapter(i);
    v.play().catch(() => {});
  };
  const playPause = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  const isWatch = mode === "watch";
  const ch = TOUR.chapters[chapter];
  const note = SECTIONS.find((s) => s.id === ch.id)?.note ?? "";
  const redOn = mode === "covering" || mode === "explore" || mode === "failed";
  const liveOn = mode === "explore";

  return (
    <main className="wsc" data-dir="c" data-mode={mode}>
      <div className="wsc-wall">
        <header className="wsc-side">
          <p className="t-meta ws-red">{PROJECT.discipline} · {PROJECT.year}</p>
          <h1 className="t-display wsc-h1">
            Rebel
            <br />
            Mind <span className="t-italic ws-red">Zone</span>
          </h1>
          <p className="t-body wsc-intro">{PROJECT.intro}</p>
          <Visit />
          <p className="t-meta ws-standin">{PROJECT.standIn}</p>

          <div className="wsc-toggle" role="group" aria-label="How to see the website">
            <button type="button" aria-pressed={isWatch} onClick={watch}>
              Watch
            </button>
            <button ref={toggle} type="button" aria-pressed={!isWatch && mode !== "closing"} onClick={explore}>
              Explore
            </button>
          </div>

          <div className="wsc-now" aria-live="polite">
            {mode === "watch" || mode === "closing" ? (
              <>
                <p className="t-meta">
                  <span className="ws-red">{pad2(chapter + 1)}</span> / {pad2(TOUR.chapters.length)} · Now showing
                </p>
                <p className="wsc-now-t">{sectionName(ch.id)}</p>
                <p className="wsc-now-n">{note}</p>
              </>
            ) : mode === "failed" ? (
              <>
                <p className="t-meta ws-red">Not embeddable here</p>
                <p className="wsc-now-n">The live site did not load inside this page. Open it in its own tab instead.</p>
              </>
            ) : (
              <>
                <p className="t-meta">
                  <span className="ws-red">Live</span> · {PROJECT.host}
                </p>
                <p className="wsc-now-t">The real site, running.</p>
                <p className="wsc-now-n">{narrow ? "Scroll and tap inside the frame." : "Scroll, hover and click inside the frame. It is the live site at a 1440 × 900 viewport."}</p>
              </>
            )}
          </div>
        </header>

        <div className="wsc-stagecol">
          <div ref={frame} className="wsc-frame">
            <video
              ref={video}
              className="wsc-video"
              src={TOUR.src}
              poster={TOUR.poster}
              width={TOUR.w}
              height={TOUR.h}
              muted
              playsInline
              preload="none"
              onTimeUpdate={onTime}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
              aria-label={`Screen recording: a scroll through the ${PROJECT.name} homepage`}
            />
            {!playing && isWatch && (
              <button type="button" className="wsc-play" onClick={playPause} aria-label={time > 0 ? "Resume the tour" : "Play the tour"}>
                <svg width="22" height="22" viewBox="0 0 14 14" aria-hidden="true">
                  <path d="M2 1 L13 7 L2 13 Z" fill="currentColor" />
                </svg>
              </button>
            )}

            <div className={`wsc-red ${redOn ? "on" : ""}`} aria-hidden={!redOn}>
              {mode === "failed" ? (
                <div className="wsc-redcard">
                  <p className="t-meta">Explore unavailable</p>
                  <p className="wsc-redbig">
                    Visit it <span className="t-italic">live.</span>
                  </p>
                  <Visit className="wsc-redvisit" />
                </div>
              ) : (
                <div className="wsc-redcard">
                  <p className="t-meta">Going live</p>
                  <p className="wsc-redbig">
                    <span className="t-italic">{PROJECT.host}</span>
                  </p>
                  <p className="t-meta wsc-redsmall">{loaded ? "Connected" : "Loading the real website…"}</p>
                </div>
              )}
            </div>

            <div className={`wsc-live ${liveOn ? "on" : ""}`}>
              {live && (
                <div className="wsc-iframebox" style={narrow ? undefined : { width: 1440, height: 900, transform: `scale(${scale})` }}>
                  <iframe
                    src={PROJECT.url}
                    title={`${PROJECT.name} — live website`}
                    onLoad={() => {
                      loadedRef.current = true;
                      setLoaded(true);
                      tryOpen();
                    }}
                    referrerPolicy="strict-origin-when-cross-origin"
                    sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
                  />
                </div>
              )}
            </div>
            <p className="wsc-tag t-meta" aria-hidden="true">
              {liveOn ? `● Live · ${PROJECT.host}` : mode === "watch" ? "Recording · 1440 × 900" : ""}
            </p>
          </div>

          <div className={`wsc-rail ${isWatch ? "" : "off"}`}>
            <div className="wsc-prog" aria-hidden="true">
              <i style={{ width: `${Math.min(100, (time / TOUR.duration) * 100)}%` }} />
              {TOUR.chapters.map((c) => (
                <b key={c.id} style={{ left: `${(c.t / TOUR.duration) * 100}%` }} />
              ))}
            </div>
            <ol className="wsc-chapters" aria-label="Tour chapters">
              {TOUR.chapters.map((c, i) => (
                <li key={c.id}>
                  <button type="button" onClick={() => seek(i)} aria-current={i === chapter ? "step" : undefined} disabled={!isWatch}>
                    <span>{pad2(i + 1)}</span> {sectionName(c.id)}
                  </button>
                </li>
              ))}
            </ol>
            <button type="button" className="ws-btn wsc-pp" onClick={playPause} disabled={!isWatch}>
              {playing ? "Pause" : "Play"}
            </button>
          </div>
        </div>
      </div>

      <div className="wsc-notes">
        <LabNotes
          title="C · The Live Exhibit"
          signature="Watch and Explore share one frame. Explore opens a red iris from the toggle. The red holds as a ‘going live’ card for exactly as long as the real site takes to load, then a second iris opens the live site from the same point. Watch closes both irises back into the toggle and the tour resumes. Only one iframe ever exists, and only while Explore is open."
          assets={[
            "A screen recording of the site (here: 34 s scroll tour, 1280×800 H.264, 0.8 MB) with chapter times",
            "A poster frame for the recording",
            "Confirmation that the live site allows embedding (checked 1 Dec 2026: no X-Frame-Options / frame-ancestors on public pages)",
          ]}
          gaps={[...COMMON_GAPS, "The recording is a scripted scroll of the current build; a director’s cut (with hover states and the menu) would read better.", "No phone recording yet: Watch shows the desktop tour on phones too."]}
        />
      </div>
    </main>
  );
}
