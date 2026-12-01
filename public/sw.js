/* SlideCram service worker: makes the app installable and lets you study
   decks you've already opened while offline.
   - App code (/_next/static, fonts, icons): cache-first (files are content-hashed).
   - Pages and deck data: network-first, falling back to the last copy saved.
   - Generating, editing and uploads always go to the network. */
const VERSION = "v1";
const STATIC = `slidecram-static-${VERSION}`;
const PAGES = `slidecram-pages-${VERSION}`;
const PRECACHE = ["/", "/deck/example", "/deck/example/study"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((c) => c.addAll(PRECACHE))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![STATIC, PAGES].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const OFFLINE_HTML = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · SlideCram</title>
<body style="font-family:-apple-system,system-ui,sans-serif;background:#f5f5f7;color:#1d1d1f;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:24px">
<div><h1 style="font-size:32px;margin:0 0 8px">You're offline.</h1><p style="color:#6e6e73;max-width:28rem">This page hasn't been saved on this device yet. Decks you've opened before still work offline, so go back and open one of those.</p>
<p><a href="/" style="color:#0071e3">Go to your decks</a></p></div></body>`;

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") && !url.pathname.startsWith("/api/decks/")) return;

  const isStatic = url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || /\.(woff2?|png|svg|ico)$/.test(url.pathname);
  if (isStatic) {
    event.respondWith(
      caches.open(STATIC).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  // Pages, React Server Component payloads and deck JSON: network first.
  event.respondWith(
    (async () => {
      const cache = await caches.open(PAGES);
      try {
        const res = await fetch(req);
        if (res.ok && res.type === "basic") cache.put(req, res.clone());
        return res;
      } catch {
        const hit = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }));
        if (hit) return hit;
        if (req.mode === "navigate") return new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } });
        return Response.error();
      }
    })(),
  );
});
