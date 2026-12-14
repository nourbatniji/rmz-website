"use client";

import type { CollaborationsContent } from "@/content/collab-types";
import type { ContactContent, FooterContent } from "@/content/closing-types";
import { Collaborations } from "@/components/home/collaborations/Collaborations";
import { ContactReveal } from "@/components/home/contact/ContactReveal";
import { ClosingCover } from "./ClosingCover";
import { FooterUnfold } from "./FooterUnfold";

/**
 * The homepage's closing block in one client module: collaborations logos + contact form (the cover) over the unfolding footer. Same markup as
 * composing them in HomePage; it exists so the whole block is ONE code-split chunk (components/home/lazy), loaded only as the visitor approaches.
 * It takes plain content (not elements), so nothing of the block is referenced from the page's server code.
 */
export function ClosingBlock({ collaborations, contact, footer }: { collaborations: CollaborationsContent; contact: ContactContent; footer: FooterContent }) {
  return (
    <FooterUnfold
      cover={<ClosingCover logos={<Collaborations content={collaborations} anchorId={null} />} form={<ContactReveal content={contact} anchorId={null} />} />}
      coverAnchor="collaborations"
      formAnchor="contact"
      content={footer}
    />
  );
}
