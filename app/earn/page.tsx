"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Gem, RefreshCw } from "lucide-react";

import { Sidebar } from "@/components/Sidebar";
import { YieldRecommendations } from "@/components/YieldRecommendations";
import { usePortfolio } from "@/hooks/usePortfolio";
import { useYieldRecommendations } from "@/hooks/useYieldRecommendations";

function shortAddr(a: string) {
  if (a.length <= 10) return a;
  return `${a.slice(0, 6)}...${a.slice(-4)}`;
}

export default function EarnPage() {
  const queryClient = useQueryClient();
  const { ready, stored, walletFilter, setWalletFilter, refreshPortfolio } = usePortfolio();
  const yieldQuery = useYieldRecommendations({
    stored: ready ? stored : null,
    walletFilter,
  });

  return (
    <div className="min-h-screen bg-[#090d14] text-[#f4f7fb]">
      <Sidebar activeSection="earn" />
      <main className="w-full max-w-7xl px-4 py-4 lg:ml-52 lg:p-4">
        <header className="rounded-2xl border border-[#273248] bg-[#121c2d] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#8a9aaa]">Earn More</p>
              <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold text-white">
                <Gem className="h-5 w-5 text-[#38e6b0]" />
                Yield Opportunities
              </h1>
              <p className="mt-2 text-sm text-[#8a9aaa]">
                Dumore-matched staking, lending, liquidity, and DLMM ideas from trusted protocols.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                void refreshPortfolio();
                void queryClient.invalidateQueries({ queryKey: ["yield-recommendations"] });
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#2e4064] bg-[#111d33] px-3 text-xs font-semibold text-[#c9d6ee] hover:border-[#3b5280]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Yields
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <label className="text-xs text-[#8a9aaa]" htmlFor="earn-wallet-scope">
              Wallet scope
            </label>
            <select
              id="earn-wallet-scope"
              value={walletFilter}
              onChange={(e) => setWalletFilter(e.target.value as "all" | string)}
              className="h-10 min-h-[40px] min-w-[220px] rounded-xl border border-[#273248] bg-[#0f1728] px-3 text-sm text-[#9aabba] outline-none"
            >
              <option value="all">All wallets (aggregated)</option>
              {stored.wallets.map((w) => (
                <option key={w} value={w}>
                  {shortAddr(w)}
                </option>
              ))}
            </select>
          </div>
        </header>

        <section className="mt-5">
          <YieldRecommendations
            opportunities={yieldQuery.data ?? []}
            isLoading={!ready || yieldQuery.isLoading || yieldQuery.isFetching}
            error={yieldQuery.error instanceof Error ? yieldQuery.error.message : null}
            title="Earn More - Yields"
            subtitle="Solana + EVM opportunities across staking, lending, liquidity and DLMM style pools."
          />
        </section>
      </main>
    </div>
  );
}
