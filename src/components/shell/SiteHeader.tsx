"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { SiteContent } from "@/content/types";
import { Arrow, MenuIcon, useOverlay } from "./header-parts";
import { anchorIdOf } from "@/lib/anchors";
import "./site-header.css";

/**
 * Fixed site header — "Balanced centre" (approved in /lab/navigation, direction B). One slim row (72 px; 60 px on phones): logo left, the main links centred on the page
 * independently of the logo, Contact at the far right. Always the over-image surface (transparent, with a short soft scrim and a discreet text shadow — it never turns
 * solid), always reduced motion (instant state changes; the rest of the site is unaffected). The section under the header is marked with a short red underline on the
 * homepage. Phones: logo, a Contact text link and a Menu control; the menu drops from the header as a compact sheet.
 * Destinations come from the site content (`nav`), so the labels and anchors stay editable in the dashboard.
 */
export function SiteHeader({ brand, nav }: SiteContent) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const followed = useRef(false);
  const pathname = usePathname();
  // The All Work page (/work) continues the homepage's Work section: there, the Work link is marked as the current page.
  const onAllWork = pathname === "/work" || pathname === "/admin/preview/work";
  const onHome = !onAllWork && (pathname === "/" || pathname.startsWith("/admin/preview"));
  // Off the homepage (e.g. /work/[slug]) a bare "#section" must point back at the homepage. The saved destination is honoured as written: nothing is inferred from the label.
  const link = (href: string) => (onHome || !href.startsWith("#") ? href : `/${href}`);
  const current = (href: string): "location" | "page" | undefined =>
    onHome ? (active === anchorIdOf(href) ? "location" : undefined) : onAllWork && (anchorIdOf(href) === "work" || href === "/work") ? "page" : undefined;
  const close = () => setOpen(false);
  useOverlay(open, close, panel, trigger, followed);

  const contact = nav.find((n) => /contact/i.test(n.label)) ?? nav[nav.length - 1];
  const links = nav.filter((n) => n !== contact);

  // close the menu when the route changes
  useEffect(() => {
    const t = window.setTimeout(() => setOpen(false), 0);
    return () => window.clearTimeout(t);
  }, [pathname]);

  // homepage only: which section is under the header (the same anchors the links point at)
  useEffect(() => {
    if (!onHome) {
      const t = window.setTimeout(() => setActive(null), 0);
      return () => window.clearTimeout(t);
    }
    const ids = nav.map((n) => anchorIdOf(n.href)).filter((id): id is string => !!id && id !== "top");
    // A section counts as "under the header" once its top has passed a line 72 px + 30 % of the screen down; the last such section (in menu order) is marked.
    // IntersectionObserver against a band from the top of the screen to that line reports exactly those crossings, so nothing is measured on scroll.
    const passed = new Map<string, boolean>();
    let io: IntersectionObserver | null = null;
    const pick = () => {
      let cur: string | null = null;
      for (const id of ids) if (passed.get(id)) cur = id;
      setActive((a) => (a === cur ? a : cur));
    };
    const observe = () => {
      io?.disconnect();
      const line = 72 + window.innerHeight * 0.3;
      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) passed.set(e.target.id, e.boundingClientRect.top <= line);
          pick();
        },
        { rootMargin: `0px 0px ${-Math.max(0, window.innerHeight - line)}px 0px`, threshold: [0] },
      );
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el) io.observe(el);
      }
    };
    observe();
    // sections that mount later (client-only layouts) and a new screen height re-arm the observer
    let t = 0;
    const later = () => { window.clearTimeout(t); t = window.setTimeout(observe, 150); };
    window.addEventListener("resize", later);
    window.addEventListener("load", later);
    window.addEventListener("rmz:layout", later);
    return () => { io?.disconnect(); window.clearTimeout(t); window.removeEventListener("resize", later); window.removeEventListener("load", later); window.removeEventListener("rmz:layout", later); };
  }, [onHome, nav]);

  const logo = brand.logo ? (
    // eslint-disable-next-line @next/next/no-img-element -- official logo, svg/png, fixed height
    <img src={brand.logo.src} alt={brand.logo.alt || brand.name} width={brand.logo.width || undefined} height={brand.logo.height || undefined} decoding="async" />
  ) : (
    // TEMPORARY text wordmark until the official logo file is delivered.
    <span className="t-display" aria-label={brand.name}>
      RMZ<span className="sh-dot">.</span>
    </span>
  );

  return (
    <header className={`sh ${open ? "is-open" : ""}`}>
      <div className="sh-bg" aria-hidden="true" />
      <div className="sh-row">
        <a href={link("#top")} aria-label={`${brand.name} — home`} className="sh-logo">
          {logo}
        </a>

        <nav aria-label="Primary" className="sh-links">
          {links.map((item) => (
            <a key={item.href} href={link(item.href)} className="sh-link" aria-current={current(item.href)}>
              {item.label}
            </a>
          ))}
        </nav>

        <div className="sh-end">
          <a href={link(contact.href)} className="sh-link" aria-current={current(contact.href)}>
            {contact.label}
            <Arrow />
          </a>
          <button ref={trigger} type="button" className="sh-menubtn" aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen((v) => !v)}>
            <span>{open ? "Close" : "Menu"}</span>
            <MenuIcon />
          </button>
        </div>
      </div>

      <div className="sh-scrim" aria-hidden="true" onClick={close} />
      <div id="site-menu" ref={panel} className="sh-sheet" aria-hidden={!open} inert={!open}>
        <nav aria-label="Primary" className="sh-sheet-nav">
          {links.map((item) => (
            <a key={item.href} href={link(item.href)} className="sh-slink" aria-current={current(item.href)} onClick={() => { followed.current = true; close(); }}>
              {item.label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
