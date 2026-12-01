"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-display text-3xl font-semibold">Something went wrong</h1>
      <p className="mt-3 text-muted">The server couldn&rsquo;t load this page. It&rsquo;s probably temporary.</p>
      <button type="button" onClick={reset} className="mt-6 rounded-full bg-accent px-4 py-2 font-medium text-accent-ink">
        Try again
      </button>
    </div>
  );
}
