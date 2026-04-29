"use client";

import { useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { StoredPortfolio } from "@/lib/portfolioStorage";
import type { WalletPortfolio } from "@/services/portfolioService";

const PORTFOLIO_CACHE_KEY = "portfolio.query.cache.v1";

type PortfolioQueryInput = {
  stored: StoredPortfolio | null;
  walletFilter: "all" | string;
};

function normalizeWallets(wallets: string[]): string[] {
  return Array.from(new Set(wallets.map((w) => w.trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));
}

function buildWalletScope(stored: StoredPortfolio, walletFilter: "all" | string): string[] {
  if (walletFilter !== "all") return normalizeWallets([walletFilter]);
  return normalizeWallets(stored.wallets);
}

function buildPortfolioKey(wallets: string[]): string {
  return wallets.join(",");
}

export async function fetchPortfolioByWallets(wallets: string[], stored: StoredPortfolio): Promise<WalletPortfolio> {
  if (wallets.length === 0) {
    return {
      walletAddress: "",
      walletLabel: stored.name,
      portfolioValue: "$0",
      kpiMetrics: [],
      tokenHoldings: [],
      nftHoldings: [],
      loadError: "Add at least one wallet address.",
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
    };
  }

  if (wallets.length === 1) {
    const res = await fetch(`/api/portfolio?address=${encodeURIComponent(wallets[0])}`, { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`Portfolio request failed (${res.status}).`);
    }
    return (await res.json()) as WalletPortfolio;
  }

  const params = new URLSearchParams();
  params.set("addresses", wallets.join(","));
  params.set("name", stored.name);
  const res = await fetch(`/api/portfolio?${params.toString()}`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Portfolio request failed (${res.status}).`);
  }
  return (await res.json()) as WalletPortfolio;
}

export function usePortfolioQuery({ stored, walletFilter }: PortfolioQueryInput) {
  const queryClient = useQueryClient();

  const wallets = useMemo(
    () => (stored ? buildWalletScope(stored, walletFilter) : []),
    [stored, walletFilter]
  );
  const portfolioKey = useMemo(() => buildPortfolioKey(wallets), [wallets]);
  const queryKey = useMemo(() => ["portfolio", portfolioKey] as const, [portfolioKey]);

  useEffect(() => {
    if (typeof window === "undefined" || wallets.length === 0) return;
    try {
      const raw = window.localStorage.getItem(PORTFOLIO_CACHE_KEY);
      if (!raw) return;
      const cache = JSON.parse(raw) as Record<string, WalletPortfolio>;
      const persisted = cache[portfolioKey];
      if (persisted) {
        queryClient.setQueryData(queryKey, persisted);
      }
    } catch {
      // Ignore malformed local cache.
    }
  }, [portfolioKey, queryClient, queryKey, wallets.length]);

  const query = useQuery<WalletPortfolio>({
    queryKey,
    queryFn: async () => {
      if (!stored) throw new Error("Portfolio not ready.");
      return fetchPortfolioByWallets(wallets, stored);
    },
    enabled: Boolean(stored) && wallets.length > 0,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  useEffect(() => {
    if (typeof window === "undefined" || !query.data || wallets.length === 0) return;
    try {
      const raw = window.localStorage.getItem(PORTFOLIO_CACHE_KEY);
      const current = raw ? ((JSON.parse(raw) as Record<string, WalletPortfolio>) ?? {}) : {};
      current[portfolioKey] = query.data;
      window.localStorage.setItem(PORTFOLIO_CACHE_KEY, JSON.stringify(current));
    } catch {
      // Ignore storage errors.
    }
  }, [portfolioKey, query.data, wallets.length]);

  return {
    ...query,
    wallets,
    queryKey,
  };
}
