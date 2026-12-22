import { SITE_URL } from "@/lib/seo/site";

/** Schema.org data so search engines understand SlideCram is a free web app. */
export function StructuredData() {
  const data = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "SlideCram",
    url: SITE_URL,
    description:
      "Upload lecture slides (PDF or PowerPoint) and get exam-ready flashcards, each linked to the slide it came from. Study with spaced repetition or export to Anki, Quizlet or CSV.",
    applicationCategory: "EducationalApplication",
    operatingSystem: "Any (web browser)",
    browserRequirements: "Requires JavaScript",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    featureList: [
      "Lecture slides (PDF or PowerPoint) to flashcards",
      "Spaced repetition review",
      "Memorize and test modes",
      "Fill-in-the-blank cards",
      "Scanned slide and diagram reading",
      "Export to Anki, Quizlet and CSV",
    ],
    author: { "@type": "Person", name: "Mohamed Dewidar", url: "https://moody-rohy.github.io" },
  };
  return (
    <script
      type="application/ld+json"
      // JSON.stringify output is safe here: no user input, and "<" is escaped below.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
