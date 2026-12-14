import { Suspense } from "react";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { getHomepageContent } from "@/lib/content/homepage";

/**
 * Public site shell: fixed header over every public page.
 * The content read sits inside <Suspense>. A database failure no longer falls back to the built-in copy here:
 * src/lib/content/store.ts retries the read once, then throws, so a build stops instead of saving pages without their data.
 * With no DATABASE_URL configured, the built-in copy is used.
 */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <SiteShell>{children}</SiteShell>
    </Suspense>
  );
}

async function SiteShell({ children }: { children: React.ReactNode }) {
  const { site } = await getHomepageContent();
  return (
    <>
      <SiteHeader brand={site.brand} nav={site.nav} />
      {children}
    </>
  );
}
