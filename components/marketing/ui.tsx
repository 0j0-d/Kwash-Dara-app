import Link from "next/link";
import type { ReactNode } from "react";

export function SectionBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-[#c4b5fd]">
      {children}
    </span>
  );
}

export function GradientText({ children }: { children: ReactNode }) {
  return (
    <span className="bg-gradient-to-r from-[#6366f1] via-[#8b5cf6] to-[#d946ef] bg-clip-text text-transparent">
      {children}
    </span>
  );
}

export function PrimaryCta({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center justify-center rounded-full bg-gradient-to-r from-[#6366f1] to-[#7c3aed] px-6 py-3 text-sm font-semibold text-white shadow-[0_0_32px_rgba(99,102,241,0.35)] transition hover:opacity-95"
    >
      {children}
    </Link>
  );
}

export function GhostCta({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center justify-center rounded-full border border-white/15 bg-transparent px-6 py-3 text-sm font-semibold text-white transition hover:border-white/25 hover:bg-white/[0.04]"
    >
      {children}
    </Link>
  );
}

export function BottomCtaBand() {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
      <div className="relative overflow-hidden rounded-3xl border border-[#6366f1]/30 bg-gradient-to-br from-[#12122a] to-[#0a0a14] p-8 shadow-[0_0_80px_rgba(99,102,241,0.12)] sm:p-12">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#6366f1]/20 blur-3xl" />
        <div className="relative max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Bring your <GradientText>whole crypto life</GradientText> together.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#9ca3af] sm:text-base">
            Track every chain, surface every yield opportunity, unlock liquidity from your assets, and invest long-term
            — all in one place.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <PrimaryCta href="/dashboard">Open dashboard →</PrimaryCta>
            <GhostCta href="/pricing">See pricing</GhostCta>
          </div>
        </div>
      </div>
    </section>
  );
}
