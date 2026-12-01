"use client";

import { useEffect, useRef } from "react";

/**
 * The showcase film of a project. With `autoplay` it plays muted and on a loop while it is on screen and pauses when it
 * is scrolled away (browsers only start a video by themselves when it is muted); the controls stay, so a visitor can
 * turn the sound on. Visitors who ask for reduced motion get the plain player.
 */
export function ShowcaseVideo({ src, poster, autoplay }: { src: string; poster?: string; autoplay?: boolean }) {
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
