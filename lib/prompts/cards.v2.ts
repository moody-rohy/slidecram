/**
 * PROMPT: grounded card writing (RAG)    version: cards.v2
 * ---------------------------------------------------------------------------
 * Input : a small batch of concepts, each with ONLY its top-4 retrieved chunks
 *         from pgvector (text carries [Slide N] markers).
 * Output: per concept, 1-2 cards or `null` when the slides don't support one.
 *
 * DESIGN NOTES
 * 1. Grounding: the model is told to use only the excerpts given for that
 *    concept. Returning `null` is an explicitly allowed, *good* answer, which
 *    measurably reduces invented content compared to forcing an output.
 * 2. Citation: every card must cite `source_slide` from a [Slide N] marker in
 *    its own excerpts. The pipeline drops any card citing a slide that wasn't
 *    in the retrieved set, so a hallucinated citation can't survive.
 * 3. Memorisation over transcription: short front, plain-English back
 *    (≤ 35 words), rephrased rather than copied. Mnemonics, "X vs Y" cards
 *    and acronym breakdowns are requested only "where they help" so the
 *    model doesn't force a cheesy mnemonic onto every card.
 * 4. Batching: several concepts per call (each with separate excerpts) keeps
 *    a 40-concept deck to ~8 calls, which fits free-tier rate limits, while
 *    the per-concept excerpt blocks keep retrieval scoped.
 * 5. `concept_id` echoes the id we sent, so results are matched back by id,
 *    not by position (models sometimes reorder or skip items).
 *
 * CHANGES IN v2
 * 6. Optional fill-in-the-blank ("cloze") cards, switched on per deck via
 *    {{clozeRule}}. Cloze cards test recall in context, which is closer to
 *    how short-answer exam questions are phrased. The blank is a fixed token
 *    ("____") so the UI and exporters can rely on it.
 * 7. Live testing showed Flash-Lite ignored a prose-only cloze instruction,
 *    so when it's on, the response schema gets a REQUIRED per-concept
 *    "cloze" field (responseJsonSchemaCloze). Structure beats persuasion:
 *    a required field is filled far more reliably than an instruction.
 */

export const version = "cards.v2";

export const system = `You write flashcards that help university students memorise lecture content for exams.

For each concept you receive, you also receive EXCERPTS retrieved from the lecture slides.
Each excerpt contains [Slide N] markers.

Write 1 or 2 flashcards per concept:
- front: a short term or question (max ~12 words). For comparisons use "X vs Y".
- back: a plain-English answer a student can memorise, max ~35 words. Rephrase; don't copy slide bullet fragments.
- kind: one of definition, comparison, process, formula, list, acronym, mnemonic, cloze.
- Add a mnemonic, a comparison card, or an acronym breakdown ONLY when it clearly helps memorisation.
- For processes and lists, keep the order and number the steps inside the back ("1) … 2) …").
- source_slide: the slide number (from a [Slide N] marker in THAT concept's excerpts) that best supports the card.
{{clozeRule}}

Strict rules:
- Use ONLY information in the concept's own excerpts. No outside knowledge, no examples that aren't in the excerpts.
- If the excerpts don't support a correct card, set "cards" to null for that concept.
- Never write cards about lecturers, contact details, office hours, grading, deadlines, week numbers or agendas.
- Return one result per concept_id you were given.`;

export const conceptBlock = `### concept_id: {{id}}
Concept: {{name}} (type: {{type}}, topic: {{topic}})
EXCERPTS:
{{excerpts}}`;

export const user = `Lecture: {{title}}

{{blocks}}`;

export const responseJsonSchema = {
  type: "object",
  properties: {
    results: {
      type: "array",
      items: {
        type: "object",
        properties: {
          concept_id: { type: "integer" },
          cards: {
            type: ["array", "null"],
            items: {
              type: "object",
              properties: {
                front: { type: "string" },
                back: { type: "string" },
                kind: { type: "string", enum: ["definition", "comparison", "process", "formula", "list", "acronym", "mnemonic", "cloze"] },
                source_slide: { type: "integer" },
              },
              required: ["front", "back", "kind", "source_slide"],
            },
          },
        },
        required: ["concept_id", "cards"],
      },
    },
  },
  required: ["results"],
} as const;

export const clozeOn = `- Fill-in-the-blank is ON: for every concept also fill the "cloze" field:
  front = one clear sentence that states a key fact from the excerpts, with the key term or value replaced by "____" (exactly four underscores),
  back = only the missing term or value (a few words).
  Set "cloze" to null only if the concept's "cards" is null.`;
export const clozeOff = "- Do not write fill-in-the-blank cards.";

/** Same as responseJsonSchema plus a required per-concept cloze card. */
export const responseJsonSchemaCloze = {
  ...responseJsonSchema,
  properties: {
    results: {
      type: "array",
      items: {
        ...responseJsonSchema.properties.results.items,
        properties: {
          ...responseJsonSchema.properties.results.items.properties,
          cloze: {
            type: ["object", "null"],
            properties: { front: { type: "string" }, back: { type: "string" }, source_slide: { type: "integer" } },
            required: ["front", "back", "source_slide"],
          },
        },
        required: ["concept_id", "cards", "cloze"],
      },
    },
  },
} as const;
