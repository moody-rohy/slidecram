import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque/wdth.css";
import "@fontsource-variable/atkinson-hyperlegible-next/wght.css";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteAnalytics } from "@/components/SiteAnalytics";

export const metadata: Metadata = {
  title: { default: "SlideCram: lecture slides to flashcards", template: "%s · SlideCram" },
  description: "Upload a PDF of lecture slides and get exam-ready flashcards, each linked to the slide it came from. Study in the browser or export to Anki, Quizlet or CSV.",
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ??
      (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  ),
  openGraph: { title: "SlideCram", description: "Lecture slides → exam-ready flashcards in about a minute." },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f6f2" },
    { media: "(prefers-color-scheme: dark)", color: "#121214" },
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
        <footer className="border-t border-border py-6 text-center text-sm text-muted">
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
      </body>
    </html>
  );
}
