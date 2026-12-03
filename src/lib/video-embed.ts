/**
 * Turns a link to a video hosted elsewhere into the address of its embeddable player, so a project can show a film that
 * lives on YouTube, Google Drive, Instagram or Facebook instead of an uploaded MP4. Returns null for anything else (an uploaded
 * file or a site path), which is played with a plain <video>.
 *
 * - YouTube: watch?v=…, youtu.be/…, /shorts/…, /live/…, /embed/… — a t= or start= in the link becomes the start time.
 * - Google Drive: /file/d/<id>/… or open?id=<id> (the file must be shared with "Anyone with the link").
 * - Instagram: /reel/<id>, /reels/<id>, /p/<id>, /tv/<id>.
 * - Facebook: /reel/<id>, /watch?v=<id>, /<page>/videos/<id>, /share/r|v/<id>, fb.watch/<id> (the video must be public).
 *
 * `autoplay`: plays muted and loops (a film that runs by itself). `start`: plays as soon as the player opens, with sound, for a
 * player that is opened by a click (YouTube and Facebook honour it; Drive and Instagram still show their own play button).
 */
export function videoEmbed(src: string, opts: { autoplay?: boolean; start?: boolean } = {}): string | null {
  let u: URL;
  try {
    u = new URL(src.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www\.|m\.)/, "");

  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "youtu.be" || host === "music.youtube.com") {
    let id = "";
    if (host === "youtu.be") id = u.pathname.split("/")[1] ?? "";
    else if (u.pathname === "/watch") id = u.searchParams.get("v") ?? "";
    else {
      const m = u.pathname.match(/^\/(?:shorts|live|embed|v)\/([^/?#]+)/);
      id = m?.[1] ?? "";
    }
    if (!/^[\w-]{6,}$/.test(id)) return null;
    const p = new URLSearchParams({ rel: "0", playsinline: "1", modestbranding: "1" });
    const start = seconds(u.searchParams.get("t") ?? u.searchParams.get("start") ?? "");
    if (start) p.set("start", String(start));
    if (opts.autoplay) {
      p.set("autoplay", "1");
      p.set("mute", "1");
      p.set("loop", "1");
      p.set("playlist", id);
    } else if (opts.start) p.set("autoplay", "1");
    return `https://www.youtube-nocookie.com/embed/${id}?${p}`;
  }

  if (host === "drive.google.com") {
    const id = u.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] ?? u.searchParams.get("id") ?? "";
    return /^[\w-]{10,}$/.test(id) ? `https://drive.google.com/file/d/${id}/preview` : null;
  }

  if (host === "instagram.com") {
    const m = u.pathname.match(/^\/(?:[\w.]+\/)?(reels?|p|tv)\/([\w-]+)/);
    if (!m) return null;
    const kind = m[1] === "reels" ? "reel" : m[1];
    return `https://www.instagram.com/${kind}/${m[2]}/embed/`;
  }

  if (host === "facebook.com" || host === "fb.watch") {
    const isVideo =
      host === "fb.watch" ||
      /^\/(?:reel|share\/[rv])\/[\w-]+/.test(u.pathname) ||
      /\/videos\/[\w-]+/.test(u.pathname) ||
      (u.pathname === "/watch" && !!u.searchParams.get("v"));
    if (!isVideo) return null;
    const href = u.pathname === "/watch" ? `https://www.facebook.com/watch/?v=${u.searchParams.get("v")}` : `https://${u.hostname}${u.pathname}`;
    const p = new URLSearchParams({ href, show_text: "false" });
    if (opts.autoplay) {
      p.set("autoplay", "true");
      p.set("mute", "1");
    } else if (opts.start) p.set("autoplay", "true");
    return `https://www.facebook.com/plugins/video.php?${p}`;
  }

  return null;
}

/** A still for a YouTube link (its full-size thumbnail; ShowcaseVideo falls back to the smaller one, which every video has), so a video without a cover of its own still shows a picture before it plays; null for other links. */
export function videoThumb(src: string): string | null {
  const embed = videoEmbed(src);
  const id = embed?.match(/youtube-nocookie\.com\/embed\/([\w-]+)/)?.[1];
  return id ? `https://i.ytimg.com/vi/${id}/maxresdefault.jpg` : null;
}

/** "668", "668s", "11m8s", "1h2m3s" → seconds. */
function seconds(t: string): number {
  if (!t) return 0;
  if (/^\d+$/.test(t)) return Number(t);
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m) return 0;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}
