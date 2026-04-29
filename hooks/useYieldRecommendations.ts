"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { usePortfolioQuery } from "@/hooks/usePortfolioQuery";
import type { StoredPortfolio } from "@/lib/portfolioStorage";
import type { TokenHolding } from "@/services/portfolioService";
import type { YieldOpportunity } from "@/types/yield";

type YieldRecommendationsInput = {
  stored: StoredPortfolio | null;
  walletFilter: "all" | string;
};

type YieldRecommendationsResponse = {
  opportunities?: YieldOpportunity[];
};

function mapHoldingsToYieldInput(tokens: TokenHolding[]) {
  return tokens
    .map((token) => ({
      symbol: token.symbol,
      usdValue: token.usdValue,
      chain: token.chainKey || token.chain || "",
    }))
    .filter((row) => row.symbol && Number.isFinite(row.usdValue) && row.usdValue > 0);
}

export function useYieldRecommendations({ stored, walletFilter }: YieldRecommendationsInput) {
  const portfolioQuery = usePortfolioQuery({ stored, walletFilter });
  const holdingsInput = useMemo(
    () => mapHoldingsToYieldInput(portfolioQuery.data?.tokenHoldings ?? []),
    [portfolioQuery.data?.tokenHoldings]
  );
  const walletKey = useMemo(() => portfolioQuery.wallets.join(","), [portfolioQuery.wallets]);

  return useQuery<YieldOpportunity[]>({
    queryKey: ["yield-recommendations", walletKey],
    enabled: portfolioQuery.isSuccess && holdingsInput.length > 0,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    queryFn: async () => {
      const res = await fetch("/api/yield-recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ holdings: holdingsInput }),
      });
      if (!res.ok) {
        throw new Error(`Yield recommendations request failed (${res.status}).`);
      }
      const data = (await res.json().catch(() => ({}))) as YieldRecommendationsResponse;
      return Array.isArray(data.opportunities) ? data.opportunities : [];
    },
  });
}
