"use client";

import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import {
  defaultStoredPortfolio,
  loadStoredPortfolio,
  type StoredPortfolio,
  saveStoredPortfolio,
} from "@/lib/portfolioStorage";
import { usePortfolioQuery } from "@/hooks/usePortfolioQuery";

export function usePortfolio() {
  const queryClient = useQueryClient();
  const [stored, setStored] = useState<StoredPortfolio | null>(null);
  const [walletFilter, setWalletFilter] = useState<"all" | string>("all");

  useEffect(() => {
    const next = loadStoredPortfolio();
    queueMicrotask(() => {
      setStored(next);
    });
  }, []);

  useEffect(() => {
    if (!stored) return;
    if (walletFilter === "all") return;
    if (!stored.wallets.some((w) => w.toLowerCase() === walletFilter.toLowerCase())) {
      queueMicrotask(() => {
        setWalletFilter("all");
      });
    }
  }, [stored, walletFilter]);

  const portfolioQuery = usePortfolioQuery({ stored, walletFilter });

  const updateStored = useCallback((next: StoredPortfolio) => {
    saveStoredPortfolio(next);
    setStored(next);
    setWalletFilter("all");
  }, []);

  const refreshPortfolio = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["portfolio"] });
  }, [queryClient]);

  const ready = stored !== null;

  return {
    /** `false` only before `localStorage` is read on the client. */
    ready,
    stored: stored ?? defaultStoredPortfolio(),
    portfolioData: portfolioQuery.data ?? null,
    isLoading: !ready || portfolioQuery.isLoading || portfolioQuery.isFetching,
    error: (portfolioQuery.data?.loadError ?? null) || (portfolioQuery.error instanceof Error ? portfolioQuery.error.message : null),
    walletFilter,
    setWalletFilter,
    refreshPortfolio,
    updateStored,
    portfolioQueryKey: portfolioQuery.queryKey,
    portfolioWallets: portfolioQuery.wallets,
  };
}
