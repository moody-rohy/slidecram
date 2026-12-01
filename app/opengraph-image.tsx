import { ImageResponse } from "next/og";
import { OgFrame, OG_SIZE, ogFonts } from "@/lib/og/card";

export const alt = "SlideCram: lecture slides in, flashcards out";
export const size = OG_SIZE;
export const contentType = "image/png";

export const runtime = "nodejs";

export default async function Image() {
  return new ImageResponse(
    <OgFrame
      eyebrow="Free for students"
      title="Lecture slides in. Flashcards out."
      subtitle="Exam-ready cards in about a minute, each linked to its slide."
      card={{ front: "What is a queue?", back: "A First In, First Out collection where items leave in the order they arrived.", slide: 9 }}
    />,
    { ...size, fonts: await ogFonts() },
  );
}
