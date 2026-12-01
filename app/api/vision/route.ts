import { NextResponse } from "next/server";
import { VisionRequestSchema, VisionResponse } from "@/lib/ai/schemas";
import { AiError, generateJson } from "@/lib/ai/gemini";
import { prompts, render } from "@/lib/prompts";
import { consumeRateLimit, hashIp } from "@/lib/db";
import { clientIp, jsonError } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Image batches per IP per day (each holds up to 6 slides). */
const DAILY_VISION_BATCHES = 40;

/**
 * POST /api/vision
 * Body: { mode: "ocr" | "diagram", images: [{ page, dataUrl }] } (max 6 per call)
 * Returns: { pages: [{ page, text }] } — text for scanned slides, or a
 * "[Diagram] …" description for diagram-heavy slides. Images are processed in
 * memory and never stored.
 */
export async function POST(req: Request) {
  const parsed = VisionRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "bad-request", "Those slide images couldn't be read.");
  const { mode, images } = parsed.data;

  try {
    if (!(await consumeRateLimit(hashIp(`vision:${clientIp(req)}`), DAILY_VISION_BATCHES))) {
      return jsonError(429, "rate-limit", "You've hit today's limit for reading scanned slides. Try again tomorrow, or export the slides as a normal PDF.");
    }
  } catch {
    return jsonError(503, "db", "The database is unavailable right now. Please try again shortly.");
  }

  const pages = images.map((i) => i.page).join(", ");
  try {
    const { data } = await generateJson({
      system: "You read lecture slides accurately and never invent content.",
      user: render(mode === "ocr" ? prompts.vision.ocrPrompt : prompts.vision.diagramPrompt, { pages }),
      images: images.map((i) => {
        const [meta, b64] = i.dataUrl.split(",");
        return { mimeType: meta.slice(5, meta.indexOf(";")), data: b64 };
      }),
      schema: prompts.vision.responseJsonSchema,
      temperature: 0.1,
    });
    const out = VisionResponse.safeParse(data);
    if (!out.success) return jsonError(502, "invalid-output", "The AI couldn't read these slides. Please try again.");
    const wanted = new Set(images.map((i) => i.page));
    return NextResponse.json({ pages: out.data.pages.filter((p) => wanted.has(p.page)) });
  } catch (err) {
    if (err instanceof AiError) return jsonError(err.code === "quota" ? 429 : 502, err.code, err.message);
    console.error("vision failed", err);
    return jsonError(500, "internal", "Couldn't read the slide images. Please try again.");
  }
}
