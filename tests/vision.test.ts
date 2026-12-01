import { describe, expect, it } from "vitest";
import { chunkBatches, isScanned, mergeVision, planVision } from "@/lib/pdf/vision";

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");

describe("vision plan", () => {
  it("reads every page of a scanned PDF", () => {
    const texts = [1, 2, 3].map((page) => ({ page, text: "" }));
    expect(isScanned(texts)).toBe(true);
    expect(planVision(texts, [])).toEqual({ mode: "ocr", pages: [1, 2, 3] });
  });

  it("picks only image-heavy, low-text slides (not the title slide)", () => {
    const texts = [
      { page: 1, text: "Data Structures Lecture 3" },
      { page: 2, text: words(80) },
      { page: 3, text: "Binary tree example" },
      { page: 4, text: words(90) },
    ];
    const info = [
      { textLength: 20, imageCoverage: 0.9 },
      { textLength: 400, imageCoverage: 0.6 }, // lots of text: no need
      { textLength: 18, imageCoverage: 0.7 }, // diagram slide
      { textLength: 500, imageCoverage: 0 },
    ];
    expect(planVision(texts, info)).toEqual({ mode: "diagram", pages: [3] });
  });

  it("does nothing for a plain text deck", () => {
    expect(planVision([{ page: 1, text: words(50) }, { page: 2, text: words(50) }], [{ textLength: 300, imageCoverage: 0 }, { textLength: 300, imageCoverage: 0.1 }])).toEqual({ mode: "none", pages: [] });
  });
});

describe("merging vision output", () => {
  const texts = [
    { page: 1, text: "Trees" },
    { page: 2, text: "" },
  ];
  it("appends diagram descriptions", () => {
    expect(mergeVision(texts, "diagram", [{ page: 1, text: "A root node with two children." }])[0].text).toBe("Trees\n[Diagram] A root node with two children.");
  });
  it("replaces text for OCR", () => {
    expect(mergeVision(texts, "ocr", [{ page: 2, text: "Stacks are LIFO" }])[1].text).toBe("Stacks are LIFO");
  });
  it("batches", () => {
    expect(chunkBatches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});
