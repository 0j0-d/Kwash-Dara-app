"use client";

import { useMemo, useState } from "react";

import { daysForPnlRange, estimateForwardPercentFrom24h, type PnlRangeQuery } from "@/lib/pnlRange";

type PnlRow = {
  id: string;
  token: string;
  tokenName: string;
  chain: string;
  wallet: string;
  change24h: number;
  firstBuyAt: string | null;
  firstBuyPriceUsd: number | null;
  firstBuyQuantity: number | null;
  currentPriceUsd: number | null;
  investedUsd: number;
  currentValueUsd: number;
  pnlUsdLifetime: number;
  pnlPercentLifetime: number;
  pnlUsd: number;
  pnlPercent: number;
  valueAtPeriodStartUsd?: number | null;
  range?: PnlRangeQuery;
};

type PnlSummary = {
  totalInvestedUsd: number;
  totalCurrentUsd: number;
  totalPnlUsd: number;
  totalPnlPercent: number;
  winRate: number;
  avgRoi: number;
  tokenCount: number;
};

type PnlTableProps = {
  rows: PnlRow[];
  summary: PnlSummary | null;
  isLoading?: boolean;
  range: PnlRangeQuery;
  onRangeChange: (range: PnlRangeQuery) => void;
  currency?: string;
};

const RANGE_OPTIONS: PnlRangeQuery[] = ["7D", "30D", "90D", "180D", "1Y", "All"];

function usd(value: number, currency: string): string {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  });
}

function fmtDate(value: string | null): string {
  if (!value) return "—";
  const t = Date.parse(value);
  if (!Number.isFinite(t)) return "—";
  return new Date(t).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

export function PnlTable({
  rows,
  summary,
  isLoading = false,
  range,
  onRangeChange,
  currency = "USD",
}: PnlTableProps) {
  const [walletFilter, setWalletFilter] = useState<string>("All");
  const [chainFilter, setChainFilter] = useState<string>("All");
  const [view, setView] = useState<"realized" | "unrealized">("realized");

  const wallets = useMemo(() => ["All", ...Array.from(new Set(rows.map((r) => r.wallet))).sort()], [rows]);
  const chains = useMemo(() => ["All", ...Array.from(new Set(rows.map((r) => r.chain))).sort()], [rows]);

  const filteredRows = useMemo(
    () =>
      rows.filter((row) => {
        if (walletFilter !== "All" && row.wallet !== walletFilter) return false;
        if (chainFilter !== "All" && row.chain !== chainFilter) return false;
        return true;
      }),
    [rows, walletFilter, chainFilter]
  );

  const displayedRows = useMemo(
    () =>
      filteredRows.map((row) => {
        const days = daysForPnlRange(range);
        const projectedRangePercent = estimateForwardPercentFrom24h(row.change24h, days);
        const projectedCurrentValue = Math.max(0, row.currentValueUsd * (1 + projectedRangePercent / 100));
        const projectedPnlUsd = projectedCurrentValue - row.investedUsd;
        const projectedPnlPercent = row.investedUsd > 0 ? (projectedPnlUsd / row.investedUsd) * 100 : 0;

        return {
          ...row,
          displayCurrentValueUsd: view === "realized" ? row.currentValueUsd : projectedCurrentValue,
          displayPnlUsd: view === "realized" ? row.pnlUsd : projectedPnlUsd,
          displayPnlPercent: view === "realized" ? row.pnlPercent : projectedPnlPercent,
        };
      }),
    [filteredRows, range, view]
  );

  const computedSummary = useMemo(() => {
    if (displayedRows.length === 0) return null;
    const totalInvestedUsd = displayedRows.reduce((sum, r) => sum + r.investedUsd, 0);
    const totalCurrentUsd = displayedRows.reduce((sum, r) => sum + r.displayCurrentValueUsd, 0);
    const totalPnlUsd = displayedRows.reduce((sum, r) => sum + r.displayPnlUsd, 0);
    const tokenCount = displayedRows.length;
    const winners = displayedRows.filter((r) => r.displayPnlUsd > 0).length;
    const avgRoi = displayedRows.reduce((sum, r) => sum + r.displayPnlPercent, 0) / tokenCount;
    return {
      totalInvestedUsd,
      totalCurrentUsd,
      totalPnlUsd,
      totalPnlPercent: totalInvestedUsd > 0 ? (totalPnlUsd / totalInvestedUsd) * 100 : 0,
      winRate: tokenCount > 0 ? (winners / tokenCount) * 100 : 0,
      avgRoi,
      tokenCount,
    } satisfies PnlSummary;
  }, [displayedRows]);

  const activeSummary = computedSummary ?? summary;

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-[#273248] bg-[#121c2d] p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={walletFilter}
              onChange={(e) => setWalletFilter(e.target.value)}
              className="h-10 min-h-[44px] rounded-lg border border-[#273248] bg-[#0f1728] px-3 text-xs text-[#c9d4df] sm:text-sm"
            >
              {wallets.map((wallet) => (
                <option key={wallet} value={wallet}>
                  Wallet | {wallet}
                </option>
              ))}
            </select>
            <select
              value={chainFilter}
              onChange={(e) => setChainFilter(e.target.value)}
              className="h-10 min-h-[44px] rounded-lg border border-[#273248] bg-[#0f1728] px-3 text-xs text-[#c9d4df] sm:text-sm"
            >
              {chains.map((chain) => (
                <option key={chain} value={chain}>
                  Chain | {chain}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {RANGE_OPTIONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onRangeChange(r)}
                className={`h-11 min-h-[44px] rounded-lg border px-3 text-xs sm:text-sm ${
                  range === r
                    ? "border-[#38e6b0] bg-[#1c3558] text-[#38e6b0]"
                    : "border-[#273248] bg-[#0f1728] text-[#9aabba]"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-2 text-xs text-[#718293]">
          Realized uses period price move vs range start (EVM historical price when available). Unrealized applies a
          forward compounding scenario from each token&apos;s 24h change; &quot;All&quot; uses no extra forward
          multiplier.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#273248] bg-gradient-to-b from-[#1a2640] to-[#121c2d] p-4">
          <p className="text-xs text-[#8a9aaa]">{view === "realized" ? "Realized PnL" : `${range} Projected PnL`}</p>
          <p
            className={`mt-1 text-2xl font-semibold ${
              activeSummary && activeSummary.totalPnlUsd >= 0 ? "text-[#38e6b0]" : "text-[#f16e7f]"
            }`}
          >
            {activeSummary ? usd(activeSummary.totalPnlUsd, currency) : "—"}
          </p>
          <p className="text-xs text-[#8a9aaa]">
            {activeSummary ? `${activeSummary.totalPnlPercent.toFixed(2)}%` : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-[#273248] bg-gradient-to-b from-[#1a2640] to-[#121c2d] p-4">
          <p className="text-xs text-[#8a9aaa]">Avg ROI per Trade</p>
          <p className="mt-1 text-2xl font-semibold text-white">
            {activeSummary ? `${activeSummary.avgRoi.toFixed(2)}%` : "—"}
          </p>
          <p className="text-xs text-[#8a9aaa]">
            {activeSummary ? `${activeSummary.tokenCount} tracked tokens` : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-[#273248] bg-gradient-to-b from-[#1a2640] to-[#121c2d] p-4">
          <p className="text-xs text-[#8a9aaa]">Win Rate</p>
          <p className="mt-1 text-2xl font-semibold text-white">
            {activeSummary ? `${activeSummary.winRate.toFixed(2)}%` : "—"}
          </p>
          <p className="text-xs text-[#8a9aaa]">Tokens closed in profit</p>
        </div>
        <div className="rounded-xl border border-[#273248] bg-gradient-to-b from-[#1a2640] to-[#121c2d] p-4">
          <p className="text-xs text-[#8a9aaa]">Invested / Current</p>
          <p className="mt-1 text-2xl font-semibold text-white">
            {activeSummary ? usd(activeSummary.totalCurrentUsd, currency) : "—"}
          </p>
          <p className="text-xs text-[#8a9aaa]">
            {activeSummary ? `Cost ${usd(activeSummary.totalInvestedUsd, currency)}` : "—"}
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-[#273248] bg-[#121c2d]">
        <header className="flex flex-col gap-3 border-b border-[#273248] px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-white sm:text-base">Trade Performance</h2>
          <div className="inline-flex rounded-lg border border-[#273248] bg-[#0f1728] p-0.5">
            <button
              type="button"
              onClick={() => setView("realized")}
              className={`h-8 rounded-md px-3 text-xs sm:text-sm ${
                view === "realized" ? "bg-[#1c3558] text-[#38e6b0]" : "text-[#9aabba]"
              }`}
            >
              Realized
            </button>
            <button
              type="button"
              onClick={() => setView("unrealized")}
              className={`h-8 rounded-md px-3 text-xs sm:text-sm ${
                view === "unrealized" ? "bg-[#1c3558] text-[#38e6b0]" : "text-[#9aabba]"
              }`}
            >
              Unrealized
            </button>
          </div>
        </header>
        {view === "unrealized" && (
          <p className="border-b border-[#273248] px-5 py-2 text-xs text-[#8a9aaa]">
            Unrealized view uses current holdings valued against first-buy basis where available.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs sm:text-sm">
            <thead className="text-[#8a9aaa]">
              <tr>
                <th className="px-5 py-3 font-medium">Token</th>
                <th className="px-5 py-3 font-medium">{view === "realized" ? "Realized PnL" : `${range} PnL (Proj)`}</th>
                <th className="px-5 py-3 font-medium">ROI</th>
                <th className="px-5 py-3 font-medium">Bought</th>
                <th className="px-5 py-3 font-medium">Current Value</th>
                <th className="px-5 py-3 font-medium">First Buy</th>
              </tr>
            </thead>
            <tbody>
              {isLoading
                ? Array.from({ length: 6 }).map((_, i) => (
                    <tr key={`pnl-skeleton-${i}`} className="border-t border-[#273248]">
                      <td className="px-5 py-3.5"><div className="h-4 w-24 animate-pulse rounded bg-gray-800" /></td>
                      <td className="px-5 py-3.5"><div className="h-4 w-24 animate-pulse rounded bg-gray-800" /></td>
                      <td className="px-5 py-3.5"><div className="h-4 w-20 animate-pulse rounded bg-gray-800" /></td>
                      <td className="px-5 py-3.5"><div className="h-4 w-20 animate-pulse rounded bg-gray-800" /></td>
                      <td className="px-5 py-3.5"><div className="h-4 w-20 animate-pulse rounded bg-gray-800" /></td>
                      <td className="px-5 py-3.5 text-right"><div className="ml-auto h-4 w-24 animate-pulse rounded bg-gray-800" /></td>
                    </tr>
                  ))
                : displayedRows.map((row) => (
                    <tr key={row.id} className="border-t border-[#273248] hover:bg-[#1a2840]">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-white">{row.token}</p>
                        <p className="text-xs text-[#8a9aaa]">{row.tokenName} • {row.chain} • {row.wallet}</p>
                      </td>
                      <td
                        className={`px-5 py-3.5 font-medium ${
                          row.displayPnlUsd >= 0 ? "text-[#38e6b0]" : "text-[#f16e7f]"
                        }`}
                      >
                        {usd(row.displayPnlUsd, currency)}
                      </td>
                      <td
                        className={
                          row.displayPnlPercent >= 0 ? "px-5 py-3.5 text-[#38e6b0]" : "px-5 py-3.5 text-[#f16e7f]"
                        }
                      >
                        {row.displayPnlPercent.toFixed(2)}%
                      </td>
                      <td className="px-5 py-3.5 text-white">{usd(row.investedUsd, currency)}</td>
                      <td className="px-5 py-3.5 text-white">{usd(row.displayCurrentValueUsd, currency)}</td>
                      <td className="px-5 py-3.5 text-white">
                        <span>{fmtDate(row.firstBuyAt)}</span>
                        {row.firstBuyPriceUsd ? (
                          <span className="ml-2 text-xs text-[#8a9aaa]">@ {usd(row.firstBuyPriceUsd, currency)}</span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}

export type { PnlRow, PnlSummary };


