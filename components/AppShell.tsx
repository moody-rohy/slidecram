"use client";

import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/**
 * Registers the service worker (offline study), offers "Install app" where
 * the browser supports it, and shows a small banner while offline.
 */
export function AppShell() {
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallEvent);
    };
    const onInstalled = () => setInstallEvent(null);
    const net = () => setOffline(!navigator.onLine);
    net();
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("online", net);
    window.addEventListener("offline", net);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", net);
      window.removeEventListener("offline", net);
    };
  }, []);

  return (
    <>
      {offline && (
        <div role="status" className="fixed inset-x-0 top-14 z-50 mx-auto w-max rounded-full bg-text px-4 py-2 text-sm text-bg shadow-lg">
          You&rsquo;re offline. Decks you&rsquo;ve opened before still work.
        </div>
      )}
      {installEvent && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-full bg-surface py-2 pl-5 pr-2 shadow-float">
          <span className="text-sm">Study offline from your home screen</span>
          <button
            type="button"
            onClick={async () => {
              await installEvent.prompt();
              setInstallEvent(null);
            }}
            className="rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-accent-ink"
          >
            Install app
          </button>
          <button type="button" onClick={() => setInstallEvent(null)} aria-label="Dismiss" className="rounded-full px-2 py-1 text-muted hover:text-text">
            ×
          </button>
        </div>
      )}
    </>
  );
}
