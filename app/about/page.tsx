import type { Metadata } from "next";

export const metadata: Metadata = { title: "About", alternates: { canonical: "/about" } };

const STACK = [
  ["Next.js 15 (App Router) + TypeScript", "UI and API routes, streamed progress"],
  ["Tailwind CSS", "Responsive layout, dark/light theme"],
  ["Google Gemini API (@google/genai)", "Concept extraction and card writing with structured JSON output"],
  ["Gemini embeddings (768-dim)", "Embeds slide chunks and concepts for retrieval"],
  ["Supabase Postgres + pgvector", "Vector search (RAG), decks, cards and rate limits"],
  ["unpdf", "PDF text extraction, in the browser"],
  ["fflate", "Unzips PowerPoint files to read their text, in the browser"],
  ["Zod", "Validates every model response before it's shown"],
  ["Vitest", "Unit tests for exporters, filtering and de-duplication"],
];

export default function About() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="font-display text-4xl font-semibold tracking-tight">About SlideCram</h1>

      <section className="mt-8 space-y-4 leading-relaxed">
        <p>
          I&rsquo;m <strong>Mohamed Dewidar</strong>, a Computer Science student at Asia Pacific University (APU) in Kuala Lumpur, graduating in 2028. Every week I
          turn lecture slides into flashcards for exam prep, and doing it by hand takes hours: skipping the admin slides, rewriting bullet points into something I can
          actually memorise, and formatting it all for my flashcard app.
        </p>
        <p>
          SlideCram automates that. It finds the concepts a lecturer is likely to examine, writes short, memorisation-friendly cards (with mnemonics and &ldquo;X vs
          Y&rdquo; comparisons where they help), and shows the slide each card came from so you can check it against the lecture. It&rsquo;s free for other APU students to
          use.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="font-display text-2xl font-semibold">How the AI works</h2>
        <p className="mt-3 leading-relaxed">
          The slides are split into chunks and embedded into a pgvector index. One model call reads an outline of the deck and lists the exam-relevant concepts. Then,
          for each concept, the most similar chunks are retrieved and the model writes cards <em>using only that text</em>, citing a slide. If the slides don&rsquo;t
          support a card, the model returns nothing, and any card citing a slide that wasn&rsquo;t retrieved is dropped. Finally near-duplicate cards are removed by
          embedding similarity.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="font-display text-2xl font-semibold">Tech stack</h2>
        <dl className="mt-4 divide-y divide-border overflow-hidden rounded-3xl bg-surface shadow-tile">
          {STACK.map(([k, v]) => (
            <div key={k} className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] sm:gap-4">
              <dt className="font-medium">{k}</dt>
              <dd className="text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-10">
        <h2 className="font-display text-2xl font-semibold">Privacy</h2>
        <p className="mt-3 leading-relaxed">
          Your PDF or PowerPoint file is read in your browser and never uploaded or stored. Only the extracted text goes to the server, where it&rsquo;s sent to the Gemini API and saved as
          chunks and cards. Anyone you send a deck link to can read its cards and the text of the slides they came from. A deck is kept while people keep opening it, and deleted automatically within 90 days of the last visit. There are no accounts. Page visits are counted with Vercel Web Analytics, which is anonymous and doesn&rsquo;t use cookies, and the list of decks you made is kept only in your own browser. If you save a backup file to move it to another device, keep that file private, because it can be used to edit your decks. To share the free AI quota fairly, making a deck sends a random device ID that your browser created. It and your IP address are used only for the daily limits, stored in scrambled (hashed) form and deleted after a few days.
        </p>
      </section>

      <div className="mt-10 flex flex-wrap gap-3">
        <a href="https://moody-rohy.github.io" className="rounded-full bg-accent px-4 py-2 font-medium text-accent-ink hover:opacity-90">
          My portfolio
        </a>
        <a href="https://github.com/moody-rohy" className="rounded-full bg-surface-2 px-4 py-2 font-medium hover:bg-surface-2">
          GitHub @moody-rohy
        </a>
        <a href="https://github.com/moody-rohy/slidecram" className="rounded-full bg-surface-2 px-4 py-2 font-medium hover:bg-surface-2">
          Source code
        </a>
      </div>
    </div>
  );
}
