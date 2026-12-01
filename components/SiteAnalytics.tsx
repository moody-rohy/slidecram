"use client";

import { Analytics } from "@vercel/analytics/next";

/**
 * Vercel Web Analytics: anonymous, cookie-free page-view counts.
 * The URL hash is stripped before sending, so private "#edit=…" links never
 * leave the browser.
 */
export function SiteAnalytics() {
  return <Analytics beforeSend={(event) => ({ ...event, url: event.url.split("#")[0] })} />;
}
