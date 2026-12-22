import { strFromU8, unzipSync } from "fflate";
import type { PageText } from "@/lib/types";
import { MAX_BYTES, MAX_PAGES, PdfError } from "@/lib/pdf/extract";

/**
 * Reads the text of each slide in a .pptx, in the browser. A .pptx is a zip of
 * XML files; only the slides' text is unpacked, never pictures or notes.
 */

/** Most text XML we will unpack, so a tiny file can't expand to fill the memory. */
const MAX_UNPACKED = 50 * 1024 * 1024;

export const PPTX_ERRORS = {
  "too-large": "This file is over 25 MB. Compress its pictures in PowerPoint, or export it as a PDF with \"Minimum size\".",
  "too-many-pages": `This presentation has more than ${MAX_PAGES} slides. Split it into separate lectures and upload them one at a time.`,
  "no-text": "We couldn't find enough text in this presentation. If its slides are mostly pictures, export it as a PDF (File → Export → PDF) and upload that, so the pictures can be read too.",
  unreadable: "We couldn't read this file. Make sure it's a normal .pptx without a password. For an older .ppt, use File → Save As → .pptx in PowerPoint.",
} as const;

const fail = (code: keyof typeof PPTX_ERRORS) => new PdfError(code, PPTX_ERRORS[code]);

const NEEDED = /^ppt\/(presentation\.xml|_rels\/presentation\.xml\.rels|slides\/(_rels\/)?[^/]+\.(xml|rels)|diagrams\/data[^/]*\.xml)$/;
/** Placeholders that repeat on every slide and say nothing about the lecture. */
const FURNITURE = new Set(["sldNum", "ftr", "hdr", "dt"]);

const attr = (attrs: string, name: string) => decode(attrs.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`))?.slice(1).find((v) => v !== undefined) ?? "");

function decode(text: string): string {
  const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  return text.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (all, hex, dec, name) => {
    if (name) return named[name.toLowerCase()];
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });
}

/** Calls back for every tag and piece of text. Names come without their namespace prefix. */
function walk(xml: string, onTag: (name: string, kind: "open" | "close" | "empty", attrs: string, prefix: string) => void, onText: (text: string) => void = () => {}) {
  const token = /<(\/?)(?:([\w.-]+):)?([\w.-]+)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/g;
  for (const [, slash, prefix = "", name, attrs, text] of xml.matchAll(token)) {
    if (text !== undefined) onText(text);
    else onTag(name, slash ? "close" : attrs.endsWith("/") ? "empty" : "open", attrs, prefix);
  }
}

/** Relationship id → path inside the zip. `base` is the folder of the file that owns them. */
function relationships(xml: string | undefined, base: string): Map<string, string> {
  const map = new Map<string, string>();
  walk(xml ?? "", (name, kind, attrs) => {
    if (name !== "Relationship" || kind === "close") return;
    const target = attr(attrs, "Target");
    // URL resolves "../diagrams/data1.xml" and "/ppt/slides/slide1.xml" for us.
    if (URL.canParse(target, `zip://x/${base}`)) map.set(attr(attrs, "Id"), decodeURIComponent(new URL(target, `zip://x/${base}`).pathname.slice(1)));
  });
  return map;
}

/** Text of one slide (or SmartArt diagram): title first, one line per paragraph or table row. */
function slideText(xml: string, diagram: (relId: string) => string = () => ""): string {
  let title = "";
  let body = "";
  let shape = ""; // text of the shape being read
  let placeholder = "";
  let row: string[] = [];
  let beforeCell = "";
  let inText = false;
  let skip = ""; // tag whose contents are being ignored

  const endShape = () => {
    if (placeholder === "title" || placeholder === "ctrTitle") title += shape;
    else if (!FURNITURE.has(placeholder)) body += shape;
    shape = placeholder = "";
  };

  walk(
    xml,
    (name, kind, attrs, prefix) => {
      const open = kind === "open";
      if (skip) {
        if (name === skip && kind === "close") skip = "";
        return;
      }
      // Fallback repeats its shape as a picture; these fields are the slide number and date.
      if (open && (name === "Fallback" || (name === "fld" && /^(slidenum|datetime)/.test(attr(attrs, "type"))))) skip = name;
      else if (name === "t" && prefix !== "dgm") inText = open;
      else if (name === "ph") placeholder = placeholder || attr(attrs, "type");
      else if (name === "br" && kind !== "close") shape += "\n";
      else if (name === "p" && kind === "close") shape += "\n";
      else if (name === "tr" && open) row = [];
      else if (name === "tc" && open) [beforeCell, shape] = [shape, ""];
      else if (name === "tc" && kind === "close") {
        row.push(shape.replace(/\s+/g, " ").trim());
        shape = beforeCell;
      } else if (name === "tr" && kind === "close") shape += `${row.filter(Boolean).join(" | ")}\n`;
      else if (name === "relIds" && kind !== "close") shape += `${diagram(attr(attrs, "\\w+:dm"))}\n`;
      else if ((name === "sp" || name === "graphicFrame") && kind === "close") endShape();
    },
    (text) => {
      if (inText && !skip) shape += decode(text);
    },
  );
  endShape();
  return `${title}\n${body}`
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

export async function readPptx(data: ArrayBuffer | Uint8Array): Promise<{ totalPages: number; pages: PageText[] }> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (bytes.byteLength > MAX_BYTES) throw fail("too-large");

  try {
    let unpacked = 0;
    const files = unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        if (!NEEDED.test(name)) return false;
        unpacked += originalSize;
        if (unpacked > MAX_UNPACKED) throw fail("too-large");
        return true;
      },
    });
    const xml = (path: string) => (files[path] ? strFromU8(files[path]) : undefined);

    const presentation = xml("ppt/presentation.xml");
    if (!presentation) throw fail("unreadable");
    const targets = relationships(xml("ppt/_rels/presentation.xml.rels"), "ppt/");
    const paths: string[] = [];
    walk(presentation, (name, kind, attrs) => {
      if (name === "sldId" && kind !== "close") paths.push(targets.get(attr(attrs, "\\w+:id")) ?? "");
    });
    if (paths.length > MAX_PAGES) throw fail("too-many-pages");

    const pages = paths.map((path, i) => {
      const folder = path.slice(0, path.lastIndexOf("/") + 1);
      const links = relationships(xml(`${folder}_rels/${path.slice(folder.length)}.rels`), folder);
      return { page: i + 1, text: slideText(xml(path) ?? "", (id) => slideText(xml(links.get(id) ?? "") ?? "")) };
    });
    const letters = pages.reduce((n, p) => n + p.text.replace(/\s/g, "").length, 0);
    if (letters < Math.max(40, pages.length * 5)) throw fail("no-text");
    return { totalPages: pages.length, pages };
  } catch (err) {
    if (err instanceof PdfError) throw err;
    throw fail("unreadable");
  }
}
