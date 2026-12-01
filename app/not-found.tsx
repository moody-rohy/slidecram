import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-display text-3xl font-semibold">Deck not found</h1>
      <p className="mt-3 text-muted">This link may be wrong, or the deck was deleted automatically after 30 days.</p>
      <Link href="/" className="mt-6 inline-block rounded-full bg-accent px-4 py-2 font-medium text-accent-ink">
        Make a new deck
      </Link>
    </div>
  );
}
