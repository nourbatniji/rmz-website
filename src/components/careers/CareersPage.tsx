import Link from "next/link";
import { FooterUnfold } from "@/components/home/footer/FooterUnfold";
import { getFooterContent } from "@/lib/content/closing";
import { getCareersContent, listedJobs, noRolesOf } from "@/lib/content/careers";
import { ApplicationForm } from "./ApplicationForm";
import { OpenPositions } from "./OpenPositions";
import "./careers.css";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The Careers page body + the shared footer, for /careers and its dashboard preview (`draft` = the admin preview: words, roles and the
 * footer are read from the drafts).
 * With listed roles: the heading and introduction, Open positions, then "Not on the list?" pointing to the open application.
 * With none: a different introduction, one line where the list would be, and the open-application form right on the page.
 */
export async function CareersPage({ draft = false }: { draft?: boolean }) {
  const [c, footer] = await Promise.all([getCareersContent({ draft }), getFooterContent({ draft })]);
  const jobs = listedJobs(c);
  const none = jobs.length === 0;
  const nr = noRolesOf(c);
  const strip = nr.showStatus !== false && nr.status.trim() !== "";
  return (
    <>
      <main className="cr">
        <section className="cr-top" aria-labelledby="cr-title">
          {c.label && <p className="cr-k">{c.label}</p>}
          <div className="cr-g">
            <h1 id="cr-title" className="t-display cr-h1">
              {c.headingLead}
              {c.headingEmphasis && <> <span className="t-italic">{c.headingEmphasis}</span></>}
              {!none && (
                <sup className="cr-n">
                  <span className="cr-sr">, </span>
                  {pad(jobs.length)}
                  <span className="cr-sr"> open {jobs.length === 1 ? "role" : "roles"}</span>
                </sup>
              )}
            </h1>
            <div className="cr-intro">
              {(none ? nr.intro : c.intro) && <p className="cr-p">{none ? nr.intro : c.intro}</p>}
              <div className="cr-cta">
                {none ? (
                  <a className="cr-tl" href="#open-applications">
                    {nr.label || "Open application"} <span aria-hidden="true">↓</span>
                  </a>
                ) : (
                  <>
                    <a className="cr-tl" href="#positions">
                      {c.positionsHeading} <span aria-hidden="true">↓</span>
                    </a>
                    <a className="cr-tl" href="#open-applications">
                      {c.open.label || "Open applications"} <span aria-hidden="true">↓</span>
                    </a>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {none ? (
          <>
            {strip && (
              <section className="cr-g cr-none" id="positions" aria-labelledby="cr-none-title">
                <h2 id="cr-none-title" className="cr-lb">
                  {c.positionsHeading}
                </h2>
                <p className="cr-none-t">{nr.status}</p>
                <span className="cr-none-n" aria-hidden="true">
                  00
                </span>
              </section>
            )}
            <section className={`cr-embed${strip ? "" : " cr-embed-first"}`} id="open-applications" aria-labelledby="cr-oa-title">
              <ApplicationForm
                job={null}
                email={c.email}
                process={c.process}
                embedded={{ label: nr.label, headingLead: nr.headingLead, headingEmphasis: nr.headingEmphasis, body: nr.body }}
              />
            </section>
          </>
        ) : (
          <>
            <OpenPositions heading={c.positionsHeading} jobs={jobs.map((j) => ({ id: j.id, title: j.title, discipline: j.discipline, location: j.location, type: j.type }))} />

            <section className="cr-oa" id="open-applications" aria-labelledby="cr-oa-title">
              <div className="cr-g">
                <div className="cr-oa-l">
                  {c.open.label && <p className="cr-k">{c.open.label}</p>}
                  <h2 id="cr-oa-title" className="t-display cr-h2b">
                    {c.open.headingLead}
                    {c.open.headingEmphasis && <> <span className="t-italic">{c.open.headingEmphasis}</span></>}
                  </h2>
                </div>
                <div className="cr-oa-r">
                  {c.open.body && <p className="cr-lead">{c.open.body}</p>}
                  {c.open.checklist.length > 0 && (
                    <ol className="cr-send">
                      {c.open.checklist.map((t, i) => (
                        <li key={i}>
                          <b>{pad(i + 1)}</b>
                          <span>{t}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  <div className="cr-cta">
                    <Link className="cr-btn" href="/careers/apply">
                      {c.open.button} <i aria-hidden="true">→</i>
                    </Link>
                    <a className="cr-mail" href={`mailto:${c.email}`}>
                      or write to {c.email}
                    </a>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
      <FooterUnfold solo content={footer} />
    </>
  );
}
