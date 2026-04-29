"use client";

import { memo } from "react";
import { ArrowUpRight, ShieldCheck, TrendingUp } from "lucide-react";

import type { YieldOpportunity } from "@/types/yield";

type YieldRecommendationsProps = {
  opportunities: YieldOpportunity[];
  isLoading: boolean;
  error: string | null;
  title?: string;
  subtitle?: string;
};

function formatMoney(value: number): string {
  if (!Number.isFinite(value)) return "$0.00";
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  });
}

function riskBadgeClass(opportunity: YieldOpportunity): string {
  if (opportunity.riskColor === "green") {
    return "border-[#1f644f] bg-[#103329] text-[#86f3c7]";
  }
  if (opportunity.riskColor === "yellow") {
    return "border-[#6b5b20] bg-[#342c12] text-[#f5d470]";
  }
  return "border-[#64313e] bg-[#331822] text-[#f5a7b9]";
}

function YieldRecommendationsView({
  opportunities,
  isLoading,
  error,
  title = "Invest Your Gains - Secure Yield Opportunities",
  subtitle = "Curated trusted protocols only, matched to assets you already hold.",
}: YieldRecommendationsProps) {
  return (
    <section className="rounded-2xl border border-[#273248] bg-[#121c2d] p-5">
      <header className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white sm:text-base">{title}</h2>
          <p className="mt-1 text-xs text-[#8a9aaa]">{subtitle}</p>
        </div>
        <TrendingUp className="h-5 w-5 text-[#38e6b0]" />
      </header>

      {isLoading && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <article
              key={`yield-skeleton-${idx}`}
              className="rounded-xl border border-[#273248] bg-[#0f1728] p-4"
            >
              <div className="h-4 w-2/3 animate-pulse rounded bg-[#1f2a41]" />
              <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-[#1f2a41]" />
              <div className="mt-4 h-8 w-full animate-pulse rounded bg-[#1f2a41]" />
              <div className="mt-2 h-8 w-full animate-pulse rounded bg-[#1f2a41]" />
            </article>
          ))}
        </div>
      )}

      {!isLoading && error && (
        <div className="rounded-xl border border-[#5a3140] bg-[#2b1f28] px-4 py-3 text-sm text-[#f7a0ad]">
          {error}
        </div>
      )}

      {!isLoading && !error && opportunities.length === 0 && (
        <div className="rounded-xl border border-[#273248] bg-[#0f1728] px-4 py-6 text-sm text-[#a8b6cb]">
          No idle assets detected - great job!
        </div>
      )}

      {!isLoading && !error && opportunities.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {opportunities.map((opportunity) => (
            <article
              key={`${opportunity.project}-${opportunity.symbol}`}
              className="rounded-xl border border-[#273248] bg-[#0f1728] p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-white">{opportunity.project}</p>
                  <p className="text-xs text-[#8a9aaa]">
                    {opportunity.symbol} · {opportunity.chain} · {opportunity.category}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold ${riskBadgeClass(opportunity)}`}
                >
                  <ShieldCheck className="h-3 w-3" />
                  Risk {Math.round(opportunity.riskScore)}
                </span>
              </div>

              <div className="mt-4 space-y-1 text-sm">
                <p className="text-[#d9e3f3]">
                  APY: <span className="font-semibold text-white">{opportunity.apy.toFixed(2)}%</span>
                </p>
                <p className="text-[#b8c6dd]">
                  Daily est.: <span className="text-white">{formatMoney(opportunity.projectedDailyUsd)}</span>
                </p>
                <p className="text-[#b8c6dd]">
                  Weekly est.: <span className="text-white">{formatMoney(opportunity.projectedWeeklyUsd)}</span>
                </p>
                <p className="text-[#8a9aaa]">TVL {formatMoney(opportunity.tvlUsd)}</p>
              </div>

              <a
                href={opportunity.deepLink}
                target="_blank"
                rel="noreferrer noopener"
                className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#2e4064] bg-[#111d33] text-xs font-semibold text-[#d6e2f8] hover:border-[#3b5280]"
              >
                Stake Now
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export const YieldRecommendations = memo(YieldRecommendationsView);
