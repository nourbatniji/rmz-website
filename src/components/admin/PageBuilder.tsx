"use client";

import { useState } from "react";
import type { PageBlock, ProjectPage, WorkProject } from "@/content/work-types";
import { BLOCK_TYPES, blockTitle, newBlockId } from "@/lib/work-blocks";
import { PAGE_TEMPLATES, templatePage } from "@/lib/work-templates";
import { AddBlockMenu } from "./AddBlockMenu";
import { BlockEditor, type BlockTab } from "./CustomBlockEditor";
import { inputCls } from "./form/FormFields";
import type { Errors, Obj } from "./form/spec";
import { arrayMove, SortableItem, SortableList } from "./SortableList";
import { ConfirmDialog, secondaryBtn } from "./ui";

const BLUE = "#2f7bff";

/**
 * The whole project page as a list of blocks, top to bottom. One block is edited at a time (`selected`, framed in blue here and in the
 * preview). Every block can be dragged, hidden, duplicated or deleted, and new ones added anywhere. The back link at the top and the
 * previous / next strip at the bottom are the only fixed parts.
 */
export function PageBuilder({ body, onBody, project, errors, onActive, flashId, selected, onSelect, websiteFocus = null, onWebsiteFocus }: { body: Obj; onBody: (next: Obj) => void; project: WorkProject; errors: Errors; onActive?: (id: string | null) => void; flashId?: string | null; selected: string | null; onSelect: (id: string | null) => void; /** Website blocks: the stage opened for inspection in the preview. */ websiteFocus?: string | null; onWebsiteFocus?: (key: string | null) => void }) {
  const page = body.page as ProjectPage | undefined;
  const blocks = page?.blocks ?? [];
  /** The tab stays the same from block to block, so sizes can be compared quickly. */
  const [tab, setTab] = useState<BlockTab>("content");
  const [addAfter, setAddAfter] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [template, setTemplate] = useState("");
  const [confirmTemplate, setConfirmTemplate] = useState(false);

  // A picture clicked in the preview: show the Content tab, where its uploader is (state adjusted while rendering, when the clicked id changes).
  const [seenFlash, setSeenFlash] = useState(flashId);
  if (flashId !== seenFlash) {
    setSeenFlash(flashId);
    if (flashId?.includes(".") && tab !== "content") setTab("content");
  }

  const set = (next: PageBlock[]) => onBody({ ...body, page: { v: 2, blocks: next } });
  const update = (id: string, nb: PageBlock) => set(blocks.map((b) => (b.id === id ? nb : b)));
  const insert = (b: PageBlock, after: string | null) => {
    const at = after === null ? blocks.length : after === "" ? 0 : blocks.findIndex((x) => x.id === after) + 1;
    set([...blocks.slice(0, at), b, ...blocks.slice(at)]);
    onSelect(b.id);
    setTab("content");
    setAddAfter(null);
    setTimeout(() => document.getElementById(`slot-${b.id}`)?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 80);
  };
  const duplicate = (b: PageBlock) => insert({ ...structuredClone(b), id: newBlockId(blocks.map((x) => x.id)) }, b.id);
  const toggleOpen = (id: string) => {
    if (selected === id) return onSelect(null);
    onSelect(id);
    // The block that was open above may close and pull this one up: keep it in view.
    setTimeout(() => document.getElementById(`slot-${id}`)?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 60);
  };
  /** Save errors are keyed by position ("page.blocks.3.cells.0.image.src"); show each under its block. */
  const errorsOf = (i: number) => Object.entries(errors).filter(([k]) => k === `page.blocks.${i}` || k.startsWith(`page.blocks.${i}.`)).map(([k, m]) => `${k.split(".").slice(3).join(" › ") || "Block"}: ${m}`);
  /** The same errors keyed by field inside the block ("url", "sections.0.name"…), for editors that show them beside their fields. */
  const fieldErrorsOf = (i: number): Errors => Object.fromEntries(Object.entries(errors).filter(([k]) => k.startsWith(`page.blocks.${i}.`)).map(([k, m]) => [k.slice(`page.blocks.${i}.`.length), m]));
  const shown = blocks.filter((b) => !b.hidden).length;

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
      <details open className="rounded-lg border px-3 py-2 text-xs text-fg/75" style={{ borderColor: `${BLUE}55`, background: `${BLUE}0d` }}>
        <summary className="cursor-pointer text-sm font-bold text-fg">How to edit this page</summary>
        <ol className="mt-2 grid list-decimal gap-1 pl-5">
          <li>Click any part of the page in the preview, or a block in this list.</li>
          <li>
            It gets a <b style={{ color: BLUE }}>blue frame</b> on both sides, and only its settings open here.
          </li>
          <li>
            Pick a tab: <b>Content</b> (pictures, videos, words), <b>Size and layout</b> (picture size and shape, columns, width, space above), or <b>Colour, phones, motion</b>.
          </li>
          <li>The blue bar on the page moves the block up or down, copies it or hides it. Press Done (or Esc) when finished.</li>
          <li>The preview changes as you go. Nothing changes on the website until you save.</li>
        </ol>
      </details>
      <p className="px-1 text-xs text-fg/55">
        {blocks.length} blocks, {shown} shown. Always at the top: the “← All work” link. Always at the bottom: previous / next project.
      </p>

      <SortableList ids={blocks.map((b) => b.id)} onReorder={(f, t) => set(arrayMove(blocks, f, t))}>
        {blocks.map((b, i) => {
          const isOpen = selected === b.id;
          const errs = errorsOf(i);
          return (
            <SortableItem key={b.id} id={b.id} label={blockTitle(b)}>
              {({ setNodeRef, style, handle }) => (
                <div ref={setNodeRef as React.Ref<HTMLDivElement>} style={style} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
                  <div
                    id={`slot-${b.id}`}
                    onMouseEnter={() => onActive?.(b.id)}
                    onMouseLeave={() => onActive?.(null)}
                    className={`min-w-0 scroll-mt-44 rounded-xl border bg-white transition-shadow ${isOpen ? "border-2" : ""} ${errs.length ? "border-bad/50" : isOpen ? "" : b.hidden ? "border-fg/10 bg-fg/[0.03]" : "border-fg/15 hover:border-[#2f7bff]/50"} ${flashId === b.id ? "ring-4 ring-[#2f7bff]/40" : ""}`}
                    style={isOpen ? { borderColor: errs.length ? undefined : BLUE, boxShadow: `0 0 0 4px ${BLUE}26` } : undefined}
                  >
                    <div className="flex flex-wrap items-center gap-2 px-2 py-2">
                      {handle}
                      <span aria-hidden className={`flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-xs font-bold ${isOpen ? "text-white" : b.hidden ? "bg-fg/5 text-fg/40" : "bg-fg/10 text-fg/70"}`} style={isOpen ? { background: BLUE } : undefined}>
                        {i + 1}
                      </span>
                      <button type="button" aria-expanded={isOpen} onClick={() => toggleOpen(b.id)} className={`min-w-0 flex-1 text-left ${b.hidden ? "opacity-55" : ""}`}>
                        <span className="flex min-w-0 items-center gap-2">
                          {isOpen && (
                            <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: BLUE }}>
                              Editing
                            </span>
                          )}
                          <span className="truncate text-sm font-semibold">{blockTitle(b)}</span>
                        </span>
                        <span className="block truncate text-xs text-fg/55">
                          {BLOCK_TYPES[b.type]?.about}
                          {errs.length ? ` · ${errs.length} to fix` : ""}
                        </span>
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={!b.hidden}
                        aria-label={`${blockTitle(b)}: ${b.hidden ? "hidden" : "shown"}`}
                        onClick={() => update(b.id, { ...b, hidden: b.hidden ? undefined : true })}
                        className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold ${b.hidden ? "border-fg/25 text-fg/60 hover:bg-fg/5" : "border-ok/40 bg-ok/10 text-ok"}`}
                      >
                        <span aria-hidden className={`h-2 w-2 rounded-full ${b.hidden ? "bg-fg/30" : "bg-ok"}`} />
                        {b.hidden ? "Hidden" : "Shown"}
                      </button>
                      <button
                        type="button"
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold ${isOpen ? "text-white" : "text-[#2f7bff] hover:bg-[#2f7bff]/10"}`}
                        style={isOpen ? { background: BLUE } : undefined}
                        aria-expanded={isOpen}
                        onClick={() => toggleOpen(b.id)}
                      >
                        {isOpen ? "Done ✓" : "Edit"}
                      </button>
                    </div>
                    {isOpen && (
                      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 border-t border-fg/10 p-3">
                        {b.hidden && <p className="rounded-md border border-warn/30 bg-warn/10 px-2.5 py-1.5 text-xs text-warn">This block is hidden, so it isn’t on the website or in the preview. Switch it to Shown to see it.</p>}
                        <BlockEditor block={b} n={i + 1} onChange={(nb) => update(b.id, nb)} onActive={onActive} flashId={flashId} errors={errs} fieldErrors={fieldErrorsOf(i)} palette={project.palette} tab={tab} onTab={setTab} websiteFocus={websiteFocus} onWebsiteFocus={onWebsiteFocus} />
                        <div className="flex flex-wrap items-center gap-3 border-t border-fg/10 pt-2 text-xs">
                          <button type="button" className="font-semibold text-fg/70 hover:text-fg" disabled={i === 0} onClick={() => set(arrayMove(blocks, i, i - 1))}>
                            ↑ Move up
                          </button>
                          <button type="button" className="font-semibold text-fg/70 hover:text-fg" disabled={i === blocks.length - 1} onClick={() => set(arrayMove(blocks, i, i + 1))}>
                            ↓ Move down
                          </button>
                          <button type="button" className="font-semibold text-fg/70 hover:text-fg" onClick={() => duplicate(b)}>
                            Duplicate
                          </button>
                          <button type="button" className="font-semibold text-accent" onClick={() => setAddAfter(addAfter === b.id ? null : b.id)}>
                            + Add a block after this
                          </button>
                          <button type="button" className="ml-auto font-semibold text-bad/80 hover:text-bad" onClick={() => setConfirmDel(b.id)}>
                            Delete…
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  {addAfter === b.id && <AddBlockMenu blocks={blocks} fixedAfter={b.id} onInsert={insert} onClose={() => setAddAfter(null)} />}
                </div>
              )}
            </SortableItem>
          );
        })}
      </SortableList>

      <AddBlockMenu blocks={blocks} onInsert={insert} />

      <div className="grid gap-2 rounded-lg border border-fg/15 bg-white p-3">
        <p className="text-sm font-bold">Start the page again from a template</p>
        <p className="text-xs text-fg/55">Replaces every block on this page with the template’s blocks (you can undo it, and nothing is saved until you save).</p>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Template" className={`${inputCls} w-auto`} value={template} onChange={(e) => setTemplate(e.target.value)}>
            <option value="">Choose a template…</option>
            <option value="standard">The standard case study</option>
            {PAGE_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <button type="button" className={secondaryBtn} disabled={!template} onClick={() => setConfirmTemplate(true)}>
            Use this template
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={!!confirmDel}
        title="Delete this block?"
        body="It is removed from the page. Its pictures and videos stay in the media library, and you can undo this until you save."
        confirmLabel="Delete block"
        danger
        onConfirm={() => {
          if (confirmDel) set(blocks.filter((b) => b.id !== confirmDel));
          if (confirmDel === selected) onSelect(null);
          setConfirmDel(null);
        }}
        onCancel={() => setConfirmDel(null)}
      />
      <ConfirmDialog
        open={confirmTemplate}
        title="Replace the whole page?"
        body="Every block on this page is replaced by the template's empty blocks. Undo brings the old page back; nothing changes on the website until you save."
        confirmLabel="Replace the page"
        danger
        onConfirm={() => {
          if (template) set(templatePage(template, project).blocks);
          onSelect(null);
          setConfirmTemplate(false);
          setTemplate("");
        }}
        onCancel={() => setConfirmTemplate(false)}
      />
    </div>
  );
}
