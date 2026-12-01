/** The public origin, used for canonical URLs, the sitemap and structured data. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
).replace(/\/$/, "");

/** Pages worth indexing. User decks are private-ish and expire, so they stay out. */
export const PUBLIC_PATHS = ["/", "/deck/example", "/about"] as const;
