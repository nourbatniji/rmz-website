import type { CareersContent, CareersNoRoles } from "../careers-types";

/**
 * Built-in Careers content (canvas "RMZ — Careers, three layouts", option A "Index"). No roles: the page uses its no-roles layout
 * (the open-application form on the page) until real roles are added and published in the dashboard (Website → Careers page).
 */
/** The page with no listed role (also used when saved content predates this group). */
export const DEFAULT_NO_ROLES: CareersNoRoles = {
  intro: "Rebel Mind Zone is a creative identity house in Cairo. We make brands, campaigns, content and digital work for people who refuse to blend in. There is no open role today, but we are always glad to meet people who make good work.",
  showStatus: true,
  status: "No open roles right now. New roles are posted here first.",
  label: "Open application",
  headingLead: "Introduce",
  headingEmphasis: "yourself.",
  body: "Tell us what you do and show us your work. We read every introduction, keep it on file for a year, and get in touch when a project or a role fits.",
};

export const devCareersContent: CareersContent = {
  label: "Careers · Cairo, Egypt",
  headingLead: "Work",
  headingEmphasis: "with us.",
  intro: "Rebel Mind Zone is a creative identity house in Cairo. We make brands, campaigns, content and digital work for people who refuse to blend in. These are the roles open in the studio right now.",
  positionsHeading: "Open positions",
  jobs: [],
  noRoles: DEFAULT_NO_ROLES,
  open: {
    label: "Open applications",
    headingLead: "Not on",
    headingEmphasis: "the list?",
    body: "We read every introduction. Send us your work and tell us what you do best. When the right project or role comes up, you will be the first to hear.",
    checklist: ["A portfolio link or PDF, up to 20 MB", "A few lines about you and the work you want to do", "How you would like to work: full-time, freelance or internship"],
    button: "Introduce yourself",
  },
  offer: [
    "Work on identity, campaigns, film and digital for brands in Egypt and the region",
    "A small team where your name stays on the work",
    "Direct time with the creative director on every project",
    "A yearly budget for courses, books and tools",
    "Paid annual leave and Egyptian public holidays",
  ],
  process: [
    { title: "Review", body: "We read every application and reply within ten working days." },
    { title: "Conversation", body: "A 30-minute call with the people you would work with." },
    { title: "Studio visit", body: "Walk us through two projects you are proud of." },
    { title: "Offer", body: "A clear written offer, usually within a week." },
  ],
  email: "management@rmz.solutions",
};
