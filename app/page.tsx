import Link from "next/link";
import { UploadBox } from "@/components/UploadBox";
import { getExampleDeck } from "@/lib/example";

const STEPS = [
  { n: "1", title: "Upload your slides", body: "Drop in the lecture PDF. It's read in your browser, and admin slides (agenda, outcomes, contact details) are skipped." },
  { n: "2", title: "AI finds what's examinable", body: "Gemini picks out definitions, comparisons, processes and formulas, then writes each card only from the slides it retrieved." },
  { n: "3", title: "Study or export", body: "Edit or regenerate cards, then study with flip cards, memorize mode and quizzes, or export to Anki, Quizlet or CSV. Every card shows its slide number." },
];

export default function Home() {
  const example = getExampleDeck();
  const preview = example?.cards.slice(0, 3) ?? [];

  return (
    <div className="mx-auto max-w-5xl px-4">
      <section className="pt-12 pb-10 sm:pt-16">
        <h1 className="max-w-3xl font-display text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Turn lecture slides into <span className="marker">exam-ready flashcards</span>, each linked to the slide it came from.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">Built by an APU student for weekly exam prep. Free, no sign-up. Study right here with flip cards, memorize mode and quizzes, or export to Anki and Quizlet.</p>
        <div className="mt-8 max-w-2xl">
          <UploadBox />
        </div>
      </section>

      <section aria-labelledby="how" className="border-t border-border py-12">
        <h2 id="how" className="font-display text-2xl font-semibold">
          How it works
        </h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="rounded-xl border border-border bg-surface p-5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent" aria-hidden="true">
                {s.n}
              </span>
              <h3 className="mt-3 font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {example && (
        <section aria-labelledby="example" className="border-t border-border py-12">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="example" className="font-display text-2xl font-semibold">
                See an example first
              </h2>
              <p className="mt-1 text-muted">
                {example.cards.length} cards generated from a {example.pageCount}-slide &ldquo;{example.title}&rdquo; lecture.
              </p>
            </div>
            <Link href="/deck/example" className="rounded-lg border border-border bg-surface px-4 py-2 font-medium hover:bg-surface-2">
              Open the example deck →
            </Link>
          </div>
          <ul className="mt-6 grid gap-4 md:grid-cols-3">
            {preview.map((c) => (
              <li key={c.id} className="rounded-xl border border-border bg-surface p-4">
                <div className="mb-2 flex justify-between text-xs text-muted">
                  <span>{c.topic}</span>
                  <span className="font-mono">Slide {c.sourcePage}</span>
                </div>
                <p className="font-display font-semibold">{c.front}</p>
                <p className="mt-1 text-sm text-muted">{c.back}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
