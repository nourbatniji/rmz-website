import { FooterUnfold } from "@/components/home/footer/FooterUnfold";
import type { CareersJob } from "@/content/careers-types";
import { getCareersContent } from "@/lib/content/careers";
import { getFooterContent } from "@/lib/content/closing";
import { ApplicationForm } from "./ApplicationForm";
import "./careers.css";

/** /careers/[id]/apply (a role) and /careers/apply (open application, job = null): the form + the shared footer. */
export async function ApplyPage({ job }: { job: CareersJob | null }) {
  const [content, footer] = await Promise.all([getCareersContent(), getFooterContent()]);
  return (
    <>
      <ApplicationForm
        job={job ? { id: job.id, title: job.title, meta: [job.location, job.type, job.workplace].filter(Boolean).join(" · ") } : null}
        email={content.email}
        process={content.process}
      />
      <FooterUnfold solo content={footer} />
    </>
  );
}
