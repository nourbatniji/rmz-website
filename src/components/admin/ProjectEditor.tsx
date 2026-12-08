"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { deleteProject, saveProject } from "@/lib/admin/project-actions";
import { EditorBar } from "./EditorBar";
import type { PageBlock, ProjectPage } from "@/content/work-types";
import { newBlockId } from "@/lib/work-blocks";
import { legacyPage } from "@/lib/work-page";
import { FieldShell, Fields, inputCls } from "./form/FormFields";
import { PROJECT_CATEGORIES, PROJECT_FIELDS } from "./form/section-specs";
import { PageBuilder } from "./PageBuilder";
import { toPreviewProject } from "./project-preview";
import { ProjectLivePane, type BlockAction } from "./ProjectLivePane";
import { arrayMove } from "./SortableList";
import { stableStringify, type Errors, type Obj } from "./form/spec";
import { card, ConfirmDialog, menuItem, MoreMenu, primaryBtn, secondaryBtn, type Tone } from "./ui";
import { UndoRedo } from "./UndoRedo";
import { useHistory } from "./useHistory";
import { useUnsavedGuard } from "./useUnsavedGuard";

type Initial = { name: string; slug: string; category: string; status: "draft" | "published"; body: Obj };
type Props = { id: string; initial: Initial; updatedAt: string };

/** Project details: what the archive cards and the page's title and facts read. Everything else on the page lives in its blocks. */
const DETAIL_FIELDS = ["discipline", "client", "services", "year", "about", "image", "coverFocus", "nextImage", "palette", "copyStatus"]
  .map((name) => PROJECT_FIELDS.find((f) => "name" in f && (f as { name: string }).name === name))
  .filter((f): f is NonNullable<typeof f> => !!f)
  .map((f) => {
    const name = (f as { name: string }).name;
    if (name === "image") return { ...f, label: "Cover picture", help: "Shown on the All Work page, on the homepage's Selected work card and on the next-project card (unless a next-project picture is set below). The pictures on the page itself are set in its blocks." } as typeof f;
    if (name === "about") return { ...f, label: "Summary", help: "Shown on the archive card, and beside the title unless the Title block has its own." } as typeof f;
    if (name === "palette") return { ...f, help: "Used by the Logo panel's swatches." } as typeof f;
    return f;
  });

/** A project saved before the page was made of blocks opens with the equivalent blocks, so every part of it can be edited. Nothing is written until you save. */
function withPage(v: Initial): Initial {
  const page = v.body.page as { v?: unknown; blocks?: unknown } | undefined;
  if (page && page.v === 2 && Array.isArray(page.blocks)) return v;
  return { ...v, body: { ...v.body, page: legacyPage(toPreviewProject(v)) } };
}


function Section({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className={`${card} min-w-0 p-5`}>
      <h2 className="flex items-center gap-2 text-base font-bold">
        <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full bg-fg/8 text-xs">{n}</span>
        {title}
      </h2>
      {hint && <p className="mt-1 text-sm text-fg/55">{hint}</p>}
      <div className="mt-4 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">{children}</div>
    </section>
  );
}

export function ProjectEditor({ id, initial: loaded, updatedAt }: Props) {
  const [initial] = useState(() => withPage(loaded));
  const [saved, setSaved] = useState(() => stableStringify(initial));
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [flash, setFlash] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const hist = useHistory<Initial>(initial, () => {
    setFlash(false);
    setMessage((m) => (m?.tone === "error" ? null : m));
  });
  const v = hist.value;
  const dirty = useMemo(() => stableStringify(v) !== saved, [v, saved]);
  /** The version of this project we last saw in the database; a clash with another editor is caught on save. */
  const [version, setVersion] = useState(updatedAt);
  const [liveSlug, setLiveSlug] = useState(initial.slug);
  /** The picture the pointer or focus is on (outlined in the preview) and the one just jumped to from the preview (briefly ringed). */
  const [activeSlot, setActiveSlot] = useState<string | null>(null);
  const [flashSlot, setFlashSlot] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (flashTimer.current && clearTimeout(flashTimer.current)), []);
  const jumpToSlot = (id: string) => {
    setFlashSlot(id);
    // Its block opens first (PageBuilder), then the page scrolls to it.
    setTimeout(() => document.getElementById(`slot-${id}`)?.scrollIntoView({ block: id.includes(".") ? "center" : "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 150);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashSlot(null), 1800);
  };
  useUnsavedGuard(dirty);
  const preview = useMemo(() => toPreviewProject(v), [v]);

  /** The block being edited: framed in blue in the preview and the only one open in the list. `from` says where it was picked (the preview follows a pick made in the list). */
  const [sel, setSel] = useState<{ id: string | null; from: "page" | "list"; seq: number }>({ id: null, from: "list", seq: 0 });
  /** Website block: the stage ("<section id>:<desktop|tablet|mobile|compare>") opened for inspection in the preview. */
  const [websiteFocus, setWebsiteFocus] = useState<string | null>(null);
  const select = (id: string | null, from: "page" | "list" = "list") => setSel((s) => ({ id, from, seq: s.seq + 1 }));
  const reveal = (id: string) => setTimeout(() => document.getElementById(`slot-${id}`)?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 80);
  /** A click on the page in the preview: edit that block, and if it was a picture, go to its uploader. */
  const pickOnPage = (id: string) => {
    select(id.split(".")[0], "page");
    jumpToSlot(id);
  };
  /** The blue bar on the edited block in the preview. */
  const blockAction = (id: string, action: BlockAction) => {
    const blocks = (v.body.page as ProjectPage | undefined)?.blocks ?? [];
    const i = blocks.findIndex((b) => b.id === id);
    if (action === "done" || i < 0) return select(null);
    const setBlocks = (next: PageBlock[]) => edit({ ...v, body: { ...v.body, page: { v: 2, blocks: next } } });
    if (action === "up" && i > 0) setBlocks(arrayMove(blocks, i, i - 1));
    if (action === "down" && i < blocks.length - 1) setBlocks(arrayMove(blocks, i, i + 1));
    if (action === "up" || action === "down") reveal(id);
    if (action === "dup") {
      const copy = { ...structuredClone(blocks[i]), id: newBlockId(blocks.map((b) => b.id)) };
      setBlocks([...blocks.slice(0, i + 1), copy, ...blocks.slice(i + 1)]);
      select(copy.id);
      reveal(copy.id);
    }
    if (action === "hide") {
      setBlocks(blocks.map((b) => (b.id === id ? { ...b, hidden: true } : b)));
      select(null);
    }
  };

  const edit = (next: Initial) => {
    hist.set(next);
    setFlash(false);
    if (message?.tone === "error") setMessage(null);
  };

  const save = (status: Initial["status"] = v.status) =>
    start(async () => {
      setMessage(null);
      const next = { ...v, status };
      const sent = stableStringify(next);
      const r = await saveProject(id, next, version);
      if (r.ok) {
        if (next.status !== v.status) hist.reset(next); // publishing or unpublishing is a real change: undo doesn't reach back across it
        setErrors({});
        setVersion(r.updatedAt);
        setSaved(sent);
        setLiveSlug(next.slug);
        setFlash(true);
        setMessage({ tone: "ok", text: status === "published" ? "Saved. This project is live on the website." : "Saved as a draft. It isn't shown on the website." });
      } else {
        setErrors(r.fieldErrors ?? {});
        setMessage({ tone: "error", text: r.error });
      }
    });

  const pill: { tone: Tone; text: string } = pending
    ? { tone: "busy", text: "Saving…" }
    : message?.tone === "error"
      ? { tone: "bad", text: "Error" }
      : dirty
        ? { tone: "warn", text: "Unsaved changes" }
        : flash
          ? { tone: "ok", text: "Saved" }
          : v.status === "published"
            ? { tone: "ok", text: "Published" }
            : { tone: "warn", text: "Draft" };

  return (
    <div>
      <EditorBar backHref="/admin/work" backLabel="All projects" title={v.name || "Project"} pill={pill} savedAt={version} message={message}>
        <UndoRedo canUndo={hist.canUndo} canRedo={hist.canRedo} onUndo={hist.undo} onRedo={hist.redo} disabled={pending} />
        {v.status === "published" ? (
          <>
            <a href={`/work/${liveSlug}`} target="_blank" rel="noreferrer" className={secondaryBtn}>
              View on site ↗
            </a>
            <button type="button" className={primaryBtn} onClick={() => save()} disabled={pending || !dirty}>
              Save Changes
            </button>
          </>
        ) : (
          <>
            <button type="button" className={secondaryBtn} onClick={() => save()} disabled={pending || !dirty}>
              Save Draft
            </button>
            <button type="button" className={primaryBtn} onClick={() => save("published")} disabled={pending}>
              Publish Project
            </button>
          </>
        )}
        <MoreMenu>
          {v.status === "published" && (
            <button type="button" className={menuItem} disabled={pending} onClick={() => save("draft")}>
              Unpublish (hide from website)
            </button>
          )}
          <button type="button" className={`${menuItem} text-bad`} disabled={pending} onClick={() => setConfirmDelete(true)}>
            Delete this project…
          </button>
        </MoreMenu>
      </EditorBar>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5 overflow-x-clip">
        <Section n={1} title="Project details" hint="Used by the work archive card, the next-project card, and the Title and Facts blocks ({client}, {year}…).">
          <FieldShell label="Project name" error={errors._name} htmlFor="p-name">
            <input id="p-name" className={inputCls} value={v.name} onChange={(e) => edit({ ...v, name: e.target.value })} />
          </FieldShell>
          <FieldShell label="Category" help="Sorts the project in the archive filters." error={errors._category} htmlFor="p-cat">
            <select id="p-cat" className={inputCls} value={v.category} onChange={(e) => edit({ ...v, category: e.target.value })}>
              {PROJECT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </FieldShell>
          <FieldShell label="Web address" help={`The project page is /work/${v.slug || "…"}. Changing it breaks links that were already shared.`} error={errors._slug} htmlFor="p-slug">
            <input id="p-slug" className={inputCls} value={v.slug} onChange={(e) => edit({ ...v, slug: e.target.value })} />
          </FieldShell>
          <Fields fields={DETAIL_FIELDS} value={v.body} onChange={(body) => edit({ ...v, body })} path="" errors={errors} />
        </Section>

        <Section n={2} title="Page" hint="The whole page, top to bottom, as blocks. Edit one block at a time: it is framed in blue here and in the preview.">
          <PageBuilder body={v.body} onBody={(body) => edit({ ...v, body })} project={preview} errors={errors} onActive={setActiveSlot} flashId={flashSlot} selected={sel.id} onSelect={(id) => select(id)} websiteFocus={websiteFocus} onWebsiteFocus={setWebsiteFocus} />
        </Section>

        <Section n={3} title="Visibility and publishing">
          <FieldShell label="Who can see this project?" help="Draft projects never appear on the website. Published projects appear in the work archive and on their own page." error={errors._status} htmlFor="p-status">
            <select id="p-status" className={inputCls} value={v.status} onChange={(e) => edit({ ...v, status: e.target.value as Initial["status"] })}>
              <option value="draft">Draft: hidden from the website</option>
              <option value="published">Published: visible to everyone</option>
            </select>
          </FieldShell>
          <p className="text-xs text-fg/55">Changes to a published project go live as soon as you save. The preview beside the form shows your changes before you save.</p>
        </Section>
      </div>
      <section aria-label="Live preview" className="hidden min-w-0 xl:sticky xl:top-36 xl:z-10 xl:block xl:self-start">
        <ProjectLivePane project={preview} highlight={activeSlot} selected={sel.id} follow={sel.from === "list"} selectKey={sel.seq} onSlotClick={pickOnPage} onAction={blockAction} websiteFocus={websiteFocus} draftId={id} />
      </section>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete “${v.name}”?`}
        body="The project and its page are removed from the website. This can't be undone. Its images stay in the media library."
        confirmLabel="Delete project"
        danger
        onConfirm={() => {
          setConfirmDelete(false);
          start(() => deleteProject(id));
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
