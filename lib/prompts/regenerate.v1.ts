/**
 * PROMPT: regenerate one card            version: regenerate.v1
 * ---------------------------------------------------------------------------
 * Used by the "Regenerate" button on a single card.
 *
 * DESIGN NOTES
 * 1. Same grounding contract as cards.v1: retrieved excerpts only, cite a
 *    slide, `null` if unsupported.
 * 2. The current card is shown so the model can produce a *different*
 *    phrasing (students hit regenerate because the wording didn't stick),
 *    while keeping the same concept so the deck structure doesn't change.
 */

export const version = "regenerate.v1";

export const system = `You rewrite a single study flashcard so it is easier to memorise.
Use ONLY the excerpts provided (they contain [Slide N] markers). No outside knowledge.
Keep the same underlying concept but phrase it differently from the current card:
a sharper front (max ~12 words) and a plain-English back (max ~35 words).
Use a mnemonic, "X vs Y" framing or acronym breakdown only if it clearly helps.
source_slide must be a slide number from the excerpts.
If the excerpts don't support a correct card, return {"card": null}.`;

export const user = `Current card
front: {{front}}
back: {{back}}

EXCERPTS:
{{excerpts}}`;

export const responseJsonSchema = {
  type: "object",
  properties: {
    card: {
      type: ["object", "null"],
      properties: {
        front: { type: "string" },
        back: { type: "string" },
        kind: { type: "string", enum: ["definition", "comparison", "process", "formula", "list", "acronym", "mnemonic", "cloze"] },
        source_slide: { type: "integer" },
      },
      required: ["front", "back", "kind", "source_slide"],
    },
  },
  required: ["card"],
} as const;
