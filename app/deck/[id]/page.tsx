import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeckView } from "@/components/DeckView";
import { getExampleDeck } from "@/lib/example";
import { getDeck } from "@/lib/db";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

async function load(id: string) {
  if (id === "example") return getExampleDeck();
  return getDeck(id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const deck = await load(id).catch(() => null);
  return deck
    ? {
        title: deck.title,
        description: `${deck.cards.length} flashcards from ${deck.pageCount} lecture slides. Study free with flip cards, memorize mode and quizzes.`,
        openGraph: { title: `${deck.title} · ${deck.cards.length} flashcards`, description: "Made with SlideCram. Study free in your browser." },
        robots: id === "example" ? undefined : { index: false },
        alternates: id === "example" ? { canonical: "/deck/example" } : undefined,
      }
    : { title: "Deck not found", robots: { index: false } };
}

export default async function DeckPage({ params }: Props) {
  const { id } = await params;
  const deck = await load(id);
  if (!deck) notFound();
  return <DeckView deck={deck} />;
}
