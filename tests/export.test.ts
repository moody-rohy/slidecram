import { describe, expect, it } from "vitest";
import { ankiField, ankiTag, csvField, cramField, exportFileName, toAnki, toCram, toCsv } from "@/lib/export";

const card = (front: string, back: string, topic = "Arrays", sourcePage = 3) => ({ front, back, topic, sourcePage });

const NASTY = card('Stack vs "Queue" [LIFO|FIFO]', 'Stack: last in, first out.\nQueue: first in,\tfirst out, e.g. a, b, c | done', "Linear, structures", 7);

describe("Cram export", () => {
  it("uses exactly term[definition|term[definition with no padding", () => {
    expect(toCram([card("Array", "Contiguous block of memory"), card("Node", "Element of a linked list")])).toBe(
      "Array[Contiguous block of memory|Node[Element of a linked list",
    );
  });

  it("replaces [ ] and | inside text and collapses whitespace", () => {
    expect(cramField(" a [b] | c\n\td ")).toBe("a (b) / c d");
    const out = toCram([NASTY]);
    expect(out.split("[")).toHaveLength(2);
    expect(out).not.toContain("|");
    expect(out).not.toMatch(/[\n\t]/);
    expect(out).toBe('Stack vs "Queue" (LIFO/FIFO)[Stack: last in, first out. Queue: first in, first out, e.g. a, b, c / done');
  });

  it("round-trips: splitting on | then [ recovers every card", () => {
    const cards = [NASTY, card("Big-O", "Upper bound | worst case [asymptotic]"), card("Hash", "Key → index")];
    const parsed = toCram(cards)
      .split("|")
      .map((row) => row.split("["));
    expect(parsed).toHaveLength(3);
    parsed.forEach((p) => expect(p).toHaveLength(2));
    expect(parsed[1]).toEqual(["Big-O", "Upper bound / worst case (asymptotic)"]);
  });

  it("returns an empty string for no cards", () => {
    expect(toCram([])).toBe("");
  });
});

describe("Anki export", () => {
  it("writes header lines then one tab-separated card per line", () => {
    const out = toAnki([card("Array", "Contiguous memory"), card("Queue", "FIFO", "Linear structures")]);
    const lines = out.trimEnd().split("\n");
    expect(lines.slice(0, 3)).toEqual(["#separator:tab", "#html:true", "#columns:Front\tBack\tTags"]);
    expect(lines[3]).toBe("Array\tContiguous memory\tslidecram::arrays");
    expect(lines[4]).toBe("Queue\tFIFO\tslidecram::linear_structures");
  });

  it("keeps each card on one line with exactly 3 fields, even with tabs/newlines/quotes", () => {
    const lines = toAnki([NASTY]).trimEnd().split("\n");
    expect(lines).toHaveLength(4);
    expect(lines[3].split("\t")).toHaveLength(3);
  });

  it("escapes HTML, converts newlines to <br>, and quotes fields containing quotes", () => {
    expect(ankiField("a < b && c > d")).toBe("a &lt; b &amp;&amp; c &gt; d");
    expect(ankiField("line 1\r\nline 2")).toBe("line 1<br>line 2");
    expect(ankiField("tab\there")).toBe("tab here");
    expect(ankiField('say "hi"')).toBe('"say ""hi"""');
  });

  it("turns topics into a single safe tag", () => {
    expect(ankiTag("Trees & Graphs")).toBe("slidecram::trees_graphs");
    expect(ankiTag("  ")).toBe("slidecram");
  });
});

describe("CSV export", () => {
  it("has a BOM, header row and CRLF line endings", () => {
    const out = toCsv([card("Array", "Contiguous memory")]);
    expect(out.startsWith("﻿front,back,topic,source_slide\r\n")).toBe(true);
    expect(out).toBe("﻿front,back,topic,source_slide\r\nArray,Contiguous memory,Arrays,3\r\n");
  });

  it("quotes fields with commas, quotes and newlines (RFC 4180)", () => {
    expect(csvField("a,b")).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField("x\ny")).toBe('"x\ny"');
    expect(csvField("tab\tand [|] are fine")).toBe("tab\tand [|] are fine");
  });

  it("parses back to the original values", () => {
    const out = toCsv([NASTY]).replace(/^﻿/, "");
    const rows = parseCsv(out);
    expect(rows[1]).toEqual([NASTY.front, NASTY.back, NASTY.topic, "7"]);
  });
});

describe("file names", () => {
  it("are filesystem-safe and format-specific", () => {
    expect(exportFileName("Week 3: Trees/Graphs!", "cram")).toBe("Week-3-Trees-Graphs-import.txt");
    expect(exportFileName("Week 3", "anki")).toBe("Week-3-anki.txt");
    expect(exportFileName("???", "csv")).toBe("slidecram-deck.csv");
  });
});

/** Minimal RFC 4180 parser for the round-trip test. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" && text[i + 1] === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
    } else field += ch;
  }
  return rows;
}
