/** Content contract for the Careers pages (/careers, /careers/[slug], the application forms). Edited in the dashboard: Website → Careers page. */

/** One vacancy. `id` is its address: /careers/<id>. */
export type CareersJob = {
  id: string;
  /** Off = kept in the dashboard but not listed, and its page answers 404. */
  visible: boolean;
  title: string;
  /** Free text, e.g. "Design". The filter boxes on /careers are made from the disciplines in use. */
  discipline: string;
  location: string;
  /** Employment type, e.g. Full-time, Freelance, Internship. */
  type: string;
  /** e.g. On-site, Hybrid, Remote. */
  workplace: string;
  /** Shown as written, e.g. "2 Dec 2026". */
  posted: string;
  summary: string;
  role: string;
  responsibilities: string[];
  requirements: string[];
  niceToHave: string[];
};

export type CareersStep = { title: string; body: string };

export type CareersNoRoles = {
  /** Replaces the introduction at the top. */
  intro: string;
  /** The "Open positions" section (one line where the list would be). false = removed from the page; missing = shown. */
  showStatus?: boolean;
  /** Its line. */
  status: string;
  /** The open-application block, which then carries the form itself. */
  label: string;
  headingLead: string;
  headingEmphasis: string;
  body: string;
};

export type CareersContent = {
  /** Small red line above the heading. */
  label: string;
  headingLead: string;
  headingEmphasis: string;
  intro: string;
  positionsHeading: string;
  jobs: CareersJob[];
  /** The page when no role is listed: a different introduction, one line where the list would be, and the open-application form on the page itself. Missing (saved before it existed) = the built-in words. */
  noRoles?: CareersNoRoles;
  open: {
    label: string;
    headingLead: string;
    headingEmphasis: string;
    body: string;
    checklist: string[];
    button: string;
  };
  /** Shared by every job page. */
  offer: string[];
  /** "How we hire": job pages and the thank-you screen. */
  process: CareersStep[];
  /** "or write to …" next to the buttons, and "Questions?" on job pages. */
  email: string;
};
