import { z } from "zod";

/**
 * Zod schemas: every LLM response is validated here before it is used.
 * Gemini's structured output (responseJsonSchema) makes the shape very
 * likely to be right; Zod makes it guaranteed, and trims/limits strings.
 */

const text = (max: number) => z.string().trim().min(1).max(max);

export const ConceptSchema = z.object({
  name: text(120),
  type: z.enum(["definition", "comparison", "process", "formula", "list"]),
  topic: text(60),
  importance: z.coerce.number().int().min(1).max(5),
  pages: z.array(z.coerce.number().int().positive()).max(20),
});

export const ConceptsResponse = z.object({ concepts: z.array(z.unknown()) });

export const CardKindSchema = z.enum(["definition", "comparison", "process", "formula", "list", "acronym", "mnemonic", "cloze"]);

export const GeneratedCardSchema = z.object({
  front: text(200),
  back: text(600),
  kind: CardKindSchema.catch("definition"),
  source_slide: z.coerce.number().int().positive(),
});

export const CardsResponse = z.object({
  results: z.array(
    z.object({
      concept_id: z.coerce.number().int(),
      cards: z.array(z.unknown()).nullable(),
      cloze: z.unknown().optional(),
    }),
  ),
});

/** A fill-in-the-blank card: the front must contain the "____" blank. */
export const ClozeSchema = z.object({
  front: z.string().trim().min(8).max(240).refine((s) => s.includes("____"), "missing blank"),
  back: z.string().trim().min(1).max(80),
  source_slide: z.coerce.number().int().positive(),
});

export const RegenerateResponse = z.object({ card: z.unknown().nullable() });

/** Parse a list leniently: keep valid items, drop invalid ones. */
export function parseEach<T>(schema: z.ZodType<T>, items: unknown[]): T[] {
  const out: T[] = [];
  for (const item of items) {
    const r = schema.safeParse(item);
    if (r.success) out.push(r.data);
  }
  return out;
}

/** Card edits coming from the browser. */
export const CardEditSchema = z.object({
  front: text(200),
  back: text(600),
  topic: text(60).optional(),
});

/** Extracted pages sent from the browser to /api/generate. */
export const GenerateRequestSchema = z.object({
  title: z.string().trim().min(1).max(120),
  style: z.enum(["quick", "full"]).default("full"),
  cloze: z.boolean().default(false),
  totalPages: z.number().int().min(1).max(150),
  pages: z
    .array(z.object({ page: z.number().int().min(1).max(150), text: z.string().max(20_000) }))
    .min(1)
    .max(150),
});

/** Slide images sent from the browser to /api/vision (JPEG data URLs). */
export const VisionRequestSchema = z.object({
  mode: z.enum(["ocr", "diagram"]),
  images: z
    .array(
      z.object({
        page: z.number().int().min(1).max(150),
        dataUrl: z.string().regex(/^data:image\/(jpeg|png|webp);base64,/).max(900_000),
      }),
    )
    .min(1)
    .max(6),
});

export const VisionResponse = z.object({
  pages: z.array(z.object({ page: z.coerce.number().int(), text: z.string().max(8000) })),
});

export const MergeRequestSchema = z.object({
  ids: z.array(z.string().regex(/^[0-9a-f-]{36}$/i)).min(2).max(10),
});
