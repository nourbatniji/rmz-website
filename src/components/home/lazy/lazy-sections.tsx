"use client";

import dynamic from "next/dynamic";

/**
 * Code-split homepage sections (next/dynamic): each one's JavaScript is a separate chunk, requested only when its LazySection activates (or at idle
 * time after load). The server still renders them in full.
 *
 * For the split to hold, the homepage's server code must not import these section components directly anywhere (not even for the dashboard's
 * one-section preview): a direct import puts the component's code back into the page's start-up chunks. HomePage uses only the Lazy* exports below.
 */
const loaders = {
  corridor: () => import("@/components/home/corridor/ShowreelCorridor").then((m) => m.ShowreelCorridor),
  statement: () => import("@/components/home/statement/StatementRotator").then((m) => m.StatementRotator),
  about: () => import("@/components/home/about/AboutScrubber").then((m) => m.AboutScrubber),
  services: () => import("@/components/lens-orbit/OrbitServices").then((m) => m.OrbitServices),
  minds: () => import("@/components/home/minds/Minds").then((m) => m.Minds),
  work: () => import("@/components/work/red-line/RedLineWork").then((m) => m.RedLineWork),
  closing: () => import("@/components/home/footer/ClosingBlock").then((m) => m.ClosingBlock),
  // dashboard one-section previews only (never on the public homepage)
  collaborations: () => import("@/components/home/collaborations/Collaborations").then((m) => m.Collaborations),
  contact: () => import("@/components/home/contact/ContactReveal").then((m) => m.ContactReveal),
} as const;

export type LazyName = keyof typeof loaders;

/** Fetches a section's code (once; later calls reuse it). Resolves when it is loaded, or failed (the section then loads it again when it renders). */
const loading = new Map<LazyName, Promise<unknown>>();
export function preloadSection(name: LazyName): Promise<unknown> {
  let p = loading.get(name);
  if (!p) {
    p = loaders[name]().catch(() => undefined);
    loading.set(name, p);
  }
  return p;
}

export const LazyCorridor = dynamic(loaders.corridor);
export const LazyStatement = dynamic(loaders.statement);
export const LazyAbout = dynamic(loaders.about);
export const LazyOrbit = dynamic(loaders.services);
export const LazyMinds = dynamic(loaders.minds);
export const LazyRedLine = dynamic(loaders.work);
export const LazyClosing = dynamic(loaders.closing);
export const LazyCollaborations = dynamic(loaders.collaborations);
export const LazyContact = dynamic(loaders.contact);
