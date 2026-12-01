import type { ReactElement } from "react";

/** Shared look for Open Graph images: Apple-grey canvas, white card, blue accent. */
export const OG_SIZE = { width: 1200, height: 630 };

export function OgFrame({ eyebrow, title, subtitle, card }: { eyebrow: string; title: string; subtitle: string; card?: { front: string; back: string; slide: number } }): ReactElement {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", background: "#f5f5f7", padding: 64, fontFamily: "Inter", color: "#1d1d1f" }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: card ? 560 : 1072 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 700 }}>
          <div style={{ width: 44, height: 32, borderRadius: 8, background: "#0071e3", display: "flex" }} />
          SlideCram
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 26, color: "#6e6e73", marginBottom: 12 }}>{eyebrow}</div>
          <div style={{ fontSize: title.length > 40 ? 52 : 64, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>{title}</div>
          <div style={{ fontSize: 28, color: "#6e6e73", marginTop: 20 }}>{subtitle}</div>
        </div>
        <div style={{ fontSize: 22, color: "#0071e3" }}>slidecram.vercel.app</div>
      </div>
      {card && (
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center", position: "relative" }}>
          <div style={{ position: "absolute", width: 440, height: 300, borderRadius: 36, background: "#e8e8ed", transform: "rotate(-6deg) translate(-20px, 10px)", display: "flex" }} />
          <div
            style={{
              width: 440,
              height: 300,
              borderRadius: 36,
              background: "#ffffff",
              boxShadow: "0 30px 60px -20px rgba(0,0,0,0.3)",
              padding: 36,
              display: "flex",
              flexDirection: "column",
              transform: "rotate(4deg)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20, color: "#6e6e73" }}>
              <span>Term</span>
              <span style={{ background: "#e8f2fd", color: "#0071e3", borderRadius: 999, padding: "4px 14px" }}>Slide {card.slide}</span>
            </div>
            <div style={{ fontSize: 38, fontWeight: 700, marginTop: "auto", lineHeight: 1.1 }}>{card.front}</div>
            <div style={{ fontSize: 20, color: "#6e6e73", marginTop: 10, lineHeight: 1.35 }}>{card.back.length > 110 ? `${card.back.slice(0, 107)}…` : card.back}</div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Inter (OFL licence) for OG images; Satori needs woff/ttf, not woff2. */
export async function ogFonts() {
  const { readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  // Bundled on Vercel via outputFileTracingIncludes in next.config.ts.
  const dir = join(process.cwd(), "lib/og/fonts");
  const [regular, bold] = await Promise.all([readFile(join(dir, "Inter-Regular.woff")), readFile(join(dir, "Inter-Bold.woff"))]);
  return [
    { name: "Inter", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "Inter", data: bold, weight: 700 as const, style: "normal" as const },
  ];
}
