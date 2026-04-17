"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, Loader2, Radio } from "lucide-react";

import type { WalletActivityItem } from "@/lib/walletActivityTypes";

type ActivityDashboardProps = {
  /** Comma-separated or single address; mirrors portfolio wallet scope */
  addresses: string[];
  portfolioName: string;
  walletFilter: "all" | string;
};

const CHAIN_FILTERS: Array<{ value: string; label: string }> = [
  { value: "all", label: "All chains" },
  { value: "eth", label: "Ethereum" },
  { value: "base", label: "Base" },
  { value: "arbitrum", label: "Arbitrum" },
  { value: "polygon", label: "Polygon" },
  { value: "optimism", label: "Optimism" },
];

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "—";
  return new Date(t).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function explorerTx(chain: string, hash: string): string {
  const c = chain.toLowerCase();
  const h = encodeURIComponent(hash);
  if (c === "eth" || c === "0x1") return `https://etherscan.io/tx/${hash}`;
  if (c === "base" || c === "0x2105") return `https://basescan.org/tx/${hash}`;
  if (c === "arbitrum" || c === "0xa4b1") return `https://arbiscan.io/tx/${hash}`;
  if (c === "polygon" || c === "0x89") return `https://polygonscan.com/tx/${hash}`;
  if (c === "optimism" || c === "0xa") return `https://optimistic.etherscan.io/tx/${hash}`;
  return `https://etherscan.io/tx/${hash}`;
}

export function ActivityDashboard({ addresses, portfolioName, walletFilter }: ActivityDashboardProps) {
  const [items, setItems] = useState<WalletActivityItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [chainFilter, setChainFilter] = useState("all");

  const scopeAddresses = useMemo(() => {
    if (walletFilter === "all") return addresses;
    return addresses.filter((a) => a.toLowerCase() === walletFilter.toLowerCase());
  }, [addresses, walletFilter]);

  const fetchActivity = useCallback(async () => {
    if (scopeAddresses.length === 0) {
      setItems([]);
      setLoadError("Add a wallet in Manage wallets to see on-chain activity.");
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      params.set("addresses", scopeAddresses.join(","));
      params.set("chain", chainFilter);
      const res = await fetch(`/api/wallet-activity?${params.toString()}`, { cache: "no-store" });
      const data = (await res.json()) as {
        items?: WalletActivityItem[];
        loadError?: string | null;
      };
      setItems(Array.isArray(data.items) ? data.items : []);
      setLoadError(data.loadError ?? null);
    } catch {
      setItems([]);
      setLoadError("Unable to load wallet activity.");
    } finally {
      setLoading(false);
    }
  }, [scopeAddresses, chainFilter]);

  useEffect(() => {
    void fetchActivity();
  }, [fetchActivity]);

  const subtitle =
    walletFilter === "all"
      ? `${portfolioName} • ${addresses.length} wallet${addresses.length === 1 ? "" : "s"}`
      : `Viewing ${scopeAddresses[0]?.slice(0, 6)}…${scopeAddresses[0]?.slice(-4)}`;

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-[#262e35] bg-[#151d24] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#8fa0b2]">Moralis · EVM</p>
          <h2 className="mt-1 text-lg font-semibold text-white sm:text-xl">Chain activity</h2>
          <p className="mt-1 text-xs text-[#8a9aaa]">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="activity-chain">
                Chain filter
          </label>
          <select
            id="activity-chain"
            value={chainFilter}
            onChange={(e) => setChainFilter(e.target.value)}
            className="h-11 min-h-[44px] min-w-[160px] rounded-lg border border-[#262e35] bg-[#0f171e] px-3 text-sm text-[#c9d4df]"
          >
            {CHAIN_FILTERS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void fetchActivity()}
            className="inline-flex h-11 min-h-[44px] items-center gap-2 rounded-lg border border-[#262e35] bg-[#0f171e] px-4 text-sm text-[#24e394] hover:bg-[#1a242d]"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radio className="h-4 w-4" />}
            Refresh
          </button>
        </div>
      </div>

      {loadError && (
        <div className="rounded-lg border border-[#3d4a2d] bg-[#1a2218] px-4 py-3 text-sm text-[#b8e0c8]">
          {loadError}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-[#262e35] bg-[#151d24]">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-[#262e35] text-[#8fa0b2]">
              <tr>
                <th className="px-4 py-3 font-medium sm:px-5">Time</th>
                <th className="px-4 py-3 font-medium sm:px-5">Chain</th>
                <th className="px-4 py-3 font-medium sm:px-5">Type</th>
                <th className="px-4 py-3 font-medium sm:px-5">Amount</th>
                <th className="px-4 py-3 font-medium sm:px-5">Wallet</th>
                <th className="px-4 py-3 font-medium sm:px-5">Transaction</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-[#8a9aaa]">
                    <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#24e394]" />
                    <p className="mt-2">Loading Moralis activity…</p>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-[#8a9aaa]">
                    No recent native or ERC-20 transfers found for this scope.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr key={row.id} className="border-t border-[#262e35] hover:bg-[#1a242d]">
                    <td className="whitespace-nowrap px-4 py-3 text-white sm:px-5">{fmtTime(row.blockTime)}</td>
                    <td className="px-4 py-3 text-[#c9d4df] sm:px-5">{row.chainLabel}</td>
                    <td className="px-4 py-3 sm:px-5">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-medium uppercase sm:text-xs ${
                          row.kind === "native"
                            ? "bg-[#1e3a2f] text-[#24e394]"
                            : "bg-[#2a2438] text-[#a78bfa]"
                        }`}
                      >
                        {row.kind === "native" ? "Native" : "ERC-20"}
                      </span>
                    </td>
                    <td className="max-w-[140px] truncate px-4 py-3 font-medium text-white sm:max-w-none sm:px-5">
                      {row.summary}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[#8a9aaa] sm:px-5">{row.wallet}</td>
                    <td className="px-4 py-3 sm:px-5">
                      <a
                        href={explorerTx(row.chain, row.txHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[44px] min-w-[44px] items-center gap-1 text-[#24e394] hover:underline"
                      >
                        View
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-[#718293]">
        Data from Moralis Web3 Data API (native transactions + ERC-20 transfers). Large portfolios may take a few
        seconds. Non-EVM wallets are not shown here.
      </p>
    </section>
  );
}
