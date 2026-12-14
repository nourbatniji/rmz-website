import Link from "next/link";
import { FooterUnfold } from "@/components/home/footer/FooterUnfold";
import type { CareersContent, CareersJob } from "@/content/careers-types";
import { getFooterContent } from "@/lib/content/closing";
import { CopyLink } from "./CopyLink";
import "./careers.css";

const pad = (n: number) => String(n).padStart(2, "0");

function Lines({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <section className="cr-g cr-sec">
      <h2 className="cr-lb">{title}</h2>
      <ul className="cr-sc cr-ul">
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </section>
  );
}

/** One role's page (/careers/[id]): title and summary with Apply + Copy link, the facts strip, the role in rows, a closing Apply band, other roles. */
export async function JobPage({ content, job, others }: { content: CareersContent; job: CareersJob; others: CareersJob[] }) {
  const footer = await getFooterContent();
  const apply = `/careers/${job.id}/apply`;
  const facts = [
    ["Location", job.location],
    ["Employment", job.type],
    ["Workplace", job.workplace],
    ["Posted", job.posted],
  ].filter(([, v]) => v);
  return (
    <>
      <main className="cr cr-job">
        <Link className="cr-back" href="/careers">
          <span aria-hidden="true">← </span>All positions
        </Link>
        <div className="cr-g cr-jh">
          <div className="cr-jt">
            <p className="cr-k">{job.discipline}</p>
            <h1 className="t-display cr-h1j">{job.title}</h1>
            {job.summary && <p className="cr-lead">{job.summary}</p>}
          </div>
          <div className="cr-ja">
            <Link className="cr-btn" href={apply}>
              Apply for this role <i aria-hidden="true">→</i>
            </Link>
            <CopyLink path={`/careers/${job.id}`} />
          </div>
        </div>
        {facts.length > 0 && (
          <dl className="cr-facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt className="cr-lb">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="cr-secs">
          {job.role && (
            <section className="cr-g cr-sec">
              <h2 className="cr-lb">The role</h2>
              <div className="cr-sc">
                <p className="cr-pl">{job.role}</p>
              </div>
            </section>
          )}
          <Lines title="What you will do" items={job.responsibilities} />
          <Lines title="What you will bring" items={job.requirements} />
          <Lines title="Nice to have" items={job.niceToHave} />
          <Lines title="What we offer" items={content.offer} />
          {content.process.length > 0 && (
            <section className="cr-g cr-sec">
              <h2 className="cr-lb">How we hire</h2>
              <ol className="cr-scw cr-steps">
                {content.process.map((p, i) => (
                  <li key={i}>
                    <b>{pad(i + 1)}</b>
                    <strong>{p.title}</strong>
                    {p.body && <span>{p.body}</span>}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
        <div className="cr-band">
          <div>
            <h2 className="t-display">
              Ready to <span className="t-italic">apply?</span>
            </h2>
            <p>{[job.title, job.location, job.type].filter(Boolean).join(" · ")}</p>
          </div>
          <Link className="cr-btn" href={apply}>
            Apply for this role <i aria-hidden="true">→</i>
          </Link>
        </div>
        {others.length > 0 && (
          <section className="cr-more" aria-labelledby="cr-more-title">
            <h2 id="cr-more-title" className="cr-lb">
              Other open positions
            </h2>
            <div className="cr-g">
              {others.map((o) => (
                <Link key={o.id} className="cr-mi" href={`/careers/${o.id}`}>
                  <b>{o.title}</b>
                  <span>{[o.location, o.type].filter(Boolean).join(" · ")}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
        <div className="cr-mbar">
          <Link className="cr-btn" href={apply}>
            Apply for this role <i aria-hidden="true">→</i>
          </Link>
        </div>
      </main>
      <FooterUnfold solo content={footer} />
    </>
  );
}
