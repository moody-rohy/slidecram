import type { PageText } from "@/lib/types";

/**
 * Extract text per page with unpdf (a serverless build of PDF.js).
 *
 * This module is environment-agnostic: the browser uses it so the PDF never
 * has to be uploaded (Vercel caps request bodies at 4.5 MB, and students'
 * slide decks are often 10-25 MB), and Node scripts use it to build the
 * example deck. Only the extracted text ever leaves the user's device.
 */

export const MAX_BYTES = 25 * 1024 * 1024;
export const MAX_PAGES = 150;

export class PdfError extends Error {
  constructor(
    public code: "too-large" | "too-many-pages" | "no-text" | "unreadable",
    message: string,
  ) {
    super(message);
  }
}

export const PDF_ERRORS = {
  "too-large": "This file is over 25 MB. Try exporting the slides as PDF again with \"Minimum size\" / reduced image quality.",
  "too-many-pages": `This PDF has more than ${MAX_PAGES} pages. Split it into separate lectures and upload them one at a time.`,
  "no-text": "This PDF has no selectable text, so try exporting the slides again from PowerPoint (File → Export → PDF) instead of scanning or printing them.",
  unreadable: "We couldn't read this file. Make sure it's a normal, non-password-protected PDF.",
} as const;

export async function extractPages(data: ArrayBuffer | Uint8Array): Promise<{ totalPages: number; pages: PageText[] }> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (bytes.byteLength > MAX_BYTES) throw new PdfError("too-large", PDF_ERRORS["too-large"]);

  const { extractText, getDocumentProxy } = await import("unpdf");
  let totalPages: number;
  let text: string[];
  try {
    const pdf = await getDocumentProxy(bytes);
    if (pdf.numPages > MAX_PAGES) throw new PdfError("too-many-pages", PDF_ERRORS["too-many-pages"]);
    ({ totalPages, text } = await extractText(pdf, { mergePages: false }));
  } catch (err) {
    if (err instanceof PdfError) throw err;
    throw new PdfError("unreadable", PDF_ERRORS.unreadable);
  }

  const pages = text.map((t, i) => ({ page: i + 1, text: t ?? "" }));
  const totalChars = pages.reduce((n, p) => n + p.text.replace(/\s/g, "").length, 0);
  // Scanned decks yield no text (or a few stray characters per page).
  if (totalChars < Math.max(40, totalPages * 5)) throw new PdfError("no-text", PDF_ERRORS["no-text"]);
  return { totalPages, pages };
}
