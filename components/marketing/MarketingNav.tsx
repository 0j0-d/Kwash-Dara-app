"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Rocket } from "lucide-react";

const links = [
  { href: "/portfolio", label: "Portfolio" },
  { href: "/fractionalise", label: "Fractionalise" },
  { href: "/invest", label: "Invest" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
] as const;

export function MarketingNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#070712]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-lg text-white outline-offset-2 transition hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#6366f1]"
          aria-label="Dumore — Home"
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#6366f1] to-[#a855f7] shadow-[0_0_24px_rgba(99,102,241,0.35)]">
            <Rocket className="h-4 w-4 text-white" />
          </span>
          <span className="text-lg font-semibold tracking-tight">Dumore</span>
        </Link>

        <nav className="-mx-1 flex max-w-[min(100%,28rem)] flex-1 items-center gap-0.5 overflow-x-auto px-1 md:max-w-none md:flex-none md:justify-center">
          {links.map(({ href, label }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`shrink-0 rounded-lg px-2.5 py-2 text-xs font-medium transition sm:px-3 sm:text-sm ${
                  active
                    ? "text-white"
                    : "text-[#9ca3af] hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/about"
            className="hidden text-sm font-medium text-[#9ca3af] transition hover:text-white sm:inline"
          >
            Contact
          </Link>
          <Link
            href="/dashboard"
            className="rounded-full bg-[#5d5cff] px-4 py-2 text-sm font-semibold text-white shadow-[0_0_20px_rgba(93,92,255,0.35)] transition hover:bg-[#6f6eff]"
          >
            Launch app
          </Link>
        </div>
      </div>
    </header>
  );
}
