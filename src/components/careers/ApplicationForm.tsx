"use client";

import { upload } from "@vercel/blob/client";
import Link from "next/link";
import { useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import type { CareersStep } from "@/content/careers-types";

/** The role being applied for (null = open application). */
export type ApplyJob = { id: string; title: string; meta: string };

type Values = {
  name: string;
  email: string;
  phone: string;
  city: string;
  portfolio: string;
  other: string;
  note: string;
  discipline: string;
  pref: string;
  start: string;
  consent: boolean;
  keep: boolean;
  /** Honeypot: hidden from people, filled by bots. */
  website: string;
};
type TextKey = "name" | "email" | "phone" | "city" | "portfolio" | "other" | "note" | "website";
type ChoiceKey = "discipline" | "pref" | "start";
type Key = keyof Values | "file";
type Errors = Partial<Record<Key, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BYTES = 20 * 1024 * 1024;
const NOTE_MAX = 800;
const DISCIPLINES = ["Design", "Motion & Film", "Photography", "Copy & Content", "Strategy", "Client Services", "Development", "Something else"];
const PREFS = ["Full-time", "Freelance", "Internship"];
const STARTS = ["Immediately", "In 2 weeks", "In a month", "Later"];
/** Field order, to move focus to the first problem. */
const ORDER: Key[] = ["name", "email", "city", "discipline", "portfolio", "file", "note", "consent"];
const EMPTY: Values = { name: "", email: "", phone: "", city: "", portfolio: "", other: "", note: "", discipline: "", pref: "", start: "", consent: false, keep: false, website: "" };
const pad = (n: number) => String(n).padStart(2, "0");

function check(open: boolean, v: Values, file: File | null): Errors {
  const e: Errors = {};
  if (!v.name.trim()) e.name = "Please add your full name.";
  if (!EMAIL.test(v.email.trim())) e.email = "Please add a valid email address.";
  if (!v.city.trim()) e.city = "Where are you based?";
  const link = v.portfolio.trim();
  if (!link && !file) e.portfolio = "Add a portfolio link or attach a PDF.";
  else if (link && !/^\S+\.\S+$/.test(link)) e.portfolio = "That link does not look right.";
  if (open && !v.discipline) e.discipline = "Choose what you do.";
  if (open && !v.note.trim()) e.note = "Tell us a little about yourself.";
  if (!v.consent) e.consent = "Please confirm so we can review it.";
  return e;
}

/**
 * The application form: for a role (`job`) or an open application (job = null). Fields as on the homepage contact form. A PDF goes
 * straight from the browser to Blob storage (/api/careers/upload decides type and size), then the application is posted to /api/careers
 * and lands in the dashboard's Messages. After sending, the form is replaced by a thank-you screen with the hiring steps.
 * `embedded`: the open application placed on /careers itself (no role listed): no page wrapper or back link, its own heading and text,
 * and the hiring steps beside the form.
 */
export type EmbeddedIntro = { label: string; headingLead: string; headingEmphasis: string; body: string };

export function ApplicationForm({ job, email, process, embedded }: { job: ApplyJob | null; email: string; process: CareersStep[]; embedded?: EmbeddedIntro }) {
  const open = !job;
  const [v, setV] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [status, setStatus] = useState<"idle" | "uploading" | "sending" | "sent">("idle");
  const [fail, setFail] = useState("");
  const [sentTo, setSentTo] = useState({ name: "", email: "" });

  const clear = (...keys: Key[]) =>
    setErrors((p) => {
      if (!keys.some((k) => k in p)) return p;
      const n = { ...p };
      for (const k of keys) delete n[k];
      return n;
    });
  const set = <K extends keyof Values>(k: K, value: Values[K]) => {
    setV((p) => ({ ...p, [k]: value }));
    clear(k);
  };
  const text = (k: TextKey) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, k === "note" ? e.target.value.slice(0, NOTE_MAX) : e.target.value);

  function takeFile(f: File | null | undefined) {
    if (!f) return;
    if (!(f.type === "application/pdf" || /\.pdf$/i.test(f.name))) {
      setErrors((p) => ({ ...p, file: "Please attach a PDF." }));
      return;
    }
    if (f.size > MAX_BYTES) {
      setErrors((p) => ({ ...p, file: "That file is over 20 MB. Send a link instead." }));
      return;
    }
    setFile(f);
    clear("file", "portfolio");
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status !== "idle") return;
    const found = check(open, v, file);
    setErrors(found);
    setFail("");
    const first = ORDER.find((k) => found[k]);
    if (first) {
      document.getElementById(`cr-${first}`)?.focus();
      return;
    }
    let fileUrl = "";
    if (file) {
      setStatus("uploading");
      const base = file.name.replace(/\.pdf$/i, "").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 80) || "portfolio";
      try {
        const blob = await upload(`applications/${base}.pdf`, file, {
          access: "public",
          handleUploadUrl: "/api/careers/upload",
          contentType: "application/pdf",
        });
        fileUrl = blob.url;
      } catch {
        setStatus("idle");
        setFail("Your file could not be uploaded. Try again, or remove it and send a link instead.");
        return;
      }
    }
    setStatus("sending");
    try {
      const res = await fetch("/api/careers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...v, kind: open ? "open" : "apply", job: job?.id ?? "", fileUrl, fileName: file?.name ?? "" }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || "");
      setSentTo({ name: v.name.trim().split(/\s+/)[0], email: v.email.trim() });
      setStatus("sent");
      if (embedded) document.getElementById("open-applications")?.scrollIntoView({ block: "start" });
      else window.scrollTo(0, 0);
    } catch (err) {
      setStatus("idle");
      setFail(err instanceof Error && err.message ? err.message : `Could not send right now. Please email ${email} instead.`);
    }
  }

  if (status === "sent") {
    const Heading = embedded ? "h2" : "h1";
    const thanks = (
        <section className="cr-sent">
          <div className="cr-st">
            <p className="cr-k">Received</p>
            <Heading className="t-display cr-h1s" tabIndex={-1} ref={(el: HTMLHeadingElement | null) => el?.focus()}>
              Thank you, <span className="t-italic">{sentTo.name}.</span>
            </Heading>
            <p className="cr-lead">
              {open ? "Your introduction is with the team." : `Your application for ${job.title} is with the team.`} We will reply to {sentTo.email}.
            </p>
            <div className="cr-cta">
              {embedded ? (
                <Link className="cr-btn" href="/work">
                  See our work <i aria-hidden="true">→</i>
                </Link>
              ) : (
                <>
                  <Link className="cr-btn" href="/careers">
                    Back to careers <i aria-hidden="true">→</i>
                  </Link>
                  <Link className="cr-tl" href="/work">
                    See our work
                  </Link>
                </>
              )}
            </div>
          </div>
          {process.length > 0 && (
            <ol className="cr-steps">
              {process.map((p, i) => (
                <li key={i}>
                  <b>{pad(i + 1)}</b>
                  <strong>{p.title}</strong>
                  {p.body && <span>{p.body}</span>}
                </li>
              ))}
            </ol>
          )}
        </section>
    );
    return embedded ? thanks : <main className="cr">{thanks}</main>;
  }

  const busy = status !== "idle";
  const hasErrors = Object.keys(errors).length > 0;
  const bad = (k: Key) => (errors[k] ? "1" : undefined);
  const describedBy = (k: Key) => (errors[k] ? `cr-${k}-e` : undefined);
  const error = (k: Key) => (
    <span className="cr-e" id={`cr-${k}-e`}>
      {errors[k] ?? ""}
    </span>
  );
  const input = (k: TextKey, label: string, o: { type?: string; optional?: boolean; placeholder?: string; full?: boolean; auto?: string } = {}) => (
    <label className={`cr-f${o.full ? " cr-full" : ""}`} data-bad={bad(k)}>
      <span className="cr-fll">
        {label}
        {o.optional && <em>Optional</em>}
      </span>
      <span className="cr-line">
        <input
          id={`cr-${k}`}
          className="cr-in"
          type={o.type ?? "text"}
          name={k}
          value={v[k]}
          onChange={text(k)}
          placeholder={o.placeholder}
          autoComplete={o.auto}
          aria-invalid={errors[k] ? true : undefined}
          aria-describedby={describedBy(k)}
        />
      </span>
      {error(k)}
    </label>
  );
  const choices = (k: ChoiceKey, label: string, list: string[], optional = false) => (
    <div className="cr-f cr-full" data-bad={bad(k)}>
      <span className="cr-fll" id={`cr-${k}-l`}>
        {label}
        {optional && <em>Optional</em>}
      </span>
      <div className="cr-opts" role="group" id={`cr-${k}`} tabIndex={-1} aria-labelledby={`cr-${k}-l`} aria-describedby={describedBy(k)}>
        {list.map((x) => (
          <button key={x} type="button" className="cr-chip" aria-pressed={v[k] === x} onClick={() => set(k, v[k] === x ? "" : x)}>
            {x}
          </button>
        ))}
      </div>
      {error(k)}
    </div>
  );
  const statusLine =
    busy ? "" : hasErrors ? "Please check the fields marked in orange." : "We reply to every application within ten working days.";

  const grid = (
      <div className="cr-g cr-fg">
        {embedded ? (
          <div className="cr-fl">
            {embedded.label && <p className="cr-k">{embedded.label}</p>}
            <h2 id="cr-oa-title" className="t-display cr-h1f">
              {embedded.headingLead}
              {embedded.headingEmphasis && <> <span className="t-italic">{embedded.headingEmphasis}</span></>}
            </h2>
            {embedded.body && <p className="cr-p">{embedded.body}</p>}
            {process.length > 0 && (
              <div className="cr-how">
                <p className="cr-lb">How we review</p>
                <ol className="cr-send">
                  {process.map((p, i) => (
                    <li key={i}>
                      <b>{pad(i + 1)}</b>
                      <span>
                        <strong>{p.title}.</strong> {p.body}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        ) : (
        <div className="cr-fl">
          <p className="cr-k">{open ? "Open application" : "Application"}</p>
          <h1 className="t-display cr-h1f">
            {open ? "Introduce" : "Tell us about"} <span className="t-italic">yourself.</span>
          </h1>
          <p className="cr-p">
            {open
              ? "No vacancy needed. Tell us who you are and what you do. We keep every introduction on file and come back to it when the right project or role opens up."
              : "It takes about five minutes. A link to your work matters more than a long CV."}
          </p>
          {job && (
            <div className="cr-rb">
              <span className="cr-lb">Applying for</span>
              <b>{job.title}</b>
              <span>{job.meta}</span>
            </div>
          )}
        </div>
        )}

        <form className="cr-fr" noValidate onSubmit={submit} aria-label={open ? "Open application" : `Application for ${job.title}`}>
          <fieldset className="cr-fs">
            <legend className="cr-lg">
              <b>01</b>About you
            </legend>
            <div className="cr-fgrid">
              {input("name", "Full name", { auto: "name", placeholder: "Your name" })}
              {input("email", "Email", { type: "email", auto: "email", placeholder: "you@email.com" })}
              {input("phone", "Phone", { type: "tel", auto: "tel", optional: true, placeholder: "+20" })}
              {input("city", "City and country", { auto: "address-level2", placeholder: "Cairo, Egypt" })}
            </div>
          </fieldset>

          {open && (
            <fieldset className="cr-fs">
              <legend className="cr-lg">
                <b>02</b>What you do
              </legend>
              <div className="cr-fgrid">
                {choices("discipline", "Discipline", DISCIPLINES)}
                {choices("pref", "How you would like to work", PREFS, true)}
              </div>
            </fieldset>
          )}

          <fieldset className="cr-fs">
            <legend className="cr-lg">
              <b>{open ? "03" : "02"}</b>Your work
            </legend>
            <div className="cr-fgrid">
              {input("portfolio", "Portfolio link", { type: "url", auto: "url", full: true, placeholder: "behance.net/yourname" })}
              {input("other", "Other link", { type: "url", full: true, optional: true, placeholder: "LinkedIn, Instagram or Vimeo" })}
              <div className="cr-f cr-full" data-bad={bad("file")}>
                <span className="cr-fll" id="cr-file-l">
                  CV or portfolio PDF<em>Optional if you added a link</em>
                </span>
                <label
                  className={`cr-file${file ? " has-file" : ""}${drag ? " is-drag" : ""}`}
                  onDragOver={(e: DragEvent<HTMLLabelElement>) => {
                    e.preventDefault();
                    setDrag(true);
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e: DragEvent<HTMLLabelElement>) => {
                    e.preventDefault();
                    setDrag(false);
                    takeFile(e.dataTransfer.files?.[0]);
                  }}
                >
                  <input
                    id="cr-file"
                    className="cr-sr"
                    type="file"
                    accept="application/pdf,.pdf"
                    aria-labelledby="cr-file-l"
                    aria-describedby={describedBy("file")}
                    onChange={(e) => {
                      takeFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <span className="cr-tl">{file ? "Replace" : "Attach PDF"}</span>
                  <small>{file ? `${file.name} · ${(file.size / 1048576).toFixed(1)} MB` : "Or drop it here. PDF, up to 20 MB."}</small>
                </label>
                {file && (
                  <button type="button" className="cr-back" style={{ alignSelf: "flex-start" }} onClick={() => setFile(null)}>
                    Remove file
                  </button>
                )}
                {error("file")}
              </div>
            </div>
          </fieldset>

          <fieldset className="cr-fs">
            <legend className="cr-lg">
              <b>{open ? "04" : "03"}</b>
              {open ? "About you, in your words" : "A short note"}
            </legend>
            <div className="cr-fgrid">
              <label className="cr-f cr-full" data-bad={bad("note")}>
                <span className="cr-fll">
                  {open ? "Introduce yourself" : "Why this role, and why RMZ?"}
                  {!open && <em>Optional</em>}
                </span>
                <span className="cr-line">
                  <textarea
                    id="cr-note"
                    className="cr-in"
                    name="note"
                    rows={5}
                    value={v.note}
                    onChange={text("note")}
                    placeholder={open ? "What you do, what you are proud of, what you want to work on next." : "A few lines are enough."}
                    aria-invalid={errors.note ? true : undefined}
                    aria-describedby={describedBy("note")}
                  />
                </span>
                <span className="cr-help">
                  {error("note")}
                  <span>
                    {v.note.length} / {NOTE_MAX}
                  </span>
                </span>
              </label>
              {!open && choices("start", "When could you start?", STARTS, true)}
            </div>
          </fieldset>

          <div className="cr-chks">
            <label className="cr-chk" data-bad={bad("consent")}>
              <input id="cr-consent" type="checkbox" checked={v.consent} onChange={(e) => set("consent", e.target.checked)} aria-describedby={describedBy("consent")} />
              <span>{open ? "I agree that RMZ may keep my details on file for 12 months to contact me about future work." : "I agree that RMZ may store my details to review this application."}</span>
            </label>
            {error("consent")}
            {!open && (
              <label className="cr-chk">
                <input type="checkbox" checked={v.keep} onChange={(e) => set("keep", e.target.checked)} />
                <span>Keep my details on file for future roles for 12 months.</span>
              </label>
            )}
          </div>

          <input className="cr-hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={v.website} onChange={text("website")} />

          <div className="cr-sub">
            <button type="submit" className="cr-btn" disabled={busy}>
              {busy ? "Sending…" : open ? "Send introduction" : "Send application"} <i aria-hidden="true">→</i>
            </button>
            <span className="cr-help" role="status">
              {statusLine}
            </span>
          </div>
          {fail && (
            <p className="cr-e" role="alert">
              {fail}
            </p>
          )}
        </form>
      </div>
  );

  if (embedded) return grid;
  return (
    <main className="cr cr-form">
      <Link className="cr-back" href={open ? "/careers" : `/careers/${job.id}`}>
        <span aria-hidden="true">← </span>
        {open ? "Back to careers" : "Back to the role"}
      </Link>
      {grid}
    </main>
  );
}
