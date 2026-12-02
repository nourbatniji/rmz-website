"use client";

import { useEffect, useRef, useState } from "react";
import type { WorkProject } from "@/content/work-types";
import { ProjectCase } from "@/components/work/ProjectCase";
import { blockTitle } from "@/lib/work-blocks";
import { pageOf } from "@/lib/work-page";

/** The colour of "the block you are editing", here and in the editor's list. */
const BLUE = "#2f7bff";

/**
 * Only exists inside this dashboard preview. The block being edited gets a blue frame and a blue bar (move, copy, hide, done) and the rest
 * of the page steps back; any other block shows a dashed frame and its name under the pointer. Only the edited block's pictures carry
 * their numbered tags (4.1, 4.2…), the same tags as their uploaders. `--s` undoes the preview's scale, so frames and bars keep one size.
 */
const SLOT_CSS = `
html,body{background:#0f0f0e}
.wk-rv,.wk-hero,.wk-in{animation:none!important}
[data-part],[data-slot]{cursor:pointer}
[data-part]{transition:opacity .2s}
html.rmz-focus [data-part]:not(.rmz-sel){opacity:.4!important}
html.rmz-focus [data-part]:not(.rmz-sel):hover{opacity:.8!important}
.rmz-sel [data-slot]::after,[data-slot].rmz-on::after{content:""!important;display:block!important;position:absolute;inset:0;left:0!important;bottom:0!important;width:auto!important;height:auto!important;padding:0!important;z-index:25;pointer-events:none;border:3px dashed rgba(255,202,38,.8);background:transparent!important;box-sizing:border-box}
.rmz-sel [data-slot]::before{content:attr(data-n)!important;display:block!important;position:absolute;left:24px;top:24px;right:auto!important;bottom:auto!important;width:auto!important;height:auto!important;z-index:30;padding:14px 20px;border-radius:12px;background:#d93a2f;color:#fff;font:700 34px/1 system-ui,sans-serif;letter-spacing:.01em;pointer-events:none;box-shadow:0 4px 14px rgba(0,0,0,.4)}
.rmz-sel [data-slot]:hover::after{border:6px solid rgba(255,202,38,.9)}
[data-slot].rmz-on::after{border:10px solid #ffca26!important;box-shadow:inset 0 0 0 4px rgba(15,15,14,.6)}
.wk-bk-hint{font-size:calc(var(--s,1)*12px)!important;line-height:1.3!important;padding:calc(var(--s,1)*14px) 20px!important;border-width:calc(var(--s,1)*1px)!important;opacity:.9!important}
#rmz-sel,#rmz-hov{position:absolute;left:0;top:0;display:none;pointer-events:none;box-sizing:border-box;z-index:2147483000}
#rmz-sel{border:calc(var(--s,1)*3px) solid ${BLUE};box-shadow:0 0 0 calc(var(--s,1)*4px) rgba(47,123,255,.3)}
#rmz-hov{border:calc(var(--s,1)*2px) dashed ${BLUE}}
#rmz-hov>span{position:absolute;left:0;top:0;transform:scale(var(--s,1));transform-origin:left top;padding:6px 9px;border-radius:0 0 6px 0;background:${BLUE};color:#fff;font:600 12px/1 system-ui,sans-serif;white-space:nowrap}
#rmz-bar{position:absolute;left:0;top:0;display:none;z-index:2147483001;flex-wrap:wrap;align-items:center;gap:4px;padding:5px;border-radius:8px 8px 0 0;background:${BLUE};color:#fff;font:600 12px/1 system-ui,sans-serif;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.35);transform:scale(var(--s,1));transform-origin:left bottom}
#rmz-bar.in{transform-origin:left top;border-radius:0 0 8px 0}
#rmz-bar b{max-width:300px;min-width:0;overflow:hidden;text-overflow:ellipsis;padding:0 8px 0 5px;font-weight:700}
#rmz-bar button{all:unset;cursor:pointer;padding:6px 9px;border-radius:5px;background:rgba(255,255,255,.16)}
#rmz-bar button:hover{background:rgba(255,255,255,.32)}
#rmz-bar button:focus-visible{outline:2px solid #fff}
#rmz-bar button:disabled{opacity:.4;cursor:default}
@media (max-width:900px){.rmz-sel [data-slot]::before{left:10px;top:10px;padding:7px 10px;border-radius:7px;font-size:15px}.rmz-sel [data-slot]:hover::after{border-width:3px}[data-slot].rmz-on::after{border-width:5px!important}}
`;

type Info = { n: number; title: string; first: boolean; last: boolean };
type Api = { layout: () => void; afterUpdate: () => void };

/** Runs INSIDE the preview iframe: draws the real project page from whatever the editor last sent. Links are inert; blocks and pictures are clickable. */
export function ProjectLivePreview() {
  const [project, setProject] = useState<WorkProject | null>(null);
  /** Website block: the stage the editor opened (its plate is brought into view). */
  const [websiteFocus, setWebsiteFocus] = useState<string | null>(null);
  const info = useRef(new Map<string, Info>());
  const api = useRef<Api | null>(null);

  useEffect(() => {
    const doc = document;
    const post = (m: object) => window.parent.postMessage(m, window.location.origin);
    let selected: string | null = null;
    let hoverPtr: string | null = null;
    let hoverEd: string | null = null;
    let slot: string | null = null;
    let follow = false;
    let settle: ReturnType<typeof setTimeout> | null = null;

    const make = (id: string) => {
      const n = doc.createElement("div");
      n.id = id;
      doc.body.appendChild(n);
      return n;
    };
    const selBox = make("rmz-sel");
    const hovBox = make("rmz-hov");
    const bar = make("rmz-bar");
    bar.setAttribute("role", "toolbar");
    bar.setAttribute("aria-label", "The block you are editing");
    const hovTag = doc.createElement("span");
    hovBox.appendChild(hovTag);

    const part = (id: string | null) => (id ? doc.querySelector<HTMLElement>(`[data-part="${CSS.escape(id)}"]`) : null);
    /** How much the editor shrinks this page to fit its column (the frame is a real 1440 or 390 wide screen). */
    const scale = () => {
      try {
        const w = (window.frameElement as HTMLElement | null)?.getBoundingClientRect().width ?? 0;
        return w > 0 ? w / window.innerWidth : 1;
      } catch {
        return 1;
      }
    };
    const rectOf = (el: HTMLElement | null) => {
      const r = el?.getBoundingClientRect();
      return r && r.width > 0 && r.height > 0 ? { left: r.left + window.scrollX, top: r.top + window.scrollY, width: r.width, height: r.height } : null;
    };
    const put = (n: HTMLElement, r: ReturnType<typeof rectOf>) => {
      if (!r) {
        n.style.display = "none";
        return;
      }
      Object.assign(n.style, { display: "block", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    };

    const rebar = () => {
      bar.replaceChildren();
      const i = selected ? info.current.get(selected) : undefined;
      if (!i) return;
      const label = doc.createElement("b");
      label.textContent = `✎ Editing ${i.n} · ${i.title}`;
      bar.appendChild(label);
      const button = (act: string, text: string, title: string, disabled = false) => {
        const x = doc.createElement("button");
        x.type = "button";
        x.dataset.act = act;
        x.textContent = text;
        x.title = title;
        x.disabled = disabled;
        bar.appendChild(x);
      };
      button("up", "↑ Up", "Move this block up", i.first);
      button("down", "↓ Down", "Move this block down", i.last);
      button("dup", "Duplicate", "Add a copy of this block under it");
      button("hide", "Hide", "Hide this block (switch it back on in the list)");
      button("done", "Done ✓", "Stop editing this block");
    };

    const layoutHover = () => {
      const id = hoverPtr ?? hoverEd;
      const r = id && id !== selected ? rectOf(part(id)) : null;
      put(hovBox, r);
      if (r && id) {
        const i = info.current.get(id);
        hovTag.textContent = i ? `${i.n} · ${i.title} · click to edit` : "Click to edit";
      }
    };

    const layout = () => {
      const s = 1 / scale();
      doc.documentElement.style.setProperty("--s", String(s));
      const el = part(selected);
      const r = rectOf(el);
      doc.documentElement.classList.toggle("rmz-focus", !!r);
      doc.querySelectorAll<HTMLElement>("[data-part]").forEach((p) => p.classList.toggle("rmz-sel", !!r && p === el));
      put(selBox, r);
      if (r && bar.childElementCount) {
        bar.style.display = "flex";
        // Never wider than the block (a phone-wide page): the buttons wrap under the name.
        bar.style.maxWidth = `${Math.max(200, r.width / s)}px`;
        const h = bar.offsetHeight;
        // The bar sits on the frame's top edge; for a block at the very top of the page it sits just inside it.
        const inside = r.top - h * s < 2;
        bar.classList.toggle("in", inside);
        bar.style.left = `${r.left}px`;
        bar.style.top = `${inside ? r.top : r.top - h}px`;
      } else bar.style.display = "none";
      layoutHover();
    };

    /** Ask the editor's preview box to bring the edited block into view (it scrolls only if the block's top part is out of view). */
    const scrollToSelected = () => {
      const r = rectOf(part(selected));
      if (r) post({ type: "rmz-scroll-to", top: r.top, height: Math.min(r.height, 520) });
      return !!r;
    };

    const paintSlots = (scroll: boolean) => {
      const nodes = [...doc.querySelectorAll<HTMLElement>("[data-slot]")];
      nodes.forEach((n) => n.classList.toggle("rmz-on", n.dataset.slot === slot));
      const target = slot ? nodes.find((n) => n.dataset.slot === slot) : undefined;
      const r = scroll && target ? rectOf(target) : null;
      if (r) post({ type: "rmz-scroll-to", top: r.top, height: r.height });
    };

    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const d = e.data as { type?: string; project?: WorkProject; id?: string | null; scroll?: boolean } | null;
      if (d?.type === "rmz-project-preview" && d.project) setProject(d.project);
      if (d?.type === "rmz-website-focus") setWebsiteFocus(typeof (d as { key?: unknown }).key === "string" ? ((d as { key: string }).key) : null);
      if (d?.type === "rmz-select") {
        selected = typeof d.id === "string" ? d.id : null;
        rebar();
        layout();
        // Not drawn yet (the page is still arriving): scroll once it is.
        if (selected && d.scroll && !scrollToSelected()) follow = true;
      }
      if (d?.type === "rmz-slot-highlight") {
        // A block id (pointer on a block in the editor's list) gets the dashed frame; a picture id ("4.2" uploader) gets the yellow frame and is brought into view once the pointer rests.
        const id = typeof d.id === "string" ? d.id : null;
        const isSlot = !!id && id.includes(".");
        hoverEd = id && !isSlot ? id : null;
        layoutHover();
        slot = isSlot ? id : null;
        paintSlots(false);
        if (settle) clearTimeout(settle);
        if (slot) settle = setTimeout(() => paintSlots(true), 250);
      }
    };
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (t?.closest?.("#rmz-bar")) {
        e.preventDefault();
        e.stopPropagation();
        const act = t.closest("[data-act]")?.getAttribute("data-act");
        if (act && selected) {
          if (act === "up" || act === "down" || act === "dup") follow = true;
          post({ type: "rmz-block-action", id: selected, action: act });
        }
        return;
      }
      // A picture opens its uploader; anywhere else in a block opens that block.
      const hit = t?.closest?.("[data-slot],[data-part]");
      if (!hit) return;
      e.preventDefault();
      post({ type: "rmz-slot-click", id: hit.getAttribute("data-slot") ?? hit.getAttribute("data-part") });
    };
    const onOver = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (t?.closest?.("#rmz-bar")) return;
      const id = t?.closest?.("[data-part]")?.getAttribute("data-part") ?? null;
      if (id !== hoverPtr) {
        hoverPtr = id;
        layoutHover();
      }
    };
    const onLeave = () => {
      hoverPtr = null;
      layoutHover();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && selected) post({ type: "rmz-block-action", id: selected, action: "done" });
    };

    api.current = {
      layout,
      afterUpdate: () => {
        rebar();
        layout();
        paintSlots(false);
        if (follow && scrollToSelected()) follow = false;
      },
    };
    let parentWin: Window | null = null;
    try {
      parentWin = window.parent;
      parentWin.addEventListener("resize", layout);
    } catch {
      parentWin = null;
    }
    window.addEventListener("message", onMessage);
    doc.addEventListener("click", onClick, true);
    doc.addEventListener("mouseover", onOver);
    doc.documentElement.addEventListener("mouseleave", onLeave);
    doc.addEventListener("keydown", onKey);
    post({ type: "rmz-preview-ready" });
    return () => {
      api.current = null;
      try {
        parentWin?.removeEventListener("resize", layout);
      } catch {}
      window.removeEventListener("message", onMessage);
      doc.removeEventListener("click", onClick, true);
      doc.removeEventListener("mouseover", onOver);
      doc.documentElement.removeEventListener("mouseleave", onLeave);
      doc.removeEventListener("keydown", onKey);
      if (settle) clearTimeout(settle);
      selBox.remove();
      hovBox.remove();
      bar.remove();
    };
  }, []);

  // Tell the preview box how tall the page is, so it can scroll the whole page itself; keep the frames on their blocks as the page grows.
  const root = useRef<HTMLDivElement>(null);
  const ready = project !== null;
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const send = () => {
      window.parent.postMessage({ type: "rmz-preview-height", height: Math.ceil(el.getBoundingClientRect().height) }, window.location.origin);
      api.current?.layout();
    };
    send();
    const ro = new ResizeObserver(send);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready]);

  // After every update: name and number each block and picture slot, then put the frames back on their blocks.
  useEffect(() => {
    if (!project) return;
    const blocks = pageOf(project).blocks;
    info.current = new Map(blocks.map((b, i) => [b.id, { n: i + 1, title: blockTitle(b), first: i === 0, last: i === blocks.length - 1 }]));
    // "4.2" = block 4, picture 2 (the same tag as its uploader in the editor); "4.2b" = the one under it.
    document.querySelectorAll<HTMLElement>("[data-slot]").forEach((node) => {
      const m = /^(b-[a-z0-9]+)\.(g?)(\d+)(b?)$/.exec(node.dataset.slot ?? "");
      if (!m) return;
      node.dataset.n = `${info.current.get(m[1])?.n ?? 0}.${Number(m[3]) + 1}${m[4]}`;
    });
    api.current?.afterUpdate();
  }, [project]);

  // Bring the opened website stage into view (the editor's preview box scrolls the whole page).
  useEffect(() => {
    if (!websiteFocus) return;
    const t = window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[data-stage="${CSS.escape(websiteFocus)}"]`);
      const r = el?.getBoundingClientRect();
      if (r) window.parent.postMessage({ type: "rmz-scroll-to", top: r.top + window.scrollY, height: Math.min(r.height, 700) }, window.location.origin);
    }, 60);
    return () => window.clearTimeout(t);
  }, [websiteFocus, project]);

  if (!project) return <div className="min-h-screen" style={{ background: "#0f0f0e" }} />;
  return (
    <div ref={root} onClickCapture={(e) => (e.target as Element).closest("a") && e.preventDefault()}>
      <style>{SLOT_CSS}</style>
      <ProjectCase project={project} prev={project} next={project} contact={{ label: "Contact", href: "#" }} seed={0} editing websiteFocus={websiteFocus} />
    </div>
  );
}
