"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createProject, type CreateState } from "@/lib/admin/project-actions";
import { PAGE_TEMPLATES } from "@/lib/work-templates";
import { inputCls } from "./form/FormFields";
import { primaryBtn, secondaryBtn } from "./ui";

/** "+ Add Project" button and the small dialog it opens. */
export function NewProjectDialog({ categories, defaultOpen, projects = [] }: { categories: { value: string; label: string }[]; defaultOpen?: boolean; /** Existing projects whose layout can be copied. */ projects?: { id: string; name: string }[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState<CreateState, FormData>(createProject, {});
  const [category, setCategory] = useState(categories[0]?.value ?? "brand");
  const [start, setStart] = useState("");
  const template = PAGE_TEMPLATES.find((t) => `template:${t.id}` === start);
  const startHelp = template
    ? `${template.about} Every block can be moved, resized or hidden afterwards.`
    : start.startsWith("copy:")
      ? "The same blocks in the same order and sizes, without that project's pictures, videos or words."
      : "The usual case study: title, facts, main picture, brief, idea, execution… credits. Every block can be changed afterwards.";
  useEffect(() => {
    if (defaultOpen && ref.current && !ref.current.open) ref.current.showModal();
  }, [defaultOpen]);
  return (
    <>
      <button type="button" className={primaryBtn} onClick={() => ref.current?.showModal()}>
        + Add Project
      </button>
      <dialog ref={ref} className="m-auto w-[min(480px,92vw)] rounded-xl border border-fg/15 bg-white p-0 text-fg shadow-xl backdrop:bg-black/40">
        <form action={action} className="grid gap-4 p-5">
          <h2 className="text-lg font-bold">Add a project</h2>
          <p className="-mt-2 text-sm text-fg/60">It starts as a draft, so nothing appears on the website until you publish it.</p>
          <label className="grid gap-1.5 text-[13px] font-semibold">
            Project name
            <input name="name" required maxLength={120} className={inputCls} placeholder="Arid" />
          </label>
          <label className="grid gap-1.5 text-[13px] font-semibold">
            Start from
            <select
              name="start"
              className={inputCls}
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                const t = PAGE_TEMPLATES.find((x) => `template:${x.id}` === e.target.value);
                if (t) setCategory(t.category);
              }}
            >
              <option value="">The standard page</option>
              <optgroup label="Templates">
                {PAGE_TEMPLATES.map((t) => (
                  <option key={t.id} value={`template:${t.id}`}>
                    {t.label}
                  </option>
                ))}
              </optgroup>
              {projects.length > 0 && (
                <optgroup label="Copy the layout of">
                  {projects.map((p) => (
                    <option key={p.id} value={`copy:${p.id}`}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <span className="text-xs font-normal text-fg/55">{startHelp}</span>
          </label>
          <label className="grid gap-1.5 text-[13px] font-semibold">
            Category
            <select name="category" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <details className="text-sm">
            <summary className="cursor-pointer text-fg/60">Choose the web address yourself (optional)</summary>
            <label className="mt-2 grid gap-1.5 text-[13px] font-semibold">
              Web address
              <input name="slug" className={inputCls} placeholder="arid" />
            </label>
          </details>
          {state.error && (
            <p role="alert" className="text-sm font-medium text-bad">
              {state.error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className={secondaryBtn} onClick={() => ref.current?.close()}>
              Cancel
            </button>
            <button type="submit" disabled={pending} className={primaryBtn}>
              {pending ? "Creating…" : "Create draft"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
