import { getCareersContent, listedJobs } from "@/lib/content/careers";
import { clientKey, tooMany } from "@/lib/careers-limit";
import { db } from "@/lib/db";

/**
 * Public endpoint for the Careers forms (a role's application or an open application). Each one is stored as a ContactMessage, so it
 * shows up in the dashboard's Messages next to the contact-form enquiries, headed "Job application · <role>" or "Open application · <discipline>".
 * `website` is a honeypot. A file, when sent, was uploaded to Blob first (/api/careers/upload); only its Blob address is accepted here.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BLOB_FILE = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/applications\/[A-Za-z0-9._-]+\.pdf$/i;
const clip = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** A web address typed by a person ("behance.net/name") as a full https:// link, or "" when it is not one. */
function webLink(v: unknown): string {
  const s = clip(v, 300);
  if (!s) return "";
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.toString() : "";
  } catch {
    return "";
  }
}

const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(request: Request): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return bad("Invalid request.");
  }
  if (clip(body.website, 200)) return Response.json({ ok: true }); // honeypot: pretend success

  const open = body.kind === "open";
  const name = clip(body.name, 120);
  const email = clip(body.email, 200);
  const city = clip(body.city, 120);
  const phone = clip(body.phone, 40);
  const portfolio = webLink(body.portfolio);
  const other = webLink(body.other);
  const fileUrl = BLOB_FILE.test(clip(body.fileUrl, 400)) ? clip(body.fileUrl, 400) : "";
  const fileName = clip(body.fileName, 160).replace(/[\r\n]+/g, " ");
  const note = clip(body.note, 800);
  const start = clip(body.start, 40);
  const pref = clip(body.pref, 40);
  const discipline = clip(body.discipline, 60);

  if (!name || !EMAIL.test(email)) return bad("Please add your name and a valid email.");
  if (!city) return bad("Please tell us where you are based.");
  if (!portfolio && !fileUrl) return bad("Please add a link to your work or attach a PDF.");
  if (body.consent !== true) return bad("Please confirm that we may store your details.");

  let heading: string;
  if (open) {
    if (!discipline) return bad("Please choose what you do.");
    if (!note) return bad("Please tell us a little about yourself.");
    heading = `Open application · ${discipline}`;
  } else {
    const id = clip(body.job, 80);
    const job = listedJobs(await getCareersContent()).find((j) => j.id === id);
    if (!job) return bad("This role is no longer open. You can still send an open application.");
    heading = `Job application · ${job.title} (/careers/${job.id})`;
  }

  const lines = [
    heading,
    "",
    `Based in: ${city}`,
    phone && `Phone: ${phone}`,
    portfolio && `Portfolio: ${portfolio}`,
    other && `Other link: ${other}`,
    fileUrl && `File: ${fileName || "attachment.pdf"} — ${fileUrl}`,
    pref && `Would like to work: ${pref}`,
    start && `Can start: ${start}`,
    !open && `Keep on file for future roles: ${body.keep === true ? "yes" : "no"}`,
    note && `\n${note}`,
  ].filter((l): l is string => typeof l === "string");

  // counted only once an application is complete, so a visitor fixing a field is never blocked
  if (tooMany(`apply:${clientKey(request)}`, 5, 10 * 60_000)) return bad("Too many applications from here. Please try again in a few minutes.", 429);

  try {
    await db.contactMessage.create({ data: { name, email, message: lines.join("\n") } });
  } catch {
    return bad("Could not send right now. Please email us instead.", 500);
  }
  return Response.json({ ok: true });
}
