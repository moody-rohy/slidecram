import Link from "next/link";
import { UploadBox } from "@/components/UploadBox";
import { HeroDemo } from "@/components/HeroDemo";
import { MyDecks } from "@/components/MyDecks";
import { HeroSides } from "@/components/HeroSides";
import { getExampleDeck } from "@/lib/example";
import type { Metadata } from "next";
import { StructuredData } from "@/components/StructuredData";
import { LaunchVideo } from "@/components/LaunchVideo";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  const example = getExampleDeck();
  const fan = example
    ? [example.cards[8], example.cards[13], example.cards[2]].filter(Boolean)
    : [];

  return (
    <div className="overflow-x-clip">
      <StructuredData />
      {/* ------------------------------------------------------------ hero */}
      <section className="relative mx-auto max-w-[110rem]">
        <HeroSides />
        <div className="relative mx-auto max-w-5xl px-5 pt-14 text-center sm:pt-20">
          <p className="text-lg font-semibold sm:text-xl">SlideCram</p>
          <h1 className="mx-auto mt-2 max-w-4xl font-display text-[2.75rem] font-semibold sm:text-7xl">
            Lecture slides in.
            <br />
            Flashcards out.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-xl leading-snug text-muted sm:text-2xl">
            Upload this week&rsquo;s slides and get exam-ready cards in about a
            minute, each linked to the slide it came from.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
            <a
              href="#upload"
              className="rounded-full bg-accent px-6 py-3 text-[17px] font-medium text-accent-ink hover:brightness-110"
            >
              Upload your slides
            </a>
            <Link
              href="/deck/example"
              className="text-[17px] font-medium text-accent hover:underline"
            >
              See an example deck &#8250;
            </Link>
          </div>
          <div className="mx-auto mt-16 max-w-2xl sm:mt-20">
            <HeroDemo />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ upload tile */}
      <section id="upload" className="scroll-mt-24 px-5 pt-24 sm:pt-28">
        <div className="mx-auto max-w-2xl rounded-[2rem] bg-surface p-6 shadow-tile sm:p-10">
          <h2 className="text-center font-display text-3xl font-semibold sm:text-4xl">
            Make your deck.
          </h2>
          <p className="mt-2 text-center text-muted">
            Free, no sign-up. Up to 25 MB or 150 slides.
          </p>
          <div className="mt-8">
            <UploadBox />
          </div>
        </div>
      </section>

      <div className="pt-16">
        <MyDecks />
      </div>

      {/* ------------------------------------------------------------ launch film */}
      <section aria-labelledby="film" className="mx-auto max-w-5xl px-5 pt-16 sm:pt-24">
        <h2 id="film" className="text-center font-display text-4xl font-semibold sm:text-5xl">
          See it in 20 seconds.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-center text-xl text-muted">
          2 a.m., exam at 9, a pile of lecture slides. Here&rsquo;s how that night ends.
        </p>
        <div className="mt-10">
          <LaunchVideo />
        </div>
      </section>

      {/* ------------------------------------------------------------ how it works */}
      <section
        aria-labelledby="how"
        className="mx-auto max-w-5xl px-5 pt-16 sm:pt-24"
      >
        <h2
          id="how"
          className="mx-auto max-w-3xl text-center font-display text-4xl font-semibold sm:text-5xl"
        >
          From slides to studying in about a minute.
        </h2>
        <ol className="mt-12 grid gap-5 md:grid-cols-3">
          <Step n={1} icon={<IconDoc />} title="Reads your slides.">
            Text is pulled out in your browser. Agenda, learning outcomes,
            lecturer contact and assessment slides are skipped automatically.
          </Step>
          <Step n={2} icon={<IconSpark />} title="Finds what's examinable.">
            Definitions, comparisons, processes and formulas, each written only
            from the slide text it found, never from guesswork.
          </Step>
          <Step n={3} icon={<IconCheck />} title="Shows its sources.">
            Every card says which slide it came from, so you can check it
            against the lecture, then edit or regenerate anything.
          </Step>
        </ol>
      </section>

      {/* ------------------------------------------------------------ study modes (bento) */}
      <section
        aria-labelledby="modes"
        className="mx-auto max-w-5xl px-5 pt-24 sm:pt-32"
      >
        <h2
          id="modes"
          className="text-center font-display text-4xl font-semibold sm:text-5xl"
        >
          Then study it right here.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-center text-xl text-muted">
          Three ways to revise. Swipe on your phone, or use the keyboard on a
          laptop.
        </p>

        <div className="mt-12 grid gap-5 md:grid-cols-2">
          <Link
            href="/deck/example/study?mode=memorize"
            className="group rounded-[2rem] bg-surface p-8 shadow-tile sm:p-10 md:col-span-2 md:grid md:grid-cols-2 md:items-center md:gap-10"
          >
            <div>
              <h3 className="font-display text-3xl font-semibold">Memorize.</h3>
              <p className="mt-3 text-lg leading-relaxed text-muted">
                Swipe right if you knew it, left if you didn&rsquo;t. Cards you
                miss keep coming back until they stick, then you get your score.
              </p>
              <span className="mt-5 inline-block text-[17px] font-medium text-accent group-hover:underline">
                Try it on the example &#8250;
              </span>
            </div>
            <div
              className="relative mx-auto mt-10 h-52 w-full max-w-sm md:mt-0"
              aria-hidden="true"
            >
              <div className="absolute inset-x-6 bottom-0 top-4 rounded-3xl bg-surface-2" />
              <div className="absolute inset-0 flex translate-x-6 rotate-[7deg] flex-col rounded-3xl border border-border bg-surface p-5 shadow-float">
                <span className="w-max -rotate-6 rounded-lg border-2 border-ok px-2.5 py-0.5 text-sm font-bold text-ok">
                  Knew it
                </span>
                <p className="mt-auto font-display text-2xl font-semibold">
                  What is a stack?
                </p>
                <p className="mt-1 text-sm text-muted">Last in, first out.</p>
              </div>
            </div>
          </Link>

          <ModeTile
            href="/deck/example/study"
            title="Cards."
            body="Flip through every card. Shuffle them or start from the definition."
          >
            <div className="relative mx-auto h-32 w-[80%]">
              <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-2xl bg-surface-2" />
              <div className="absolute inset-0 flex items-center justify-center rounded-2xl border border-border bg-surface text-center font-display text-xl font-semibold shadow-tile">
                Stack vs Queue
              </div>
            </div>
          </ModeTile>

          <ModeTile
            href="/deck/example/study?mode=test"
            title="Test."
            body="Multiple choice, with wrong answers from the same topic so it stays honest."
          >
            <ul className="mx-auto w-[80%] space-y-2 text-sm">
              <li className="rounded-xl bg-surface-2 px-4 py-2 text-muted">
                Root, Left, Right
              </li>
              <li className="rounded-xl bg-ok px-4 py-2 font-semibold text-white">
                Left, Root, Right
              </li>
              <li className="rounded-xl bg-surface-2 px-4 py-2 text-muted">
                Left, Right, Root
              </li>
            </ul>
          </ModeTile>
        </div>
        <p className="mt-8 text-center text-muted">
          Prefer another app? Export to{" "}
          <span className="font-semibold text-text">Anki</span>,{" "}
          <span className="font-semibold text-text">Quizlet</span> or{" "}
          <span className="font-semibold text-text">CSV</span>.
        </p>
      </section>

      {/* ------------------------------------------------------------ example deck showcase */}
      {example && (
        <section aria-labelledby="example" className="px-5 pt-24 sm:pt-32">
          <div className="mx-auto grid max-w-5xl items-center gap-12 overflow-hidden rounded-[2rem] bg-black px-8 py-14 text-white sm:px-14 md:grid-cols-2 dark:bg-surface">
            <div>
              <h2
                id="example"
                className="font-display text-4xl font-semibold sm:text-5xl"
              >
                See a real deck first.
              </h2>
              <p className="mt-4 text-lg leading-relaxed text-white/70">
                {example.cards.length} cards made from a {example.pageCount}
                -slide &ldquo;{example.title}&rdquo; lecture. The six admin
                slides didn&rsquo;t become a single card.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4">
                <Link
                  href="/deck/example/study"
                  className="rounded-full bg-white px-6 py-3 text-[17px] font-medium text-black hover:bg-white/90"
                >
                  Study the example
                </Link>
                <Link
                  href="/deck/example"
                  className="text-[17px] font-medium text-[#2997ff] hover:underline"
                >
                  Browse all cards &#8250;
                </Link>
              </div>
            </div>
            <div
              className="relative mx-auto h-72 w-full max-w-sm"
              aria-hidden="true"
            >
              {fan.map((c, idx) => (
                <div
                  key={c.id}
                  className="absolute inset-x-2 top-6 rounded-3xl bg-white p-6 text-[#1d1d1f] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.7)]"
                  style={{
                    transform: `rotate(${[-8, 5, -1][idx]}deg) translate(${[-16, 20, 0][idx]}px, ${[12, -4, 30][idx]}px)`,
                    zIndex: idx,
                  }}
                >
                  <div className="flex justify-between gap-2 text-xs font-medium text-[#6e6e73]">
                    <span>{c.topic}</span>
                    <span>Slide {c.sourcePage}</span>
                  </div>
                  <p className="mt-5 font-display text-xl font-semibold">
                    {c.front}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[#6e6e73]">
                    {c.back}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------ privacy */}
      <section className="mx-auto max-w-5xl px-5 pt-24 text-center sm:pt-32">
        <IconLock />
        <h2 className="mt-4 font-display text-4xl font-semibold sm:text-5xl">
          Your slides stay yours.
        </h2>
        <div className="mt-12 grid gap-8 text-left sm:grid-cols-3 sm:text-center">
          <Fact title="Never uploaded">
            Your file is read inside your browser. Only the slide text is sent to
            make the cards.
          </Fact>
          <Fact title="Gone when you stop">
            A deck stays while you keep using it. Unused decks, and the text
            they came from, are deleted within 90 days.
          </Fact>
          <Fact title="No account">
            No sign-up and no tracking cookies. Visits are counted anonymously.
          </Fact>
        </div>
      </section>

      {/* ------------------------------------------------------------ closing */}
      <section className="mx-auto max-w-5xl px-5 pb-28 pt-24 text-center sm:pt-32">
        <h2 className="font-display text-4xl font-semibold sm:text-5xl">
          Turn tonight&rsquo;s lecture into cards.
        </h2>
        <a
          href="#upload"
          className="mt-8 inline-block rounded-full bg-accent px-7 py-3.5 text-[17px] font-medium text-accent-ink hover:brightness-110"
        >
          Upload your slides
        </a>
      </section>
    </div>
  );
}

function Step({
  n,
  icon,
  title,
  children,
}: {
  n: number;
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="rounded-[2rem] bg-surface p-8 shadow-tile">
      <div className="flex items-center justify-between">
        {icon}
        <span className="text-sm font-medium text-muted">Step {n}</span>
      </div>
      <h3 className="mt-6 font-display text-2xl font-semibold">{title}</h3>
      <p className="mt-2 leading-relaxed text-muted">{children}</p>
    </li>
  );
}

function ModeTile({
  href,
  title,
  body,
  children,
}: {
  href: string;
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col rounded-[2rem] bg-surface p-8 shadow-tile sm:p-10"
    >
      <h3 className="font-display text-3xl font-semibold">{title}</h3>
      <p className="mt-3 text-lg leading-relaxed text-muted">{body}</p>
      <div className="mt-8 flex min-h-40 flex-col justify-center">
        {children}
      </div>
      <span className="mt-8 text-[17px] font-medium text-accent group-hover:underline">
        Try it on the example &#8250;
      </span>
    </Link>
  );
}

function Fact({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-1 leading-relaxed text-muted">{children}</p>
    </div>
  );
}

const iconProps = {
  width: 36,
  height: 36,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "var(--accent)",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function IconDoc() {
  return (
    <svg {...iconProps}>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </svg>
  );
}
function IconSpark() {
  return (
    <svg {...iconProps}>
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />
      <path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
    </svg>
  );
}
function IconCheck() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l2.7 2.7L16 9.8" />
    </svg>
  );
}
function IconLock() {
  return (
    <svg {...iconProps} width={44} height={44} className="mx-auto">
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </svg>
  );
}
