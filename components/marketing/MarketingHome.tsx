import Link from "next/link";
import { LineChart, Sparkles, TrendingUp, Wallet } from "lucide-react";

import { BottomCtaBand, GhostCta, GradientText, PrimaryCta, SectionBadge } from "@/components/marketing/ui";

function PreviewMock() {
  const nav = ["Home", "Tokens", "Chains", "Portfolio", "NFT", "DeFi", "Settings"] as const;
  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0a0c16] p-4 shadow-[0_0_100px_rgba(99,102,241,0.22),inset_0_1px_0_rgba(255,255,255,0.06)] sm:p-5 lg:p-6">
      <div className="pointer-events-none absolute -right-24 top-0 h-72 w-72 rounded-full bg-[#6366f1]/12 blur-3xl" />
      <div className="relative flex min-h-[min(22rem,70vw)] flex-col gap-4 sm:min-h-[26rem] lg:min-h-[28.5rem]">
        <div className="flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-black/35 px-3 sm:h-11">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#6b7280]/80" />
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#6b7280]/60" />
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#6b7280]/40" />
          <div className="ml-2 flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/5 bg-[#070912] px-3 py-1.5">
            <span className="text-[10px] text-[#6b7280] sm:text-xs">app.dumore.io</span>
            <span className="truncate text-[10px] text-[#4b5563] sm:text-xs">/dashboard</span>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 gap-3 sm:gap-4">
          <div className="hidden w-[7.5rem] shrink-0 flex-col gap-1 rounded-2xl border border-white/5 bg-[#060810] p-2.5 sm:flex md:w-36 md:p-3">
            <p className="mb-1 px-1 text-[9px] font-semibold uppercase tracking-wider text-[#52525b]">Menu</p>
            {nav.map((l) => (
              <div
                key={l}
                className={`rounded-xl px-2.5 py-2 text-[11px] font-medium md:px-3 md:text-xs ${
                  l === "Home" ? "bg-white/[0.12] text-white ring-1 ring-white/10" : "text-[#9ca3af]"
                }`}
              >
                {l}
              </div>
            ))}
          </div>

          <div className="min-w-0 flex-1 space-y-3 sm:space-y-4">
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {["Total value", "Net worth", "24h"].map((t, i) => (
                <div key={t} className="rounded-2xl border border-white/5 bg-white/[0.04] p-3 sm:p-4">
                  <p className="text-[10px] font-medium text-[#9ca3af] sm:text-xs">{t}</p>
                  <p className={`mt-2 text-lg font-semibold tracking-tight sm:text-xl ${i === 2 ? "text-emerald-400" : "text-white"}`}>
                    {i === 0 ? "$128.4k" : i === 1 ? "$121.2k" : "+2.41%"}
                  </p>
                  <p className="mt-1 text-[9px] text-[#6b7280] sm:text-[10px]">All wallets</p>
                </div>
              ))}
            </div>

            <div className="flex flex-1 flex-col rounded-2xl border border-white/5 bg-gradient-to-b from-[#14162a] to-[#070912] p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white sm:text-sm">30D performance</p>
                <div className="flex gap-1">
                  {["7D", "30D", "90D"].map((r) => (
                    <span
                      key={r}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium sm:px-2.5 sm:text-xs ${
                        r === "30D" ? "bg-[#6366f1]/25 text-[#c4b5fd]" : "text-[#6b7280]"
                      }`}
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </div>
              <div className="mt-3 min-h-[10rem] flex-1 rounded-xl border border-white/[0.06] bg-[linear-gradient(180deg,rgba(99,102,241,0.2),transparent_55%)] sm:min-h-[12rem] lg:min-h-[14rem]">
                <svg viewBox="0 0 400 140" className="h-full w-full" preserveAspectRatio="none" aria-hidden>
                  <defs>
                    <linearGradient id="mheroHomePreviewStroke" x1="0" x2="1" y1="0" y2="0">
                      <stop offset="0%" stopColor="#6366f1" />
                      <stop offset="55%" stopColor="#8b5cf6" />
                      <stop offset="100%" stopColor="#d946ef" />
                    </linearGradient>
                    <linearGradient id="mheroHomePreviewFill" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="rgba(99,102,241,0.35)" />
                      <stop offset="100%" stopColor="rgba(217,70,239,0.02)" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M0,95 C50,110 80,40 130,55 S220,20 280,45 S360,25 400,35 L400,140 L0,140 Z"
                    fill="url(#mheroHomePreviewFill)"
                  />
                  <path
                    d="M0,95 C50,110 80,40 130,55 S220,20 280,45 S360,25 400,35"
                    fill="none"
                    stroke="url(#mheroHomePreviewStroke)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>

            <div className="hidden rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-3 py-2.5 sm:block">
              <p className="text-[10px] font-medium text-[#9ca3af] md:text-xs">Holdings</p>
              <div className="mt-2 flex gap-2">
                <div className="h-8 flex-1 rounded-lg bg-white/5" />
                <div className="h-8 flex-1 rounded-lg bg-white/5" />
                <div className="h-8 w-16 rounded-lg bg-white/5" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const fourThings = [
  {
    title: "Track",
    icon: Wallet,
    body: "Every wallet, every chain, every token & NFT — aggregated in real-time.",
  },
  {
    title: "Yield",
    icon: TrendingUp,
    body: "Surface live DeFi yield, staking, and LP positions across the chains you already hold.",
  },
  {
    title: "Fractionalise",
    icon: Sparkles,
    body: "Unlock liquidity from your assets via on-chain fractional ownership.",
  },
  {
    title: "Invest",
    icon: LineChart,
    body: "Pair self-custody with broker-led long-term investments.",
  },
] as const;

const steps = [
  {
    n: "1",
    title: "Connect read-only",
    body: "Add any wallet address — EVM, Solana, Bitcoin, Sui. We never touch your keys.",
  },
  {
    n: "2",
    title: "See the whole picture",
    body: "Live values, P&L, NFTs, allocation, and a clean activity feed across every chain.",
  },
  {
    n: "3",
    title: "Compound & grow",
    body: "Surface yield opportunities, fractionalise illiquid assets, route long-term capital to brokers.",
  },
] as const;

const quotes = [
  {
    q: "Finally, a portfolio app that doesn't give me a headache.",
    who: "Ingrid Solheim",
    role: "Founder, QSL Capital",
  },
  {
    q: "I see every staking position and LP across four chains in one screen.",
    who: "Mathias H",
    role: "Independent trader",
  },
  {
    q: "Fractionalising my real estate token bag was finally painless.",
    who: "Aleks G",
    role: "Web3 PM",
  },
] as const;

export function MarketingHome() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 lg:px-8 lg:pb-24 lg:pt-16">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12 xl:gap-16">
          <div className="lg:col-span-5">
            <SectionBadge>
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              The crypto super-app
            </SectionBadge>
            <h1 className="mt-6 text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.25rem]">
              Oversee your assets and finance <GradientText>in one place</GradientText>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#9ca3af] sm:text-lg">
              Dumore aggregates every chain, surfaces yield opportunities, unlocks liquidity from your assets, and helps
              you invest long-term — without the chaos.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <PrimaryCta href="/dashboard">Open dashboard preview</PrimaryCta>
              <GhostCta href="/portfolio">See how it works</GhostCta>
            </div>
            <p className="mt-6 text-xs text-[#6b7280] sm:text-sm">
              <span className="text-[#9ca3af]">EVM · Solana · Bitcoin · Sui</span>
              <span className="mx-2 text-[#4b5563]">·</span>
              <span className="text-[#9ca3af]">NOK · USD · EUR · GBP</span>
            </p>
          </div>
          <div className="lg:col-span-7">
            <PreviewMock />
          </div>
        </div>
      </section>

      <section className="border-y border-white/[0.06] bg-[#05060d]/80 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Four things, one app.</h2>
          <p className="mt-2 max-w-xl text-sm text-[#9ca3af] sm:text-base">
            Built for people who want clarity, not another tab.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {fourThings.map(({ title, icon: Icon, body }) => (
              <div
                key={title}
                className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 transition hover:border-[#6366f1]/30 hover:bg-white/[0.04]"
              >
                <div className="grid h-10 w-10 place-items-center rounded-full bg-[#6366f1]/15">
                  <Icon className="h-5 w-5 text-[#a5b4fc]" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-white">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#9ca3af]">{body}</p>
                <Link href="/portfolio" className="mt-4 inline-flex text-sm font-medium text-[#a5b4fc] hover:text-white">
                  Learn more →
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          {[
            ["14 chains", "Aggregated natively"],
            ["120k+", "Tokens priced"],
            ["Live", "Yield discovery"],
            ["100%", "Self-custody"],
          ].map(([big, small]) => (
            <div key={small} className="text-center sm:text-left">
              <p className="text-2xl font-bold text-[#a5b4fc] sm:text-3xl">{big}</p>
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">{small}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-[#05060d]/80 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">How Dumore works</h2>
          <p className="mt-2 text-sm text-[#9ca3af] sm:text-base">Three quiet steps. No spreadsheets.</p>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {steps.map((s) => (
              <div key={s.n} className="relative rounded-2xl border border-white/10 bg-white/[0.02] p-6">
                <span className="absolute right-4 top-4 text-3xl font-bold text-white/[0.06]">#{s.n}</span>
                <h3 className="text-lg font-semibold text-white">{s.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-[#9ca3af]">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid gap-4 md:grid-cols-3">
          {quotes.map(({ q, who, role }) => (
            <div key={who} className="rounded-2xl border border-white/10 bg-white/[0.02] p-6">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <p className="mt-4 text-sm font-semibold leading-relaxed text-white sm:text-base">&ldquo;{q}&rdquo;</p>
              <p className="mt-4 text-xs text-[#6b7280]">
                <span className="font-medium text-[#9ca3af]">{who}</span>
                <br />
                {role}
              </p>
            </div>
          ))}
        </div>
      </section>

      <BottomCtaBand />
    </>
  );
}
