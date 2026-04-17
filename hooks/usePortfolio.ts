"use client";

import { useCallback, useEffect, useState } from "react";

import {
  defaultStoredPortfolio,
  loadStoredPortfolio,
  type StoredPortfolio,
  saveStoredPortfolio,
} from "@/lib/portfolioStorage";
import type { WalletPortfolio } from "@/services/portfolioService";

export function usePortfolio() {
  const [stored, setStored] = useState<StoredPortfolio | null>(null);
  const [walletFilter, setWalletFilter] = useState<"all" | string>("all");
  const [portfolioData, setPortfolioData] = useState<WalletPortfolio | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStored(loadStoredPortfolio());
  }, []);

  useEffect(() => {
    if (!stored) return;
    if (walletFilter === "all") return;
    if (!stored.wallets.some((w) => w.toLowerCase() === walletFilter.toLowerCase())) {
      setWalletFilter("all");
    }
  }, [stored, walletFilter]);

  const fetchPortfolio = useCallback(async () => {
    if (!stored) return;

    setIsLoading(true);
    setError(null);

    try {
      if (walletFilter !== "all") {
        const res = await fetch(
          `/api/portfolio?address=${encodeURIComponent(walletFilter)}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          throw new Error(`Portfolio request failed (${res.status}).`);
        }
        const data = (await res.json()) as WalletPortfolio;
        setPortfolioData(data);
        setError(data.loadError ?? null);
        return;
      }

      const params = new URLSearchParams();
      params.set("addresses", stored.wallets.join(","));
      params.set("name", stored.name);
      const res = await fetch(`/api/portfolio?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Portfolio request failed (${res.status}).`);
      }
      const data = (await res.json()) as WalletPortfolio;
      setPortfolioData(data);
      setError(data.loadError ?? null);
    } catch (e) {
      setPortfolioData(null);
      setError(e instanceof Error ? e.message : "Unable to fetch portfolio.");
    } finally {
      setIsLoading(false);
    }
  }, [stored, walletFilter]);

  useEffect(() => {
    if (!stored) return;
    void fetchPortfolio();
  }, [stored, fetchPortfolio]);

  const updateStored = useCallback((next: StoredPortfolio) => {
    saveStoredPortfolio(next);
    setStored(next);
    setWalletFilter("all");
  }, []);

  const ready = stored !== null;

  return {
    /** `false` only before `localStorage` is read on the client. */
    ready,
    stored: stored ?? defaultStoredPortfolio(),
    portfolioData,
    isLoading: !ready || isLoading,
    error,
    walletFilter,
    setWalletFilter,
    refreshPortfolio: fetchPortfolio,
    updateStored,
  };
}
