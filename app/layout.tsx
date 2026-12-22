import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter/opsz.css";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { AppShell } from "@/components/AppShell";
import { SITE_URL } from "@/lib/seo/site";

export const metadata: Metadata = {
  title: { default: "SlideCram: lecture slides to flashcards", template: "%s · SlideCram" },
  description: "Upload lecture slides (PDF or PowerPoint) and get exam-ready flashcards, each linked to the slide it came from. Study in the browser or export to Anki, Quizlet or CSV.",
  metadataBase: new URL(SITE_URL),
  applicationName: "SlideCram",
  keywords: ["lecture slides to flashcards", "PDF to flashcards", "PowerPoint to flashcards", "AI flashcard generator", "exam revision", "spaced repetition", "Anki export", "Quizlet export", "study app for university students"],
  authors: [{ name: "Mohamed Dewidar", url: "https://moody-rohy.github.io" }],
  creator: "Mohamed Dewidar",
  category: "education",
  // Set GOOGLE_SITE_VERIFICATION / BING_SITE_VERIFICATION in Vercel to verify ownership in
  // Google Search Console and Bing Webmaster Tools without a code change.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
  openGraph: { title: "SlideCram", description: "Lecture slides in. Flashcards out. Exam-ready cards in about a minute.", siteName: "SlideCram", type: "website", locale: "en_GB" },
  twitter: { card: "summary_large_image" },
  appleWebApp: { capable: true, title: "SlideCram", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

// Set the theme class before paint to avoid a flash of the wrong theme.
const themeScript = `(function(){try{var t=localStorage.getItem('theme');var d=t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d)}catch(e){}})()`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 rounded-md bg-accent px-3 py-2 text-accent-ink">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="mx-auto w-full max-w-5xl border-t border-border px-5 py-6 text-xs text-muted">
          Built by{" "}
          <a className="underline underline-offset-2 hover:text-text" href="https://moody-rohy.github.io">
            Mohamed Dewidar
          </a>{" "}
          · APU Kuala Lumpur ·{" "}
          <a className="underline underline-offset-2 hover:text-text" href="https://github.com/moody-rohy/slidecram">
            Source on GitHub
          </a>
        </footer>
        <SiteAnalytics />
        <AppShell />
      </body>
    </html>
  );
}
