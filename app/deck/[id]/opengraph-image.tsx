import { isAddedByHand } from "@/lib/cardSource";
import { ImageResponse } from "next/og";
import { OgFrame, OG_SIZE, ogFonts } from "@/lib/og/card";
import { getExampleDeck } from "@/lib/example";
import { getDeck } from "@/lib/db";

export const runtime = "nodejs";
export const alt = "A SlideCram flashcard deck";
export const size = OG_SIZE;
export const contentType = "image/png";

/** Link preview for a shared deck: title, card count and one real card. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const deck = id === "example" ? getExampleDeck() : await getDeck(id).catch(() => null);
  if (!deck) {
    return new ImageResponse(<OgFrame eyebrow="SlideCram" title="This deck has expired." subtitle="Unused decks are deleted within 90 days. Make a new one in a minute." />, { ...size, fonts: await ogFonts() });
  }
  // A short, self-contained card reads best at thumbnail size.
  const cards = deck.cards.filter((c) => !isAddedByHand(c));
  const sample = [...cards].sort((a, b) => a.front.length + a.back.length - (b.front.length + b.back.length))[Math.floor(cards.length / 3)];
  return new ImageResponse(
    <OgFrame
      eyebrow="Flashcard deck"
      title={deck.title.length > 70 ? `${deck.title.slice(0, 67)}…` : deck.title}
      subtitle={`${deck.cards.length} flashcards from ${deck.pageCount} slides. Study free in your browser.`}
      card={sample ? { front: sample.front, back: sample.back, slide: sample.sourcePage } : undefined}
    />,
    { ...size, fonts: await ogFonts() },
  );
}
