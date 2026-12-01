"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ThemeToggle } from "./ThemeToggle";

/**
 * Translucent, sticky header: content scrolls underneath a blurred material.
 * Instead of a permanent hard divider, a soft edge appears only once content
 * actually scrolls under it (apple-design §12, "scroll edge effects").
 */
export function SiteHeader() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const nav = [
    { href: "/deck/example", label: "Example deck", short: "Example", active: pathname?.startsWith("/deck/example") },
    { href: "/about", label: "About", short: "About", active: pathname === "/about" },
  ];

  return (
    <header data-scrolled={scrolled || undefined} className="glass sticky top-0 z-40">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5" aria-label="Main">
        <Link href="/" className="flex items-center gap-2 rounded-lg font-display text-xl font-bold tracking-[-0.02em]" aria-current={pathname === "/" ? "page" : undefined}>
          <Logo />
          SlideCram
        </Link>
        <div className="flex items-center gap-1 text-sm">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={n.active ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 font-medium ${n.active ? "bg-surface-2 text-text" : "text-muted hover:text-text"}`}
            >
              <span className="sm:hidden">{n.short}</span>
              <span className="hidden sm:inline">{n.label}</span>
            </Link>
          ))}
          <ThemeToggle />
        </div>
      </nav>
    </header>
  );
}

function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
      <rect x="3" y="7" width="20" height="15" rx="3" fill="var(--accent)" opacity="0.35" />
      <rect x="9" y="10" width="20" height="15" rx="3" fill="var(--accent)" />
      <path d="M14 17.5h10M14 21h6" stroke="var(--accent-ink)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
