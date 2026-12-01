import Link from "next/link";
import { UploadBox } from "@/components/UploadBox";
import { HeroDemo } from "@/components/HeroDemo";
import { MyDecks } from "@/components/MyDecks";
import { getExampleDeck } from "@/lib/example";

export default function Home() {
  const example = getExampleDeck();
  const fan = example ? [example.cards[8], example.cards[13], example.cards[2]].filter(Boolean) : [];

  return (
    <div className="overflow-x-clip">
      {/* ------------------------------------------------------------ hero */}
      <section id="upload" className="mx-auto grid max-w-6xl items-center gap-x-12 gap-y-20 px-4 pt-10 pb-24 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:pb-28">
        <div>
          <h1 className="font-display text-[2.6rem] font-extrabold leading-[0.98] tracking-[-0.035em] [font-stretch:82%] sm:text-6xl lg:text-[4.25rem]">
            Lecture slides in.
            <br />
            Exam flashcards out.
          </h1>
          <p className="mt-5 max-w-[34rem] text-lg leading-relaxed text-muted">
            Drop in this week&rsquo;s PDF. SlideCram skips the admin slides, picks out what&rsquo;s examinable and writes short cards you can actually memorise, each
            linked to the slide it came from.
          </p>
          <div className="mt-8 max-w-[34rem]">
            <UploadBox />
          </div>
        </div>
        <HeroDemo />
      </section>

      <MyDecks />

      {/* ------------------------------------------------------------ how it works (a real sequence, so numbered) */}
      <section aria-labelledby="how" className="border-y border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 id="how" className="font-display text-3xl font-bold tracking-tight [font-stretch:88%]">
            About a minute from PDF to studying
          </h2>
          <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
            <Step n={1} title="It reads your slides">
              Text is pulled out in your browser. Slides that are never on an exam get skipped:
              <span className="mt-3 flex flex-wrap gap-1.5">
                {["Agenda", "Learning outcomes", "Lecturer contact", "Assessment"].map((t) => (
                  <span key={t} className="rounded border border-border px-2 py-0.5 text-xs text-muted line-through decoration-danger/70">
                    {t}
                  </span>
                ))}
              </span>
            </Step>
            <Step n={2} title="It finds what you'll be tested on">
              Definitions, comparisons, processes and formulas. Each card is written only from the slide text it retrieved, never from guesswork.
            </Step>
            <Step n={3} title="You check it against the lecture">
              Every card shows <span className="rounded bg-highlight px-1 font-semibold text-[#1c1b19]">from slide 9</span>, so you can open the slide and confirm. Edit, delete
              or regenerate anything.
            </Step>
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------------ study modes */}
      <section aria-labelledby="modes" className="mx-auto max-w-6xl px-4 py-20">
        <div className="max-w-2xl">
          <h2 id="modes" className="font-display text-3xl font-bold tracking-tight [font-stretch:88%] sm:text-4xl">
            Then study it right here
          </h2>
          <p className="mt-3 text-lg text-muted">Three ways to revise, all in the browser and all keyboard-friendly.</p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          <ModeLink href="/deck/example/study" title="Cards" body="Flip through every card. Shuffle them, or start from the definition.">
            <div className="relative mx-auto h-28 w-[85%]">
              <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-lg border border-border bg-surface-2" />
              <div className="absolute inset-0 flex items-center justify-center rounded-lg border-2 border-text bg-surface px-4 text-center font-display text-lg font-bold leading-tight">
                Stack vs Queue
              </div>
            </div>
            <p className="mt-5 text-center text-xs text-muted">
              Press <Kbd>Space</Kbd> to flip
            </p>
          </ModeLink>

          <ModeLink href="/deck/example/study?mode=memorize" title="Memorize" body="Say whether you knew it. Missed cards keep coming back until they stick.">
            <div className="mx-auto w-[85%]">
              <p className="text-xs text-muted">Round 2: 3 missed cards left</p>
              <div className="mt-2 h-1.5 rounded-full bg-surface-2">
                <div className="h-full w-[70%] rounded-full bg-accent" />
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2 text-sm font-semibold">
                <span className="rounded-lg border-2 border-danger/50 py-2 text-center text-danger">Didn&rsquo;t know</span>
                <span className="rounded-lg border-2 border-ok py-2 text-center text-ok">Knew it</span>
              </div>
            </div>
          </ModeLink>

          <ModeLink href="/deck/example/study?mode=test" title="Test" body="Multiple choice, with wrong answers taken from the same topic so it stays honest.">
            <div className="mx-auto w-[85%]">
              <p className="text-xs text-muted">In-order traversal visits…</p>
              <ul className="mt-2 space-y-1.5 text-sm">
                <li className="rounded-md border border-border px-3 py-1.5 text-muted">Root, Left, Right</li>
                <li className="rounded-md border-2 border-ok bg-ok/10 px-3 py-1.5 font-semibold">Left, Root, Right</li>
                <li className="rounded-md border border-border px-3 py-1.5 text-muted">Left, Right, Root</li>
              </ul>
            </div>
          </ModeLink>
        </div>
      </section>

      {/* ------------------------------------------------------------ example deck */}
      {example && (
        <section aria-labelledby="example" className="bg-accent text-accent-ink">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div>
              <h2 id="example" className="font-display text-3xl font-bold tracking-tight [font-stretch:88%] sm:text-4xl">
                See a real deck before you upload
              </h2>
              <p className="mt-4 max-w-md text-lg opacity-90">
                {example.cards.length} cards SlideCram generated from a {example.pageCount}-slide &ldquo;{example.title}&rdquo; lecture. Six of those slides were admin, and none
                of them became a card.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/deck/example" className="rounded-lg bg-bg px-5 py-3 font-semibold text-text hover:opacity-90">
                  Open the example deck
                </Link>
                <Link href="/deck/example/study" className="rounded-lg border-2 border-current px-5 py-3 font-semibold hover:bg-white/10">
                  Study it now
                </Link>
              </div>
            </div>
            <div className="relative mx-auto h-72 w-full max-w-md" aria-hidden="true">
              {fan.map((c, idx) => (
                <div
                  key={c.id}
                  className="absolute inset-x-6 top-4 rounded-xl border-2 border-text bg-bg p-5 text-text shadow-[0_20px_40px_-20px_rgb(0_0_0/0.5)]"
                  style={{ transform: `rotate(${[-7, 4, -1][idx]}deg) translate(${[-18, 22, 0][idx]}px, ${[14, 0, 34][idx]}px)`, zIndex: idx }}
                >
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="font-semibold text-accent">{c.topic}</span>
                    <span className="shrink-0 rounded bg-highlight px-1.5 py-0.5 font-semibold text-[#1c1b19]">from slide {c.sourcePage}</span>
                  </div>
                  <p className="mt-4 font-display text-xl font-bold leading-tight">{c.front}</p>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{c.back}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------ export + privacy */}
      <section className="mx-auto grid max-w-6xl gap-12 px-4 py-20 md:grid-cols-2">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight [font-stretch:88%]">Take your cards anywhere</h2>
          <p className="mt-3 leading-relaxed text-muted">
            Export to <strong className="text-text">Anki</strong> (with topics as tags), <strong className="text-text">Quizlet</strong> or plain{" "}
            <strong className="text-text">CSV</strong>. Filter to one topic first if you only want part of the deck.
          </p>
        </div>
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight [font-stretch:88%]">Your slides stay yours</h2>
          <p className="mt-3 leading-relaxed text-muted">
            The PDF is read in your browser and never uploaded. Only the slide text is sent to make cards, and every deck is deleted after 30 days. No account,
            and visits are counted anonymously without cookies. Free, with 5 decks a day each.
          </p>
        </div>
      </section>

      {/* ------------------------------------------------------------ closing call */}
      <section className="mx-auto max-w-6xl px-4 pb-24">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border-2 border-text p-8 sm:flex-row sm:items-center sm:p-10">
          <p className="font-display text-2xl font-bold tracking-tight [font-stretch:88%] sm:text-3xl">Got a lecture this week? Turn it into cards tonight.</p>
          <a href="#upload" className="shrink-0 rounded-lg bg-accent px-6 py-3 font-semibold text-accent-ink hover:opacity-90">
            Upload slides
          </a>
        </div>
      </section>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li>
      <span className="font-display text-5xl font-extrabold leading-none text-accent [font-stretch:80%]" aria-hidden="true">
        {n}
      </span>
      <h3 className="mt-3 text-lg font-bold">{title}</h3>
      <p className="mt-2 leading-relaxed text-muted">{children}</p>
    </li>
  );
}

function ModeLink({ href, title, body, children }: { href: string; title: string; body: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="group flex flex-col rounded-2xl border border-border bg-surface p-6 transition-colors hover:border-accent">
      <div className="flex min-h-44 flex-col justify-center rounded-xl bg-bg py-6">{children}</div>
      <h3 className="mt-5 font-display text-xl font-bold">{title}</h3>
      <p className="mt-1 leading-relaxed text-muted">{body}</p>
      <span className="mt-4 font-semibold text-accent group-hover:underline">Try {title.toLowerCase()} on the example</span>
    </Link>
  );
}

const Kbd = ({ children }: { children: React.ReactNode }) => <kbd className="rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[11px]">{children}</kbd>;
