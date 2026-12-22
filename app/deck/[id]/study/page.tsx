import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StudyView } from "@/components/StudyView";
import { getExampleDeck } from "@/lib/example";
import { getDeck } from "@/lib/db";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ mode?: string }> };

const load = (id: string) => (id === "example" ? Promise.resolve(getExampleDeck()) : getDeck(id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const deck = await load(id).catch(() => null);
  return deck ? { title: `Study: ${deck.title}`, robots: { index: false } } : { title: "Deck not found", robots: { index: false } };
}

export default async function StudyPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { mode } = await searchParams;
  const deck = await load(id);
  if (!deck || deck.cards.length === 0) notFound();
  const initialMode = mode === "memorize" || mode === "test" || mode === "review" ? mode : "cards";
  return (
    <StudyView
      deckId={id}
      title={deck.title}
      initialMode={initialMode}
      createdAt={deck.createdAt}
      expiresAt={deck.expiresAt}
      cards={deck.cards.map((c) => ({ id: c.id, front: c.front, back: c.back, topic: c.topic, kind: c.kind, sourcePage: c.sourcePage }))}
    />
  );
}
