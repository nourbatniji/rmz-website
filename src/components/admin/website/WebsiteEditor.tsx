"use client";

import { useId, useState } from "react";
import {
  DEFAULT_VISIT_LABEL,
  DEVICE_LABEL,
  DEVICES,
  hasShot,
  MOTION_LIMITS,
  newSection,
  planSequence,
  resolveSettings,
  safeWebsiteUrl,
  SECTION_LIMIT,
  sectionDevices,
  stageKey,
  WEBSITE_DEFAULTS,
  websiteWarnings,
  WIDTH_LIMITS,
  type Device,
  type WebsitePresentation,
  type WebsiteSection,
  type WebsiteSettings,
  type WebsiteShot,
} from "@/content/website-presentation";
import { btnCls, FieldShell, iconBtnCls, inputCls } from "../form/FormFields";
import type { Errors } from "../form/spec";
import { arrayMove, SortableItem, SortableList } from "../SortableList";
import { ConfirmDialog } from "../ui";
import { ShotField } from "./ShotField";

type Props = {
  /** The website block's presentation data (address, label, sections, settings). */
  website: WebsitePresentation;
  onChange: (next: WebsitePresentation) => void;
  /** Field errors keyed "url", "sections.0.name"… (the page builder also lists a block's save errors above its editor). */
  errors?: Errors;
  focus: string | null;
  onFocus: (key: string | null) => void;
  /** content = address, button and sections (the block's Content tab); settings = viewports and motion (its Size and layout tab). */
  part: "content" | "settings";
};

const asWebsite = (v: unknown): WebsitePresentation => {
  const w = (v && typeof v === "object" ? v : {}) as Partial<WebsitePresentation>;
  return { ...w, sections: Array.isArray(w.sections) ? w.sections : [] };
};

/** Editor for the "Website — Viewport Machine" block: address, sections with their screenshots (Content), and the presentation settings (Size and layout). */
export function WebsiteEditor({ website: value, onChange, errors = {}, focus, onFocus, part }: Props) {
  const uid = useId();
  const website = asWebsite(value);
  /** Resolved (bounded) settings drive the warnings and stage list; the panel edits the raw values so typing is never fought. */
  const settings = resolveSettings(website.settings);
  const raw = website.settings;
  const editable: WebsiteSettings = {
    tablet: raw?.tablet ?? WEBSITE_DEFAULTS.tablet,
    comparison: raw?.comparison ?? WEBSITE_DEFAULTS.comparison,
    widths: { ...WEBSITE_DEFAULTS.widths, ...raw?.widths },
    motion: {
      transitionSvh: raw?.motion?.transitionSvh ?? WEBSITE_DEFAULTS.motion.transitionSvh,
      holdSvh: raw?.motion?.holdSvh ?? WEBSITE_DEFAULTS.motion.holdSvh,
      smoothingMs: raw?.motion?.smoothingMs ?? WEBSITE_DEFAULTS.motion.smoothingMs,
    },
  };
  const sections = website.sections;
  const [open, setOpen] = useState<string | null>(null);
  const [removing, setRemoving] = useState<WebsiteSection | null>(null);
  const [resetting, setResetting] = useState(false);

  const setWebsite = (next: WebsitePresentation) => onChange(next);
  const setSections = (next: WebsiteSection[]) => setWebsite({ ...website, sections: next });
  const setSection = (i: number, next: WebsiteSection) => setSections(sections.map((s, k) => (k === i ? next : s)));
  const setSettings = (next: WebsiteSettings) => setWebsite({ ...website, settings: next });

  const openSection = (s: WebsiteSection | null) => {
    setOpen(s?.id ?? null);
    if (!s) return onFocus(null);
    const first = sectionDevices(s, settings)[0];
    onFocus(first ? stageKey(s.id, first) : null);
  };
  const add = () => {
    const s = newSection(sections.length + 1);
    setSections([...sections, s]);
    setOpen(s.id);
    onFocus(null);
  };
  const duplicate = (i: number) => {
    const src = sections[i];
    const copy: WebsiteSection = { ...structuredClone(src), id: newSection(0).id, name: `${src.name} (copy)`.slice(0, 80) };
    setSections([...sections.slice(0, i + 1), copy, ...sections.slice(i + 1)]);
    setOpen(copy.id);
  };
  const remove = (s: WebsiteSection) => {
    setSections(sections.filter((x) => x.id !== s.id));
    if (open === s.id) openSection(null);
    setRemoving(null);
  };

  const warnings = websiteWarnings(website, settings);
  const urlOk = safeWebsiteUrl(website.url);
  const sectionErr = errors.sections;

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
      {part === "content" && (
      <>
      {/* ── The website ── */}
      <div className="grid gap-4 sm:grid-cols-2">
        <FieldShell label="Website address" help="The Visit website button appears only for a valid http(s) address. Nothing is captured from the site automatically." error={errors.url} htmlFor={`${uid}-url`}>
          <input id={`${uid}-url`} type="url" inputMode="url" className={inputCls} placeholder="https://client-site.com" value={website.url ?? ""} onChange={(e) => setWebsite({ ...website, url: e.target.value })} />
          {website.url?.trim() ? <p className={`text-xs font-medium ${urlOk ? "text-ok" : "text-warn"}`}>{urlOk ? `Button links to ${urlOk}` : "Not a valid address yet: the button stays hidden."}</p> : null}
        </FieldShell>
        <FieldShell label="Button label" help={`Empty = “${DEFAULT_VISIT_LABEL}”.`} error={errors.visitLabel} htmlFor={`${uid}-label`}>
          <input id={`${uid}-label`} className={inputCls} maxLength={40} placeholder={DEFAULT_VISIT_LABEL} value={website.visitLabel ?? ""} onChange={(e) => setWebsite({ ...website, visitLabel: e.target.value })} />
        </FieldShell>
      </div>

      {warnings.length > 0 && (
        <div className="rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-xs text-warn" role="status">
          <p className="font-semibold">What the page will leave out</p>
          <ul className="mt-1 list-disc pl-4">
            {warnings.map((w, i) => (
              <li key={i}>{w.text}</li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Sections ── */}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-bold">Website sections</h3>
          <span className="text-xs text-fg/50">{sections.length} · shown in this order, each through its own viewports</span>
          <button type="button" className={`${btnCls} ml-auto`} onClick={add} disabled={sections.length >= SECTION_LIMIT}>
            + Add section
          </button>
        </div>
        {sectionErr && <p className="text-xs font-medium text-bad">{sectionErr}</p>}
        {!sections.length && <p className="rounded-lg border border-dashed border-fg/20 px-3 py-6 text-center text-sm text-fg/55">No sections yet. Add one, then give it desktop, tablet and mobile screenshots.</p>}
        <SortableList ids={sections.map((s) => s.id)} onReorder={(a, b) => setSections(arrayMove(sections, a, b))}>
          <ol className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
            {sections.map((s, i) => (
              <SortableItem key={s.id} id={s.id} label={s.name}>
                {(r) => (
                  <li ref={r.setNodeRef as React.Ref<HTMLLIElement>} style={r.style} className={`min-w-0 rounded-xl border bg-white ${open === s.id ? "border-accent/50 shadow-sm" : "border-fg/12"} ${r.dragging ? "shadow-lg" : ""}`}>
                    <SectionCard
                      s={s}
                      n={i + 1}
                      handle={r.handle}
                      open={open === s.id}
                      settings={settings}
                      errors={errors}
                      path={`sections.${i}`}
                      focus={focus}
                      onToggle={() => openSection(open === s.id ? null : s)}
                      onChange={(next) => setSection(i, next)}
                      onDuplicate={() => duplicate(i)}
                      onRemove={() => setRemoving(s)}
                      onFocus={onFocus}
                      canDuplicate={sections.length < SECTION_LIMIT}
                    />
                  </li>
                )}
              </SortableItem>
            ))}
          </ol>
        </SortableList>
      </div>

      </>
      )}

      {/* ── Presentation settings ── */}
      {part === "settings" && <SettingsPanel stageCount={planSequence(website, settings).steps.length} settings={editable} usingDefaults={!website.settings} errors={errors} onChange={setSettings} onReset={() => setResetting(true)} />}

      <ConfirmDialog
        open={!!removing}
        title={`Remove “${removing?.name ?? ""}”?`}
        body="The section and its screenshot choices are removed from this project. The image files stay in the media library. You can undo this until you save."
        confirmLabel="Remove section"
        danger
        onConfirm={() => removing && remove(removing)}
        onCancel={() => setRemoving(null)}
      />
      <ConfirmDialog
        open={resetting}
        title="Reset presentation settings?"
        body="Tablet stage, comparison, viewport widths and motion go back to the approved defaults. Sections, screenshots, the address and all project content stay as they are."
        confirmLabel="Reset settings"
        onConfirm={() => {
          const next = { ...website };
          delete next.settings;
          setWebsite(next);
          setResetting(false);
        }}
        onCancel={() => setResetting(false)}
      />
    </div>
  );
}

function SectionCard({ s, n, handle, open, settings, errors, path, focus, onToggle, onChange, onDuplicate, onRemove, onFocus, canDuplicate }: { s: WebsiteSection; n: number; handle: React.ReactNode; open: boolean; settings: WebsiteSettings; errors: Errors; path: string; focus: string | null; onToggle: () => void; onChange: (s: WebsiteSection) => void; onDuplicate: () => void; onRemove: () => void; onFocus: (k: string | null) => void; canDuplicate: boolean }) {
  const uid = useId();
  const shots = s.shots ?? {};
  const devices = sectionDevices(s, settings);
  const hasError = Object.keys(errors).some((k) => k.startsWith(`${path}.`));
  const setShot = (d: Device, v: WebsiteShot | null) => onChange({ ...s, shots: { ...shots, [d]: v } });
  const stages: (Device | "compare")[] = [...devices, ...(settings.comparison && devices.length >= 2 ? (["compare"] as const) : [])];

  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-center gap-2 p-2">
        {handle}
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={`${uid}-body`} className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-fg/5">
          <span className="w-6 shrink-0 text-xs font-bold tabular-nums text-fg/45">{String(n).padStart(2, "0")}</span>
          <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${s.hidden ? "text-fg/40 line-through" : ""}`}>{s.name || "Untitled section"}</span>
          {hasError && <span className="rounded bg-bad/10 px-1.5 py-0.5 text-[11px] font-semibold text-bad">Needs attention</span>}
          <span className="flex gap-1" aria-label="Screenshots">
            {DEVICES.map((d) => (
              <span key={d} title={`${DEVICE_LABEL[d]}: ${hasShot(shots[d]) ? "added" : "missing"}`} className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${hasShot(shots[d]) ? (d === "tablet" && !settings.tablet ? "bg-fg/8 text-fg/45" : "bg-ok/12 text-ok") : "bg-fg/6 text-fg/35"}`}>
                {DEVICE_LABEL[d][0]}
              </span>
            ))}
          </span>
          <span aria-hidden className="text-fg/40">{open ? "▴" : "▾"}</span>
        </button>
        <button type="button" role="switch" aria-checked={!s.hidden} aria-label={`${s.name}: ${s.hidden ? "hidden" : "shown"}`} onClick={() => onChange({ ...s, hidden: !s.hidden })} className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold ${s.hidden ? "border-fg/25 text-fg/60 hover:bg-fg/5" : "border-ok/40 bg-ok/10 text-ok"}`}>
          <span aria-hidden className={`h-2 w-2 rounded-full ${s.hidden ? "bg-fg/30" : "bg-ok"}`} />
          {s.hidden ? "Hidden" : "Shown"}
        </button>
        <button type="button" className={iconBtnCls} title="Duplicate section" aria-label={`Duplicate ${s.name}`} onClick={onDuplicate} disabled={!canDuplicate}>
          ⧉
        </button>
        <button type="button" className={`${iconBtnCls} text-bad`} title="Remove section" aria-label={`Remove ${s.name}`} onClick={onRemove}>
          ✕
        </button>
      </div>
      {open && (
        <div id={`${uid}-body`} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 border-t border-fg/10 p-3">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <FieldShell label="Section name" error={errors[`${path}.name`]} htmlFor={`${uid}-name`}>
              <input id={`${uid}-name`} className={inputCls} maxLength={80} value={s.name} onChange={(e) => onChange({ ...s, name: e.target.value })} />
            </FieldShell>
            <FieldShell label="Annotation (optional)" help={`${(s.note ?? "").length}/240 · one short line shown under the frame.`} error={errors[`${path}.note`]} htmlFor={`${uid}-note`}>
              <textarea id={`${uid}-note`} rows={2} className={inputCls} maxLength={240} value={s.note ?? ""} onChange={(e) => onChange({ ...s, note: e.target.value })} />
            </FieldShell>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-fg/70">Inspect in the preview:</span>
            {stages.length ? (
              stages.map((st) => {
                const k = stageKey(s.id, st);
                return (
                  <button key={st} type="button" aria-pressed={focus === k} onClick={() => onFocus(focus === k ? null : k)} className={`rounded-full border px-2.5 py-1 ${focus === k ? "border-accent bg-accent text-white" : "border-fg/25 hover:border-fg/60"}`}>
                    {st === "compare" ? "Side by side" : DEVICE_LABEL[st]}
                  </button>
                );
              })
            ) : (
              <span className="text-fg/50">add a screenshot first</span>
            )}
            {s.hidden && <span className="text-warn">This section is hidden, so the page and preview leave it out.</span>}
          </div>
          {DEVICES.map((d) => (
            <div key={d} className="grid gap-1">
              {d === "tablet" && !settings.tablet && <p className="text-xs text-fg/55">The tablet stage is switched off in Presentation settings, so this screenshot is kept but not shown.</p>}
              <ShotField device={d} value={(shots[d] as WebsiteShot | null | undefined) ?? null} onChange={(v) => setShot(d, v)} errors={errors} path={`${path}.shots.${d}`} width={settings.widths[d]} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Toggle({ label, help, checked, onChange }: { label: string; help: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-fg/12 p-3">
      <input id={id} type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--color-accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block text-xs text-fg/55">{help}</span>
      </span>
    </label>
  );
}

function SettingsPanel({ stageCount, settings, usingDefaults, errors, onChange, onReset }: { stageCount: number; settings: WebsiteSettings; usingDefaults: boolean; errors: Errors; onChange: (s: WebsiteSettings) => void; onReset: () => void }) {
  const uid = useId();
  const m = settings.motion;
  const setMotion = (k: keyof WebsiteSettings["motion"], v: number) => onChange({ ...settings, motion: { ...m, [k]: v } });
  const widthErr = errors["settings.widths"] ?? DEVICES.map((d) => errors[`settings.widths.${d}`]).find(Boolean);
  const ordered = settings.widths.desktop > settings.widths.tablet && settings.widths.tablet > settings.widths.mobile;
  const motion: { k: keyof WebsiteSettings["motion"]; label: string; unit: string; help: string }[] = [
    { k: "transitionSvh", label: "Transition distance", unit: "% of screen height", help: "How much scrolling each transition takes (the turn to tablet, the narrowing to mobile, the move to side by side, the next section). More = a slower change." },
    { k: "holdSvh", label: "Inspection hold", unit: "% of screen height", help: "How much scrolling each settled stage stays perfectly still, so the screen can be read." },
    { k: "smoothingMs", label: "Transition smoothing", unit: "ms", help: "Only softens how the drawing follows the scroll; it does not change the distances above. 0 = locked to the scroll (approved)." },
  ];
  return (
    <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-2xl border border-fg/10 bg-fg/[0.025] p-3" aria-labelledby={`${uid}-h`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={`${uid}-h`} className="text-sm font-bold">
          Presentation settings
        </h3>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${usingDefaults ? "bg-ok/10 text-ok" : "bg-fg/8 text-fg/60"}`}>{usingDefaults ? "Approved defaults" : "Customised"}</span>
        <button type="button" className={`${btnCls} ml-auto`} onClick={onReset} disabled={usingDefaults}>
          Reset to approved defaults
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Toggle label="Tablet stage" help="Turn the desktop into the tablet layout when a section has a tablet screenshot." checked={settings.tablet} onChange={(v) => onChange({ ...settings, tablet: v })} />
        <Toggle label="Final comparison" help="End each section with its screenshots side by side (needs at least two)." checked={settings.comparison} onChange={(v) => onChange({ ...settings, comparison: v })} />
      </div>
      <div className="grid gap-2">
        <p className="text-xs font-semibold text-fg/70">Viewport widths (px): shown on the ruler and used for the true relative widths</p>
        <div className="grid grid-cols-3 gap-2">
          {DEVICES.map((d) => (
            <label key={d} className="grid gap-1 text-xs">
              <span className="text-fg/60">
                {DEVICE_LABEL[d]} ({WIDTH_LIMITS[d][0]}–{WIDTH_LIMITS[d][1]})
              </span>
              <input type="number" className={inputCls} min={WIDTH_LIMITS[d][0]} max={WIDTH_LIMITS[d][1]} step={1} value={Number.isFinite(settings.widths[d]) ? settings.widths[d] : ""} onChange={(e) => onChange({ ...settings, widths: { ...settings.widths, [d]: e.target.valueAsNumber } })} />
            </label>
          ))}
        </div>
        {(widthErr || !ordered) && <p className="text-xs font-medium text-bad">{widthErr ?? "Desktop must be wider than tablet, and tablet wider than mobile."}</p>}
        <p className="text-[11px] text-fg/45">Defaults {WEBSITE_DEFAULTS.widths.desktop} / {WEBSITE_DEFAULTS.widths.tablet} / {WEBSITE_DEFAULTS.widths.mobile}. Each frame keeps its viewport shape (1440×900, 834×1194, 390×844 proportions).</p>
      </div>
      <div className="grid gap-3">
        {motion.map(({ k, label, unit, help }) => {
          const [lo, hi] = MOTION_LIMITS[k];
          const err = errors[`settings.motion.${k}`];
          return (
            <div key={k} className="grid gap-1">
              <div className="flex items-baseline gap-2 text-xs">
                <label htmlFor={`${uid}-${k}`} className="font-semibold text-fg/80">
                  {label}
                </label>
                <span className="ml-auto tabular-nums text-fg/60">
                  {m[k]} {unit}
                </span>
              </div>
              <input id={`${uid}-${k}`} type="range" min={lo} max={hi} step={k === "smoothingMs" ? 20 : 1} value={m[k]} onChange={(e) => setMotion(k, Number(e.target.value))} />
              <p className="text-[11px] text-fg/50">
                {help} Range {lo}–{hi}; approved {WEBSITE_DEFAULTS.motion[k]}.
              </p>
              {err && <p className="text-xs font-medium text-bad">{err}</p>}
            </div>
          );
        })}
        {stageCount > 1 && Number.isFinite(m.transitionSvh) && Number.isFinite(m.holdSvh) && (
          <p className="rounded-md bg-fg/[0.05] px-2.5 py-1.5 text-[11px] text-fg/60">
            This presentation: {stageCount} stages, {stageCount - 1} transitions → about {((stageCount - 1) * (m.transitionSvh + m.holdSvh) / 100 + 1).toFixed(1)} screens of scrolling ({stageCount - 1} × {m.transitionSvh}% moving, each stage still for {m.holdSvh}%).
          </p>
        )}
      </div>
    </section>
  );
}
