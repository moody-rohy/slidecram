import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // The API is not content. User decks are NOT blocked here on purpose: they carry a
        // noindex meta tag instead, which crawlers can only see if they may fetch the page,
        // and link-preview bots (some respect robots.txt) still need their OG images.
        disallow: "/api/",
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
