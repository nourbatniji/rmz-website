"use client";

import { createContext, useContext, useId, useState } from "react";
import { arrayMove, SortableItem, SortableList } from "../SortableList";
import { btnCls, FieldShell, iconBtnCls, inputCls } from "./FormFields";

/** A project the dashboard can offer for a selection (Website → Selected work). */
export type ProjectOption = { id: string; name: string; category: string; status: "draft" | "published"; cover: string | null };

/** The project list for selection fields, provided by the section editor (loaded by the section page). */
export const ProjectOptionsContext = createContext<ProjectOption[] | null>(null);

function Thumb({ src }: { src: string | null }) {
  return (
    <span aria-hidden className="flex h-8 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-fg/10 bg-ink/90">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" /> : <span className="text-[9px] text-cream/50">none</span>}
    </span>
  );
}

/**
 * Homepage Selected work: which published projects it shows, in order, saved as project ids (stable when a project is renamed or moved).
 * Not chosen yet (null) = the first `defaultCount` published projects, shown here read-only. An explicitly empty list stays empty.
 * A chosen project that was later deleted or unpublished stays listed here, marked, and is skipped on the website.
 */
export function ProjectSelectionField({ label, help, error, value, onChange, max, defaultCount }: { label: string; help?: string; error?: string; value: unknown; onChange: (v: string[] | null) => void; max: number; defaultCount: number }) {
  const options = useContext(ProjectOptionsContext) ?? [];
  const id = useId();
  const [adding, setAdding] = useState("");
  const published = options.filter((o) => o.status === "published");
  const byId = new Map(options.map((o) => [o.id, o]));
  const chosen = Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : null;

  if (chosen === null) {
    const auto = published.slice(0, defaultCount);
    return (
      <FieldShell label={label} help={help} error={error}>
        <div className="grid gap-3 rounded-lg border border-fg/15 bg-white p-3">
          <p className="text-sm text-fg/75">
            <span className="font-semibold text-fg">Automatic.</span> The homepage shows the first {defaultCount} published projects, in the order of the Projects list.
          </p>
          {auto.length > 0 ? (
            <ol className="grid gap-1.5">
              {auto.map((o, i) => (
                <li key={o.id} className="flex items-center gap-2 text-sm">
                  <span className="w-5 text-right text-xs tabular-nums text-fg/45">{i + 1}</span>
                  <Thumb src={o.cover} />
                  <span className="min-w-0 truncate font-medium">{o.name}</span>
                  <span className="ml-auto shrink-0 text-xs text-fg/50">{o.category}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-fg/55">No project is published yet.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnCls} onClick={() => onChange(auto.map((o) => o.id))} disabled={published.length === 0}>
              Choose and reorder projects
            </button>
            <button type="button" className={btnCls} onClick={() => onChange([])}>
              Show no projects
            </button>
          </div>
        </div>
      </FieldShell>
    );
  }

  const addable = published.filter((o) => !chosen.includes(o.id));
  const move = (from: number, to: number) => onChange(arrayMove(chosen, from, to));
  const add = () => {
    if (!adding || chosen.includes(adding) || chosen.length >= max) return;
    onChange([...chosen, adding]);
    setAdding("");
  };

  return (
    <FieldShell label={label} help={help} error={error} htmlFor={`${id}-add`}>
      <div className="grid gap-3 rounded-lg border border-fg/15 bg-white p-3">
        <p className="text-sm text-fg/75">
          <span className="font-semibold text-fg">Chosen by hand.</span> {chosen.length === 0 ? "No projects: the section shows its empty state." : `${chosen.length} project${chosen.length === 1 ? "" : "s"}, in this order. Drag or use the arrows to reorder.`}
        </p>
        {chosen.length > 0 && (
          <SortableList ids={chosen} onReorder={move}>
            <ol className="grid gap-1.5">
              {chosen.map((pid, i) => {
                const o = byId.get(pid);
                const note = !o ? "Deleted — skipped on the website" : o.status !== "published" ? "Not published — skipped on the website" : null;
                return (
                  <SortableItem key={pid} id={pid} label={o?.name ?? "Deleted project"}>
                    {({ setNodeRef, style, handle }) => (
                      <li ref={setNodeRef as React.Ref<HTMLLIElement>} style={style} className={`flex items-center gap-2 rounded-md border bg-white px-2 py-1.5 text-sm ${note ? "border-warn/40" : "border-fg/12"}`}>
                        {handle}
                        <span className="w-5 text-right text-xs tabular-nums text-fg/45">{i + 1}</span>
                        <Thumb src={o?.cover ?? null} />
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate font-medium ${note ? "text-fg/55" : ""}`}>{o?.name ?? "Deleted project"}</span>
                          {note ? <span className="block text-xs text-warn">{note}</span> : <span className="block truncate text-xs text-fg/50">{o?.category}</span>}
                        </span>
                        <span className="flex shrink-0 gap-1">
                          <button type="button" className={iconBtnCls} aria-label={`Move ${o?.name ?? "project"} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                            ↑
                          </button>
                          <button type="button" className={iconBtnCls} aria-label={`Move ${o?.name ?? "project"} down`} disabled={i === chosen.length - 1} onClick={() => move(i, i + 1)}>
                            ↓
                          </button>
                          <button type="button" className={iconBtnCls} aria-label={`Remove ${o?.name ?? "project"} from the homepage`} onClick={() => onChange(chosen.filter((x) => x !== pid))}>
                            ✕
                          </button>
                        </span>
                      </li>
                    )}
                  </SortableItem>
                );
              })}
            </ol>
          </SortableList>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <select id={`${id}-add`} aria-label="Add a published project" value={adding} onChange={(e) => setAdding(e.target.value)} className={`${inputCls} w-auto min-w-0 flex-1`} disabled={addable.length === 0 || chosen.length >= max}>
            <option value="">{addable.length === 0 ? "Every published project is chosen" : chosen.length >= max ? `At most ${max} projects` : "Add a published project…"}</option>
            {addable.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} · {o.category}
              </option>
            ))}
          </select>
          <button type="button" className={btnCls} onClick={add} disabled={!adding}>
            + Add
          </button>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-fg/8 pt-3">
          <button type="button" className={btnCls} onClick={() => onChange(null)}>
            Back to automatic (first {defaultCount})
          </button>
          {chosen.length > 0 && (
            <button type="button" className={btnCls} onClick={() => onChange([])}>
              Remove all
            </button>
          )}
        </div>
      </div>
    </FieldShell>
  );
}
