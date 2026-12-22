/** Draws simple lecture slides as a PDF. Used for the sample deck and the eval lectures. */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type Slide = {
  title: string;
  bullets?: string[];
  subtitle?: string;
  /** Boxes joined by arrows, for diagram slides. */
  boxes?: string[];
};

export async function buildSlidesPdf(slides: Slide[], title: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setAuthor("SlideCram");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 960;
  const H = 540;
  const ink = rgb(0.11, 0.11, 0.1);
  const accent = rgb(0.23, 0.36, 0.86);

  const wrap = (text: string, size: number, max: number) => {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (regular.widthOfTextAtSize(next, size) > max && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };

  slides.forEach((s, i) => {
    const page = pdf.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - 8, width: W, height: 8, color: accent });
    page.drawText(`${i + 1}`, { x: W - 50, y: 24, size: 12, font: regular, color: rgb(0.5, 0.5, 0.5) });
    if (s.boxes) {
      page.drawText(s.title, { x: 60, y: H - 80, size: 30, font: bold, color: ink });
      const w = (W - 120) / s.boxes.length;
      s.boxes.forEach((label, b) => {
        const x = 60 + b * w;
        page.drawRectangle({ x, y: H / 2 - 40, width: w - 40, height: 80, borderColor: accent, borderWidth: 2 });
        page.drawText(label, { x: x + 10, y: H / 2 - 5, size: 14, font: regular, color: ink });
        if (b < s.boxes!.length - 1) page.drawLine({ start: { x: x + w - 40, y: H / 2 }, end: { x: x + w, y: H / 2 }, thickness: 2, color: ink });
      });
      return;
    }
    if (!s.bullets) {
      page.drawText(s.title, { x: 70, y: H / 2 + 10, size: 40, font: bold, color: ink });
      if (s.subtitle) page.drawText(s.subtitle, { x: 70, y: H / 2 - 30, size: 20, font: regular, color: rgb(0.35, 0.35, 0.35) });
      return;
    }
    page.drawText(s.title, { x: 60, y: H - 80, size: 30, font: bold, color: ink });
    let y = H - 135;
    const size = s.bullets.length > 4 ? 16 : 18;
    for (const b of s.bullets) {
      const lines = wrap(b, size, W - 160);
      page.drawCircle({ x: 72, y: y + size / 3, size: 3, color: accent });
      for (const l of lines) {
        page.drawText(l, { x: 88, y, size, font: regular, color: ink });
        y -= size * 1.35;
      }
      y -= size * 0.6;
    }
  });

  return pdf.save();
}
