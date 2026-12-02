"use client";

import { useEffect, useRef } from "react";
import { videoEmbed } from "@/lib/video-embed";

/**
 * The showcase film of a project. With `autoplay` it plays muted and on a loop while it is on screen and pauses when it
 * is scrolled away (browsers only start a video by themselves when it is muted); the controls stay, so a visitor can
 * turn the sound on. Visitors who ask for reduced motion get the plain player. A link to YouTube, Google Drive, Instagram or Facebook
 * is shown in that site's own player instead (see videoEmbed).
 */
export function ShowcaseVideo({ src, poster, autoplay }: { src: string; poster?: string; autoplay?: boolean }) {
  const embed = videoEmbed(src, { autoplay });
  if (embed) {
    return (
      <iframe
        className="wk-vid wk-embed"
        src={embed}
        title="Video"
        loading="lazy"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  }
  return <FileVideo src={src} poster={poster} autoplay={autoplay} />;
}

function FileVideo({ src, poster, autoplay }: { src: string; poster?: string; autoplay?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);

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
  }, [autoplay, src]);

  // Start a quarter-second in, so the still shown before it plays is a real picture and not the black first frame many reels open on.
  const shown = src.includes("#") ? src : `${src}#t=0.25`;
  return <video ref={ref} className="wk-vid" src={shown} poster={poster} controls playsInline preload="metadata" muted={!!autoplay} loop={!!autoplay} />;
}
