"use client";

import { useEffect, useRef, useState } from "react";
import { videoEmbed, videoThumb } from "@/lib/video-embed";

/**
 * The showcase film of a project. With `autoplay` it plays muted and on a loop while it is on screen and pauses when it
 * is scrolled away (browsers only start a video by themselves when it is muted); the controls stay, so a visitor can
 * turn the sound on. Visitors who ask for reduced motion get the plain player. A link to YouTube, Google Drive, Instagram or Facebook
 * is shown in that site's own player instead (see videoEmbed).
 *
 * Without `autoplay`, every film looks the same before it plays, whatever it is or where it is hosted: its cover filling the
 * frame and the site's red play button. A click swaps in the real player and starts it. An embedded film is loaded only then,
 * so a page of reels does not load a dozen players up front. A link with no cover and no still of its own (Drive, Instagram,
 * Facebook without a cover) shows its player straight away, as before.
 *
 * Leaving the page stops the film. The site keeps the page it left mounted but hidden (so going back is instant), which would
 * otherwise leave a film playing out of sight: when the page is hidden its embedded player is unloaded and a file is paused, and
 * on coming back an opened film shows its cover again.
 */
export function ShowcaseVideo({ src, poster, autoplay }: { src: string; poster?: string; autoplay?: boolean }) {
  const [open, setOpen] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    // Runs when the page is shown (again); its clean-up runs when the page is hidden or left.
    const f = frame.current;
    if (f?.dataset.left) {
      delete f.dataset.left;
      f.src = f.dataset.src ?? f.src;
    }
    return () => {
      if (!f) return;
      f.dataset.src = f.src;
      f.dataset.left = "1";
      f.src = "about:blank";
    };
  }, [open]);
  useEffect(() => {
    // An opened film goes back to its cover when its page is hidden or left, so coming back shows the cover, not a dead player.
    if (!open) return;
    return () => setOpen(false);
  }, [open]);
  const embed = videoEmbed(src, { autoplay });
  if (embed) {
    const still = poster || videoThumb(src);
    if (autoplay || !still || open) {
      return (
        <iframe
          ref={frame}
          className="wk-vid wk-embed"
          src={open ? (videoEmbed(src, { start: true }) ?? embed) : embed}
          title="Video"
          loading={open ? undefined : "lazy"}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      );
    }
    return <PlayCover still={still} onPlay={() => setOpen(true)} />;
  }
  return <FileVideo src={src} poster={poster} autoplay={autoplay} />;
}

/** The cover and the red play button shown over a film until it is played. */
function PlayCover({ still, onPlay }: { still?: string | null; onPlay: () => void }) {
  return (
    <button type="button" className="wk-cover-btn" onClick={onPlay} aria-label="Play video">
      {still && (
        // eslint-disable-next-line @next/next/no-img-element -- the cover fills a frame sized by its own shape
        <img
          className="wk-film-cover"
          src={still}
          alt=""
          loading="lazy"
          decoding="async"
          onError={(e) => {
            const img = e.currentTarget;
            if (img.src.includes("/maxresdefault.")) img.src = img.src.replace("/maxresdefault.", "/hqdefault.");
          }}
        />
      )}
      <span className="wk-play" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 14 14"><path d="M2 1 L13 7 L2 13 Z" fill="#F3E8CC" /></svg>
      </span>
    </button>
  );
}

function FileVideo({ src, poster, autoplay }: { src: string; poster?: string; autoplay?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  // The file is attached only when the film is about half a screen away (or played): a page of films no longer downloads a piece of each one on arrival.
  const [near, setNear] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v || near) return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setNear(true);
        io.disconnect();
      }
    }, { rootMargin: "50% 0px" });
    io.observe(v);
    return () => io.disconnect();
  }, [near]);

  useEffect(() => {
    // A film started from its cover before its file was attached starts as soon as it is.
    if (playing && near) void ref.current?.play().catch(() => {});
  }, [playing, near]);

  useEffect(() => {
    // Leaving the page (or it being hidden) pauses the film and puts the cover back.
    const v = ref.current;
    return () => {
      v?.pause();
      setPlaying(false);
    };
  }, []);

  useEffect(() => {
    const v = ref.current;
    if (!v || !autoplay) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    v.muted = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void v.play().catch(() => {});
        else v.pause();
      },
      { threshold: 0.35 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, [autoplay, src, near]); // re-observed once the file is attached, so a film already on screen starts

  // Start a quarter-second in, so the still shown before it plays is a real picture and not the black first frame many reels open on.
  const shown = src.includes("#") ? src : `${src}#t=0.25`;
  const covered = !autoplay && !playing;
  return (
    <>
      {/* With a poster nothing is fetched before play; without one, the first frames are fetched (once near) so the still is a real picture. */}
      <video ref={ref} className="wk-vid" src={near ? shown : undefined} poster={poster} controls={!covered} playsInline preload={poster ? "none" : "metadata"} muted={!!autoplay} loop={!!autoplay} />
      {covered && (
        <PlayCover
          still={poster}
          onPlay={() => {
            setNear(true);
            setPlaying(true);
            void ref.current?.play().catch(() => {});
          }}
        />
      )}
    </>
  );
}
