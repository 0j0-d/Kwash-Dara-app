import Link from "next/link";

import { BottomCtaBand, GhostCta, GradientText, PrimaryCta, SectionBadge } from "@/components/marketing/ui";

const features = [
  {
    title: "All wallets, aggregated",
    body: "Per-wallet or “all wallets” scope. Filter, group, hide dust.",
  },
  {
    title: "Multi-chain native",
    body: "EVM, L1/L2s, Solana, Bitcoin (incl. Ordinals), Sui — first-class, not bolted on.",
  },
  {
    title: "Live activity feed",
    body: "Swaps, sends, receives, approvals — across chains, in one timeline.",
  },
  {
    title: "NFTs valued properly",
    body: "Floor, last sale, or combined valuation — your choice, per-collection.",
  },
  {
    title: "Holdings & allocation",
    body: "Per-token table, per-chain breakdown, allocation donut, sparklines.",
  },
  {
    title: "Read-only by design",
    body: "Public addresses only. No keys, no signatures, no surface area.",
  },
] as const;

const related = ["Fractionalise", "Invest", "Open dashboard"] as const;

export function MarketingPortfolio() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pb-12 pt-10 sm:px-6 lg:px-8 lg:pb-16 lg:pt-14">
        <SectionBadge>Portfolio</SectionBadge>
        <h1 className="mt-6 max-w-3xl text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.25rem]">
          See every wallet, <GradientText>every chain.</GradientText>
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#9ca3af] sm:text-lg">
          Dumore stitches your read-only addresses into one portfolio — tokens, NFTs, balances, prices and history in one
          quiet place.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <PrimaryCta href="/dashboard">Try it in the app →</PrimaryCta>
          <GhostCta href="/pricing">Pricing</GhostCta>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400/90">Problem</p>
            <p className="mt-3 text-sm leading-relaxed text-[#d1d5db] sm:text-base">
              Crypto sprawls across 8 wallets, 4 exchanges, 3 chains, and a spreadsheet that&apos;s never right.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400/90">Solution</p>
            <p className="mt-3 text-sm leading-relaxed text-[#d1d5db] sm:text-base">
              Add any address. Dumore syncs balances, prices, NFTs and activity from EVM, Solana, Bitcoin and Sui —
              aggregated to a single line.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-white/[0.06] bg-[#05060d]/80 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ title, body }) => (
              <div
                key={title}
                className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 transition hover:border-[#6366f1]/25"
              >
                <div className="h-9 w-9 rounded-full bg-[#6366f1]/20 ring-1 ring-[#6366f1]/30" />
                <h3 className="mt-4 text-lg font-semibold text-white">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#9ca3af]">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <p className="text-sm font-medium text-[#6b7280]">Related:</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {related.map((label) => (
            <Link
              key={label}
              href={label === "Open dashboard" ? "/dashboard" : `/${label.toLowerCase().replace(" ", "")}`}
              className="rounded-full border border-white/15 px-4 py-2 text-xs font-medium text-[#d1d5db] transition hover:border-white/25 hover:bg-white/[0.04]"
            >
              {label}
            </Link>
          ))}
        </div>
      </section>

      <BottomCtaBand />
    </>
  );
}
