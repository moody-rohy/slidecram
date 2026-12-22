import type { PageText } from "@/lib/types";
import { deviceHeaders } from "@/lib/client/deviceId";
import { MAX_BYTES, MAX_PAGES, PDF_ERRORS, PdfError } from "./extract";
import { MAX_SCANNED_PAGES, chunkBatches, mergeVision, planVision } from "./vision";

/**
 * Browser-side PDF reading for uploads:
 * 1. extract the text layer (unpdf),
 * 2. if the PDF is scanned, or some slides are mostly diagrams, render those
 *    pages to JPEG and have Gemini read/describe them via /api/vision.
 * The PDF itself never leaves the browser; only small page images do, and
 * only for pages that need them.
 */

const BATCH = 4;

export async function readPdfForUpload(
  data: ArrayBuffer,
  onStatus: (message: string) => void,
): Promise<{ totalPages: number; pages: PageText[]; vision: "none" | "ocr" | "diagram" }> {
  const bytes = new Uint8Array(data);
  if (bytes.byteLength > MAX_BYTES) throw new PdfError("too-large", PDF_ERRORS["too-large"]);

  const { extractText, getDocumentProxy, inspectPages, renderPageAsImage } = await import("unpdf");
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>;
  let texts: PageText[];
  try {
    pdf = await getDocumentProxy(bytes);
    if (pdf.numPages > MAX_PAGES) throw new PdfError("too-many-pages", PDF_ERRORS["too-many-pages"]);
    const { text } = await extractText(pdf, { mergePages: false });
    texts = text.map((t, i) => ({ page: i + 1, text: t ?? "" }));
  } catch (err) {
    if (err instanceof PdfError) throw err;
    throw new PdfError("unreadable", PDF_ERRORS.unreadable);
  }

  let info: { textLength: number; imageCoverage: number }[] = [];
  try {
    info = (await inspectPages(pdf)).pages;
  } catch {
    // Inspection is only used to find diagram slides; carry on without it.
  }

  const plan = planVision(texts, info);
  if (plan.mode === "none") return { totalPages: pdf.numPages, pages: texts, vision: "none" };
  if (plan.mode === "ocr" && plan.pages.length > MAX_SCANNED_PAGES) {
    throw new PdfError("too-many-pages", `This looks like a scanned PDF. Scanned decks can have up to ${MAX_SCANNED_PAGES} slides, so split it into smaller parts.`);
  }

  const results: { page: number; text: string }[] = [];
  let done = 0;
  for (const batch of chunkBatches(plan.pages, BATCH)) {
    onStatus(plan.mode === "ocr" ? `Reading scanned slides (${done}/${plan.pages.length})…` : `Reading diagrams (${done}/${plan.pages.length})…`);
    try {
      const images = await Promise.all(
        batch.map(async (page) => ({
          page,
          dataUrl: await renderPageAsImage(pdf, page, { width: 1100, format: "jpeg", quality: 0.72, toDataURL: true }),
        })),
      );
      const res = await fetch("/api/vision", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...deviceHeaders() },
        body: JSON.stringify({ mode: plan.mode, images }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Couldn't read the slide images.");
      results.push(...(body.pages as { page: number; text: string }[]));
    } catch (err) {
      // Scanned decks can't continue without OCR; diagram descriptions are a bonus.
      if (plan.mode === "ocr") throw err;
    }
    done += batch.length;
  }

  const pages = mergeVision(texts, plan.mode, results);
  if (plan.mode === "ocr" && pages.every((p) => !p.text.trim())) throw new PdfError("no-text", PDF_ERRORS["no-text"]);
  return { totalPages: pdf.numPages, pages, vision: plan.mode };
}
