"use client";

import Image from "next/image";
import { useMemo, useState } from "react";

import { daysForPnlRange, estimateForwardPercentFrom24h, type PnlRangeQuery } from "@/lib/pnlRange";
import type { TokenHolding } from "@/services/portfolioService";

type HoldingsBreakdownTableProps = {
  rows: TokenHolding[];
  isLoading?: boolean;
  subtitle?: string;
  includeWalletColumn?: boolean;
  currency?: string;
  fxRate?: number;
};

const RANGE_OPTIONS: PnlRangeQuery[] = ["7D", "30D", "90D", "180D", "1Y", "All"];

function usd(value: number, currency: string): string {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  });
}

function qty(token: TokenHolding): number {
  if (typeof token.quantity === "number" && Number.isFinite(token.quantity)) return token.quantity;
  const m = token.balance.match(/^[\d,]+(?:\.\d+)?/);
  if (!m) return 0;
  const n = Number.parseFloat(m[0].replaceAll(",", ""));
  return Number.isFinite(n) ? n : 0;
}

export function HoldingsBreakdownTable({
  rows,
  isLoading = false,
  subtitle,
  includeWalletColumn = false,
  currency = "USD",
  fxRate = 1,
}: HoldingsBreakdownTableProps) {
  const [walletFilter, setWalletFilter] = useState<string>("All");
  const [chainFilter, setChainFilter] = useState<string>("All");
  const [range, setRange] = useState<PnlRangeQuery>("90D");

  const wallets = useMemo(() => ["All", ...Array.from(new Set(rows.map((r) => r.sourceWallet || "Single")))], [rows]);
  const chains = useMemo(() => ["All", ...Array.from(new Set(rows.map((r) => r.chain || "Unknown")))], [rows]);

  const filteredRows = useMemo(
    () =>
      rows.filter((r) => {
        const rowWallet = r.sourceWallet || "Single";
        const rowChain = r.chain || "Unknown";
        if (walletFilter !== "All" && rowWallet !== walletFilter) return false;
        if (chainFilter !== "All" && rowChain !== chainFilter) return false;
        return true;
      }),
    [rows, walletFilter, chainFilter]
  );

  const total = filteredRows.reduce((sum, r) => sum + r.usdValue * fxRate, 0);
  const showWallet =
    filteredRows.some((r) => r.sourceWallet) ||
    rows.some((r) => r.sourceWallet) ||
    (isLoading && includeWalletColumn);
  const days = daysForPnlRange(range);
  const avgRangeMove =
    filteredRows.length > 0
      ? filteredRows.reduce((sum, r) => sum + estimateForwardPercentFrom24h(r.change24h, days), 0) /
        filteredRows.length
      : 0;
  const projectedPnlUsd = filteredRows.reduce(
    (sum, r) => sum + ((r.usdValue * fxRate) * estimateForwardPercentFrom24h(r.change24h, days)) / 100,
    0
  );
  const largest = filteredRows.length > 0 ? filteredRows.reduce((max, r) => (r.usdValue > max.usdValue ? r : max), filteredRows[0]) : null;
  const visibleCount = filteredRows.length;

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-[#273248] bg-[#121c2d] p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={walletFilter}
              onChange={(e) => setWalletFilter(e.target.value)}
              className="h-11 min-h-[44px] rounded-lg border border-[#273248] bg-[#0f1728] px-3 text-xs text-[#c9d4df] sm:text-sm"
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
              className="h-11 min-h-[44px] rounded-lg border border-[#273248] bg-[#0f1728] px-3 text-xs text-[#c9d4df] sm:text-sm"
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
                onClick={() => setRange(r)}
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
        {subtitle ? <p className="mt-2 text-xs text-[#8a9aaa]">{subtitle}</p> : null}
        <p className="mt-1 text-xs text-[#718293]">
          Range metrics are estimated from each token&apos;s latest 24h change using daily compounding.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#273248] bg-gradient-to-b from-[#1a2640] to-[#121c2d] p-4">
          <p className="text-xs text-[#8a9aaa]">Visible Holdings</p>
          <p className="mt-1 text-2xl font-semibold text-white">{visibleCount}</p>
          <p className="text-xs text-[#8a9aaa]">tokens displayed</p>
        </div>
        <div className="rounded-xl border border-[#273248] bg-gradient-to-b from-[#1a2640] to-[#121c2d] p-4">
          <p className="text-xs text-[#8a9aaa]">Visible Value</p>
          <p className="mt-1 text-2xl font-semibold text-white">{usd(total, currency)}</p>
          <p className="text-xs text-[#8a9aaa]">allocation total</p>
        </div>
        <div className="rounded-xl border border-[#273248] bg-gradient-to-b from-[#1a2640] to-[#121c2d] p-4">
          <p className="text-xs text-[#8a9aaa]">Avg {range} Move</p>
          <p className={`mt-1 text-2xl font-semibold ${avgRangeMove >= 0 ? "text-[#38e6b0]" : "text-[#f16e7f]"}`}>
            {avgRangeMove >= 0 ? "+" : ""}
            {avgRangeMove.toFixed(2)}%
          </p>
          <p className="text-xs text-[#8a9aaa]">projected from 24h trend</p>
        </div>
        <div className="rounded-xl border border-[#273248] bg-gradient-to-b from-[#1a2640] to-[#121c2d] p-4">
          <p className="text-xs text-[#8a9aaa]">{range} PnL Projection</p>
          <p className={`mt-1 text-2xl font-semibold ${projectedPnlUsd >= 0 ? "text-[#38e6b0]" : "text-[#f16e7f]"}`}>
            {projectedPnlUsd >= 0 ? "+" : ""}
            {usd(Math.abs(projectedPnlUsd), currency)}
          </p>
          <p className="text-xs text-[#8a9aaa]">value-weighted estimate</p>
        </div>
        <div className="rounded-xl border border-[#273248] bg-gradient-to-b from-[#1a2640] to-[#121c2d] p-4">
          <p className="text-xs text-[#8a9aaa]">Largest Position</p>
          <p className="mt-1 text-2xl font-semibold text-white">{largest?.symbol ?? "—"}</p>
          <p className="text-xs text-[#8a9aaa]">{largest ? usd(largest.usdValue * fxRate, currency) : "—"}</p>
        </div>
      </div>

      <section className="rounded-xl border border-[#273248] bg-[#121c2d]">
        <header className="border-b border-[#273248] px-5 py-3">
          <h2 className="text-sm font-semibold text-white sm:text-base">Holdings Breakdown</h2>
        </header>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs sm:text-sm">
            <thead className="text-[#8a9aaa]">
              <tr>
                <th className="px-5 py-3 font-medium">Token</th>
                {showWallet ? <th className="px-5 py-3 font-medium">Wallet</th> : null}
                <th className="px-5 py-3 font-medium">Portfolio %</th>
                <th className="px-5 py-3 font-medium">Amount</th>
                <th className="px-5 py-3 font-medium">Price / Move ({range})</th>
                <th className="px-5 py-3 font-medium text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              {isLoading
                ? Array.from({ length: 6 }).map((_, i) => (
                    <tr key={`holding-breakdown-skeleton-${i}`} className="border-t border-[#273248]">
                      <td className="px-5 py-3.5">
                        <div className="h-4 w-32 animate-pulse rounded bg-gray-800" />
                      </td>
                      {showWallet ? (
                        <td className="px-5 py-3.5">
                          <div className="h-4 w-20 animate-pulse rounded bg-gray-800" />
                        </td>
                      ) : null}
                      <td className="px-5 py-3.5">
                        <div className="h-4 w-24 animate-pulse rounded bg-gray-800" />
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="h-4 w-24 animate-pulse rounded bg-gray-800" />
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="h-4 w-28 animate-pulse rounded bg-gray-800" />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="ml-auto h-4 w-24 animate-pulse rounded bg-gray-800" />
                      </td>
                    </tr>
                  ))
                : filteredRows.map((token, index) => {
                    const tokenValue = token.usdValue * fxRate;
                    const percent = total > 0 ? (tokenValue / total) * 100 : 0;
                    const amount = qty(token);
                    const price = amount > 0 ? tokenValue / amount : (token.unitPriceUsd ?? 0) * fxRate;
                    const rangeMove = estimateForwardPercentFrom24h(token.change24h, days);
                    return (
                      <tr
                        key={`${token.id}-${token.sourceWallet ?? "single"}-${index}`}
                        className="border-t border-[#273248] hover:bg-[#1a2840]"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <Image
                              src={token.logoUrl}
                              alt={`${token.name} logo`}
                              width={24}
                              height={24}
                              className="h-6 w-6 rounded-full"
                            />
                            <div>
                              <p className="font-medium text-white">{token.symbol}</p>
                              <p className="text-xs text-[#8a9aaa]">{token.name}</p>
                            </div>
                          </div>
                        </td>
                        {showWallet ? (
                          <td className="px-5 py-3.5 font-mono text-xs text-[#9aabba]">
                            {token.sourceWallet ?? "—"}
                          </td>
                        ) : null}
                        <td className="px-5 py-3.5 text-white">
                          <div className="flex items-center gap-2">
                            <span>{percent.toFixed(2)}%</span>
                            <div className="h-1.5 w-20 overflow-hidden rounded bg-[#23303d]">
                              <div
                                className="h-full rounded bg-[#38e6b0]"
                                style={{ width: `${Math.max(2, Math.min(percent, 100))}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-white">
                          {amount.toLocaleString("en-US", { maximumFractionDigits: 8 })}
                        </td>
                        <td className="px-5 py-3.5 text-white">
                          {usd(price, currency)}{" "}
                          <span className={rangeMove >= 0 ? "text-[#38e6b0]" : "text-[#f16e7f]"}>
                            {rangeMove >= 0 ? "â–²" : "â–¼"} {Math.abs(rangeMove).toFixed(2)}%
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-medium text-white">{usd(tokenValue, currency)}</td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}


