import { redirect } from "next/navigation";

/** LAB ONLY — the index opens direction A; the A/B/C/D switch is on every prototype. */
export default function Page() {
  redirect("/lab/website-showcase/a");
}
