/**
 * PROMPT: slide images to text            version: vision.v1
 * ---------------------------------------------------------------------------
 * Used for (a) scanned PDFs, where pages have no text layer, and (b) slides
 * in normal PDFs that are mostly a diagram, chart or screenshot.
 *
 * DESIGN NOTES
 * 1. Two jobs, one prompt: transcribe the visible text, then describe any
 *    diagram in a few factual sentences. The description is what lets the
 *    card writer produce "What does this diagram show?"-style cards.
 * 2. "Describe only what is shown" plus an empty string for decorative or
 *    title-only slides keeps invented content out; the rest of the pipeline
 *    (admin filter, grounding, citation checks) runs unchanged on the output.
 * 3. Page numbers are echoed back so results map to slides even if the model
 *    reorders them.
 */

export const version = "vision.v1";

export const ocrPrompt = `These images are pages from a lecture slide deck. For each page:
1. Transcribe all visible text exactly, keeping the reading order (title first, then bullets). Keep formulas as plain text.
2. If the page contains a diagram, chart, table or code screenshot, add a line starting with "[Diagram]" that describes what it shows in 1-3 factual sentences (labels, arrows, relationships, values). Describe only what is visible.
Return "" for a page that is blank or purely decorative.
The page numbers for the images, in order, are: {{pages}}.`;

export const diagramPrompt = `These images are lecture slides whose main content is a diagram, chart, table or screenshot.
For each page, return a description starting with "[Diagram]" that explains what it shows in 1-3 factual sentences, using the labels and values that are visible. Include any visible text that the diagram relies on.
Describe only what is visible; never add outside knowledge. Return "" if the image is decorative (a logo, photo or title graphic).
The page numbers for the images, in order, are: {{pages}}.`;

export const responseJsonSchema = {
  type: "object",
  properties: {
    pages: {
      type: "array",
      items: {
        type: "object",
        properties: { page: { type: "integer" }, text: { type: "string" } },
        required: ["page", "text"],
      },
    },
  },
  required: ["pages"],
} as const;
