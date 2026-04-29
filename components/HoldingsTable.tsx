import Image from "next/image";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

import type { TokenHolding } from "@/services/portfolioService";

type HoldingsTableProps = {
  rows: TokenHolding[];
  isLoading?: boolean;
  /** Shown in the table header (e.g. wallet count). */
  subtitle?: string;
  /** While loading, use extra column when aggregated “all wallets” view may include per-wallet rows. */
  includeWalletColumn?: boolean;
  currency?: string;
  fxRate?: number;
};

function usdFormat(value: number, currency: string) {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  });
}

export function HoldingsTable({
  rows,
  isLoading = false,
  subtitle,
  includeWalletColumn = false,
  currency = "USD",
  fxRate = 1,
}: HoldingsTableProps) {
  const showWallet =
    rows.some((r) => r.sourceWallet) || (isLoading && includeWalletColumn);

  return (
    <section className="rounded-2xl border border-[#273248] bg-[#121c2d]">
      <header className="flex items-center justify-between border-b border-[#273248] px-5 py-3">
        <h2 className="text-sm font-semibold text-white sm:text-base">Token Holdings</h2>
        {subtitle ? (
          <span className="text-xs text-[#8a9aaa]">{subtitle}</span>
        ) : null}
      </header>
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-xs sm:text-sm">
          <thead className="text-[#8a9aaa]">
            <tr>
              <th className="px-5 py-3 font-medium">Token</th>
              {showWallet ? <th className="px-5 py-3 font-medium">Wallet</th> : null}
              <th className="px-5 py-3 font-medium">Balance</th>
              <th className="px-5 py-3 font-medium">24h Change</th>
              <th className="px-5 py-3 font-medium text-right">{currency} Value</th>
            </tr>
          </thead>
          <tbody>
            {isLoading
              ? Array.from({ length: 5 }).map((_, index) => (
                  <tr key={`holding-skeleton-${index}`} className="border-t border-[#273248]">
                    <td className="px-5 py-3.5">
                      <div className="h-4 w-32 rounded bg-gray-800 animate-pulse" />
                    </td>
                    {showWallet ? (
                      <td className="px-5 py-3.5">
                        <div className="h-4 w-20 rounded bg-gray-800 animate-pulse" />
                      </td>
                    ) : null}
                    <td className="px-5 py-3.5">
                      <div className="h-4 w-24 rounded bg-gray-800 animate-pulse" />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="h-4 w-20 rounded bg-gray-800 animate-pulse" />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="ml-auto h-4 w-24 rounded bg-gray-800 animate-pulse" />
                    </td>
                  </tr>
                ))
              : rows.map((token, index) => (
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
                    <td className="px-5 py-3.5 text-white">{token.balance}</td>
                    <td
                      className={`px-5 py-3.5 font-medium ${
                        token.change24h >= 0 ? "text-[#38e6b0]" : "text-[#f16e7f]"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {token.change24h >= 0 ? (
                          <ArrowUpRight className="h-3.5 w-3.5 text-[#38e6b0]" />
                        ) : (
                          <ArrowDownRight className="h-3.5 w-3.5 text-[#f16e7f]" />
                        )}
                        {token.change24h >= 0 ? "+" : ""}
                        {token.change24h.toFixed(2)}%
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right font-medium text-white">
                      {usdFormat(token.usdValue * fxRate, currency)}
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
