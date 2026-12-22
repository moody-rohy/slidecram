import { describe, expect, it } from "vitest";
import { strToU8, unzipSync, zipSync } from "fflate";
import { readPptx } from "@/lib/pptx/read";

const para = (...runs: string[]) => `<a:p>${runs.map((t) => `<a:r><a:rPr lang="en-US"/><a:t>${t}</a:t></a:r>`).join("")}</a:p>`;
const shape = (paragraphs: string, placeholder = "") =>
  `<p:sp><p:nvSpPr><p:cNvPr id="2" name="x"/><p:nvPr>${placeholder && `<p:ph type="${placeholder}"/>`}</p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/>${paragraphs}</p:txBody></p:sp>`;
const slide = (shapes: string) => `<?xml version="1.0"?><p:sld><p:cSld><p:spTree>${shapes}</p:spTree></p:cSld></p:sld>`;

/** Slides in showing order; `files` names the XML file each one is stored in. */
function pptx(slides: string[], files = slides.map((_, i) => `slides/slide${i + 1}.xml`)): Uint8Array {
  const entries: Record<string, Uint8Array> = {
    "ppt/presentation.xml": strToU8(`<p:presentation><p:sldMasterIdLst><p:sldMasterId id="1" r:id="rId99"/></p:sldMasterIdLst><p:sldIdLst>${files.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join("")}</p:sldIdLst></p:presentation>`),
    // Attribute order and absolute targets both vary between programs.
    "ppt/_rels/presentation.xml.rels": strToU8(`<Relationships>${files.map((f, i) => (i % 2 ? `<Relationship Target="/ppt/${f}" Id="rId${i + 1}" Type="t"/>` : `<Relationship Id="rId${i + 1}" Type="t" Target="${f}"/>`)).join("")}</Relationships>`),
    "ppt/media/image1.png": new Uint8Array(50),
  };
  slides.forEach((s, i) => (entries[`ppt/${files[i]}`] = strToU8(s)));
  return zipSync(entries);
}
const filler = "Enough words on this slide to count as readable text.";
const read = async (...slides: string[]) => (await readPptx(pptx(slides))).pages.map((p) => p.text);

describe("reading a .pptx", () => {
  it("follows the order the slides are shown in, not the file names", async () => {
    const data = pptx(["First", "Second", "Third"].map((t) => slide(shape(para(`${t} ${filler}`)))), ["slides/slide10.xml", "slides/slide2.xml", "slides/slide1.xml"]);
    const { totalPages, pages } = await readPptx(data);
    expect(totalPages).toBe(3);
    expect(pages.map((p) => [p.page, p.text.split(" ")[0]])).toEqual([[1, "First"], [2, "Second"], [3, "Third"]]);
  });

  it("joins runs, keeps paragraphs and line breaks, and decodes symbols", async () => {
    const [text] = await read(slide(shape(`${para("Sta", "ck &amp; queue")}<a:p><a:r><a:t>x &lt; y</a:t></a:r><a:br/><a:r><a:t>caf&#233; &#x3C0;</a:t></a:r></a:p>${para(filler)}`)));
    expect(text).toBe(`Stack & queue\nx < y\ncafé π\n${filler}`);
  });

  it("puts the title first and drops slide numbers, dates and footers", async () => {
    const [text] = await read(slide(shape(para(filler)) + shape(para("12"), "sldNum") + shape(para("Dr. Someone"), "ftr") + shape(para("22/12/2026"), "dt") + shape(para("Agenda"), "title")));
    expect(text).toBe(`Agenda\n${filler}`);
  });

  it("reads tables row by row, grouped shapes and equations", async () => {
    const cell = (t: string) => `<a:tc><a:txBody>${para(t)}</a:txBody></a:tc>`;
    const table = `<p:graphicFrame><a:graphic><a:tbl><a:tr h="1">${cell("TCP")}${cell("Reliable")}</a:tr><a:tr h="1">${cell("UDP")}${cell("Fast")}</a:tr></a:tbl></a:graphic></p:graphicFrame>`;
    const equation = shape(`<a:p><a14:m><m:oMath><m:r><m:t>E=mc</m:t></m:r></m:oMath></a14:m></a:p>`);
    const [text] = await read(slide(`${table}<p:grpSp><p:grpSpPr/>${shape(para(filler))}</p:grpSp><mc:AlternateContent><mc:Choice>${equation}</mc:Choice><mc:Fallback>${shape(para("picture of equation"))}</mc:Fallback></mc:AlternateContent>`));
    expect(text).toBe(`TCP | Reliable\nUDP | Fast\n${filler}\nE=mc`);
  });

  it("reads SmartArt, which is stored in its own file", async () => {
    const zip = unzipSync(pptx([slide(`<p:graphicFrame><a:graphic><dgm:relIds r:dm="rId7" r:lo="rId8"/></a:graphic></p:graphicFrame>${shape(para(filler))}`)]));
    zip["ppt/slides/_rels/slide1.xml.rels"] = strToU8(`<Relationships><Relationship Id="rId7" Target="../diagrams/data1.xml"/></Relationships>`);
    zip["ppt/diagrams/data1.xml"] = strToU8(["Plan", "Build"].map((t) => `<dgm:pt><dgm:t><a:bodyPr/>${para(t)}</dgm:t></dgm:pt>`).join(""));
    expect((await readPptx(zipSync(zip))).pages[0].text).toBe(`Plan\nBuild\n${filler}`);
  });

  it("isn't confused by symbols in picture descriptions", async () => {
    expect(await read(slide(`<p:pic><p:cNvPr id="3" descr="a > b"/></p:pic>${shape(para(filler))}`))).toEqual([filler]);
  });

  it("keeps the numbering when a slide has only a picture", async () => {
    expect(await read(slide(shape(para(filler))), slide("<p:pic/>"), slide(shape(para("Last"))))).toEqual([filler, "", "Last"]);
  });
});

describe("files it can't read", () => {
  it("explains old, password-protected or broken files", async () => {
    for (const bytes of [[0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3], [1, 2, 3], [...zipSync({ "word/document.xml": strToU8("<x/>") })]])
      await expect(readPptx(new Uint8Array(bytes))).rejects.toMatchObject({ code: "unreadable", message: expect.stringContaining(".pptx") });
  });

  it("points to PDF when there is no text", async () => {
    await expect(readPptx(pptx([slide("<p:pic/>")]))).rejects.toMatchObject({ code: "no-text", message: expect.stringContaining("PDF") });
  });

  it("refuses too many slides, big files, and small files that unpack to something huge", async () => {
    await expect(readPptx(pptx(Array.from({ length: 151 }, () => slide(shape(para(filler))))))).rejects.toMatchObject({ code: "too-many-pages" });
    await expect(readPptx(new Uint8Array(25 * 1024 * 1024 + 1))).rejects.toMatchObject({ code: "too-large" });
    await expect(readPptx(pptx([slide(shape(para("a".repeat(60 * 1024 * 1024))))]))).rejects.toMatchObject({ code: "too-large" });
  });
});
