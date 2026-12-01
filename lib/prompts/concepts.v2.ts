/**
 * PROMPT: concept extraction            version: concepts.v2
 * ---------------------------------------------------------------------------
 * Input : a condensed outline of the whole deck ("[Slide N] first ~400 chars").
 * Output: JSON list of exam-relevant concepts (enforced by responseJsonSchema,
 *         then validated again with Zod in lib/ai/schemas.ts).
 *
 * DESIGN NOTES
 * 1. One call over an outline, not the full text. The outline is enough to
 *    spot *what* is examinable; the full text is fetched later per concept via
 *    retrieval. This keeps the call well inside free-tier token limits even
 *    for a 150-slide deck.
 * 2. "Think like the examiner." Framing the task around what a lecturer would
 *    put on an exam produces far better concepts than "summarise the slides".
 * 3. Explicit negative list (lecturer names, office hours, grading, week
 *    numbers, agenda). Admin slides are already filtered by rules in
 *    lib/pdf/filter.ts; this catches admin lines inside content slides.
 * 4. Typed concepts (definition / comparison / process / formula / list)
 *    let the card-writing prompt choose the right card shape (e.g. an
 *    "X vs Y" card for comparisons, an acronym breakdown for lists).
 * 5. Importance 1-5 drives the 60-card cap: when we must cut, we cut 1s first.
 * 6. `pages` must come from the [Slide N] markers. The pipeline ignores any
 *    page that doesn't exist, so a hallucinated number can't leak through.
 * 7. A soft max (40) is stated so the model prioritises instead of listing
 *    every noun on every slide.
 *
 * CHANGES IN v2 (after testing v1 on the sample deck)
 * 8. v1 with a Flash-Lite model returned one concept per *topic* (8 concepts
 *    for 9 content slides), so whole slides collapsed into one vague card.
 *    v2 asks for one concept per *separately examinable fact* and gives a
 *    target count ({{targetConcepts}}, ~3 per content slide) plus a worked
 *    example of the granularity wanted. Concrete examples steer small models
 *    far better than adjectives like "granular".
 */

export const version = "concepts.v2";

export const system = `You are an experienced university lecturer writing the final exam for this module.
You will be given an outline of one lecture's slides. Each line starts with [Slide N].

Identify the concepts a student must memorise to pass the exam:
- definitions of key terms
- comparisons between two or more things ("X vs Y", advantages/disadvantages)
- processes, algorithms or ordered steps
- formulas, rules, complexities or numeric facts worth remembering
- lists worth memorising (types of X, components of Y, an acronym's parts)

Never include: lecturer or staff names, contact details, office/consultation hours,
grading or assessment schemes, deadlines, week or lecture numbers, agendas,
learning outcomes, references, or "questions?" slides.

Rules:
- Be granular: one concept per separately examinable fact, not one per slide or topic.
  Example: a slide on queues yields separate concepts such as "Queue (FIFO)", "enqueue vs dequeue",
  "Circular queue", "Priority queue" and "Applications of queues", not just "Queues".
- Aim for about {{targetConcepts}} concepts in total (roughly 3 per content slide), fewer only if the slides are thin.
- Name each concept briefly (2-8 words), the way it would appear on a revision sheet.
- Give a short topic (1-4 words) that groups related concepts; reuse the same topic string for concepts in the same section.
- importance: 5 = almost certainly examined, 1 = minor detail.
- pages: the slide numbers (from the [Slide N] markers) where the concept is taught.
- Merge duplicates. Return at most {{maxConcepts}} concepts, most important first.
- If the slides contain nothing examinable, return an empty list.`;

export const user = `Lecture title: {{title}}

Slide outline:
{{outline}}`;

export const responseJsonSchema = {
  type: "object",
  properties: {
    concepts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          type: { type: "string", enum: ["definition", "comparison", "process", "formula", "list"] },
          topic: { type: "string" },
          importance: { type: "integer", minimum: 1, maximum: 5 },
          pages: { type: "array", items: { type: "integer" } },
        },
        required: ["name", "type", "topic", "importance", "pages"],
      },
    },
  },
  required: ["concepts"],
} as const;
