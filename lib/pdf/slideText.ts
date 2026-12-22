/**
 * Reads one slide's text back out of the stored retrieval chunks. Chunks look
 * like "[Slide 3]\ntext\n\n[Slide 4]\ntext" (see chunk.ts); in combined decks
 * each chunk starts with a "Lecture: title" line.
 */
export interface SlideText {
  /** Lecture title in a combined deck, else null. */
  lecture: string | null;
  text: string;
}

/** Lecture title as shown at the start of a combined deck's topics. */
export const shortTitle = (title: string, n = 22) => (title.length > n ? `${title.slice(0, n - 1).trimEnd()}…` : title);

/**
 * A combined deck has a slide 3 for every lecture. The card's topic says which
 * lecture it belongs to; if it was renamed, every slide 3 is returned.
 */
export function findSlideText(chunks: string[], page: number, topic: string): SlideText[] {
  const found = new Map<string, SlideText>();
  for (const chunk of chunks) {
    const lecture = chunk.match(/^Lecture: (.*)$/m)?.[1] ?? null;
    const parts = chunk.split(/^\[Slide (\d+)\]$/m); // [before, page, text, page, text, …]
    for (let i = 1; i < parts.length; i += 2) {
      const text = parts[i + 1].trim();
      if (Number(parts[i]) !== page || !text) continue;
      const earlier = found.get(lecture ?? "");
      if (earlier) earlier.text += `\n${text}`;
      else found.set(lecture ?? "", { lecture, text });
    }
  }
  const slides = [...found.values()];
  const own = slides.filter((s) => s.lecture !== null && topic.startsWith(`${shortTitle(s.lecture)}: `));
  return own.length ? own : slides;
}
