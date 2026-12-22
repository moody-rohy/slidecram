/** Shared domain types used across the pipeline, API routes and UI. */

export type CardKind =
  | "definition"
  | "comparison"
  | "process"
  | "formula"
  | "list"
  | "acronym"
  | "mnemonic"
  | "cloze";

export interface Card {
  id: string;
  front: string;
  back: string;
  topic: string;
  kind: CardKind;
  /** 1-based slide (PDF page) number the card is grounded in, or 0 if added by hand (see lib/cardSource.ts). */
  sourcePage: number;
  /** Order within the deck after sorting. */
  position: number;
}

export interface Deck {
  id: string;
  title: string;
  pageCount: number;
  createdAt: string;
  expiresAt: string | null;
  isExample: boolean;
  cards: Card[];
}

/** One page of extracted PDF text. */
export interface PageText {
  page: number;
  text: string;
}

/** A retrieval unit stored in pgvector. */
export interface Chunk {
  page: number;
  content: string;
}

export type ConceptType = "definition" | "comparison" | "process" | "formula" | "list";

export interface Concept {
  id: number;
  name: string;
  type: ConceptType;
  topic: string;
  importance: number;
  pages: number[];
}

/** Events streamed from /api/generate as newline-delimited JSON. */
export type ProgressEvent =
  | { type: "progress"; stage: "reading" | "embedding" | "concepts" | "cards" | "polishing" | "saving"; message: string; done?: number; total?: number }
  | { type: "done"; deckId: string; editToken: string; cardCount: number; /** Concepts left without cards because the AI failed twice. */ skippedConcepts: number }
  | { type: "error"; code: string; message: string };

export type DeckStyle = "quick" | "full";
export interface DeckOptions {
  style: DeckStyle;
  cloze: boolean;
}
