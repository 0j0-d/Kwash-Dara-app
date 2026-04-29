import Link from "next/link";
import { Rocket } from "lucide-react";

export function MarketingFooter() {
  return (
    <footer className="border-t border-white/[0.06] bg-[#05060d]">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-lg text-white outline-offset-2 transition hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#6366f1]"
              aria-label="Dumore — Home"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#6366f1] to-[#a855f7]">
                <Rocket className="h-4 w-4 text-white" />
              </span>
              <span className="text-lg font-semibold">Dumore</span>
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#9ca3af]">
              One calm place for your whole crypto life. Track every chain, fractionalise assets, invest long-term.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6b7280]">Product</p>
            <ul className="mt-4 space-y-2 text-sm text-[#9ca3af]">
              <li>
                <Link href="/portfolio" className="hover:text-white">
                  Portfolio
                </Link>
              </li>
              <li>
                <Link href="/fractionalise" className="hover:text-white">
                  Fractionalise
                </Link>
              </li>
              <li>
                <Link href="/invest" className="hover:text-white">
                  Invest
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6b7280]">Company</p>
            <ul className="mt-4 space-y-2 text-sm text-[#9ca3af]">
              <li>
                <Link href="/about" className="hover:text-white">
                  About
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="hover:text-white">
                  Pricing
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-white">
                  Contact
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6b7280]">App</p>
            <ul className="mt-4 space-y-2 text-sm text-[#9ca3af]">
              <li>
                <Link href="/dashboard" className="hover:text-white">
                  Dashboard
                </Link>
              </li>
              <li>
                <Link href="/dashboard?section=portfolio" className="hover:text-white">
                  Portfolio
                </Link>
              </li>
              <li>
                <Link href="/dashboard?section=nft" className="hover:text-white">
                  NFTs
                </Link>
              </li>
              <li>
                <Link href="/dashboard?section=settings" className="hover:text-white">
                  Settings
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-2 border-t border-white/[0.06] pt-8 text-xs text-[#6b7280] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Dumore. All rights reserved.</p>
          <p className="text-[#9ca3af]">Built for traders who want clarity, not chaos.</p>
        </div>
      </div>
    </footer>
  );
}
