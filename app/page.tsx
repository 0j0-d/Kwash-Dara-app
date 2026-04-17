"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Layers3 } from "lucide-react";

import { ActivityDashboard } from "@/components/ActivityDashboard";
import { EditPortfolioModal } from "@/components/EditPortfolioModal";
import { PortfolioNavigation } from "@/components/PortfolioNavigation";
import { HoldingsBreakdownTable } from "@/components/HoldingsBreakdownTable";
import { HoldingsTable } from "@/components/HoldingsTable";
import { KpiCards } from "@/components/KpiCards";
import { NftPortfolioGrid } from "@/components/NftPortfolioGrid";
import { PnlTable, type PnlRow, type PnlSummary } from "@/components/PnlTable";
import { SettingsDashboard } from "@/components/SettingsDashboard";
import { TaxDashboard } from "@/components/TaxDashboard";
import { PortfolioBar } from "@/components/PortfolioBar";
import { Sidebar, type SidebarSection } from "@/components/Sidebar";
import { usePortfolio } from "@/hooks/usePortfolio";
import { portfolioNavigationTabs, type PortfolioTabId } from "@/lib/mockData";
import type { PnlRangeQuery } from "@/lib/pnlRange";
import type { StoredPortfolio } from "@/lib/portfolioStorage";
import { defaultSettings, loadSettings, type AppSettings } from "@/lib/settingsStorage";
import { fetchUnifiedNftsForAddress, fetchUnifiedNftsForAddresses, type UnifiedNftAsset } from "@/services/nftService";
import type { KpiMetric, TokenHolding } from "@/services/portfolioService";

function shortAddr(a: string) {
  if (a.length <= 10) return a;
  return `${a.slice(0, 6)}...${a.slice(-4)}`;
}

function formatUsd(value: number, currency = "USD"): string {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  });
}

function formatUsdKpi(value: number, currency = "USD"): string {
  if (!Number.isFinite(value) || value === 0) {
    return (0).toLocaleString("en-US", { style: "currency", currency, maximumFractionDigits: 2 });
  }
  return value.toLocaleString("en-US", { style: "currency", currency, maximumFractionDigits: 2 });
}

/**
 * KPI row data from the API is token-only; NFT floors come from the client.
 * Blends token 24h % (value-weighted) with SOL/ETH 24h as a proxy for NFT USD floors.
 */
function buildCombinedKpiMetrics(
  tokenUsd: number,
  nftUsd: number,
  nftCount: number,
  tokens: TokenHolding[],
  nft24hProxyPercent: number | null,
  currency: string
): KpiMetric[] {
  const combined = Math.max(0, tokenUsd + nftUsd);
  let weightedChange = 0;
  let weightSum = 0;
  for (const t of tokens) {
    if (t.usdValue > 0) {
      weightedChange += t.change24h * t.usdValue;
      weightSum += t.usdValue;
    }
  }
  if (nftUsd > 0) {
    if (nft24hProxyPercent != null && Number.isFinite(nft24hProxyPercent)) {
      weightedChange += nft24hProxyPercent * nftUsd;
    }
    weightSum += nftUsd;
  }
  const avgChange = weightSum > 0 ? weightedChange / weightSum : 0;
  const changeTrend: "up" | "down" | "flat" =
    avgChange > 0.01 ? "up" : avgChange < -0.01 ? "down" : "flat";
  const changeLabel =
    changeTrend === "flat"
      ? "—"
      : `${avgChange >= 0 ? "+" : ""}${avgChange.toFixed(2)}%`;

  return [
    {
      label: "Total Value",
      value: formatUsdKpi(combined, currency),
      delta: changeLabel,
      trend: changeTrend,
    },
    {
      label: "Net Worth",
      value: formatUsdKpi(combined, currency),
      delta: `${tokens.length} tokens · ${nftCount} NFTs`,
      trend: combined > 0 ? "up" : "flat",
    },
    {
      label: "NFTs",
      value: formatUsdKpi(nftUsd, currency),
      delta: nftUsd > 0 ? "Floor estimate (ME)" : "—",
      trend: nftUsd > 0 ? "up" : "flat",
    },
    {
      label: "24h Change",
      value: changeLabel,
      delta: "Tokens + NFTs (est.)",
      trend: changeTrend,
    },
  ];
}

const TOTAL_VIEW_PREF_KEY = "portfolio.total.includeNft";

export default function Home() {
  const {
    ready,
    stored,
    portfolioData,
    isLoading,
    error,
    walletFilter,
    setWalletFilter,
    updateStored,
  } = usePortfolio();
  const [editOpen, setEditOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<SidebarSection>("home");
  const [activeTab, setActiveTab] = useState<PortfolioTabId>("overview");
  const [pnlSubView, setPnlSubView] = useState<"tax" | "performance">("tax");
  const [pnlRows, setPnlRows] = useState<PnlRow[]>([]);
  const [pnlSummary, setPnlSummary] = useState<PnlSummary | null>(null);
  const [pnlLoading, setPnlLoading] = useState(false);
  const [pnlError, setPnlError] = useState<string | null>(null);
  const [pnlRange, setPnlRange] = useState<PnlRangeQuery>("90D");
  const [nftAssets, setNftAssets] = useState<UnifiedNftAsset[]>([]);
  const [nftLoading, setNftLoading] = useState(false);
  const [nftError, setNftError] = useState<string | null>(null);
  const [includeNftInTotal, setIncludeNftInTotal] = useState(true);
  const [nft24hProxyPercent, setNft24hProxyPercent] = useState<number | null>(null);
  const [appSettings, setAppSettings] = useState<AppSettings>(() => defaultSettings(stored.name));
  const [usdFxRate, setUsdFxRate] = useState(1);

  const tokenUsd = portfolioData?.totals?.tokenUsd;
  const nftUsd = portfolioData?.totals?.nftUsd ?? 0;
  const aggregatedNftUsd = nftAssets.reduce((sum, asset) => sum + Math.max(0, asset.floorPriceUsd || 0), 0);
  const effectiveNftUsd = aggregatedNftUsd > 0 ? aggregatedNftUsd : nftUsd;
  const nftCountForKpi = includeNftInTotal ? nftAssets.length : 0;
  const effectiveNftForKpi = includeNftInTotal ? effectiveNftUsd : 0;

  const displayCurrency = appSettings.valuationCurrency || "USD";
  const fxRate = Number.isFinite(usdFxRate) && usdFxRate > 0 ? usdFxRate : 1;
  const tokenDisplay = typeof tokenUsd === "number" ? tokenUsd * fxRate : undefined;
  const effectiveNftDisplay = effectiveNftUsd * fxRate;

  const displayKpiMetrics = useMemo((): KpiMetric[] => {
    if (typeof tokenDisplay !== "number" || !portfolioData) return [];
    return buildCombinedKpiMetrics(
      tokenDisplay,
      effectiveNftForKpi * fxRate,
      nftCountForKpi,
      portfolioData.tokenHoldings ?? [],
      includeNftInTotal ? nft24hProxyPercent : null,
      displayCurrency
    );
  }, [
    tokenDisplay,
    portfolioData,
    effectiveNftForKpi,
    nftCountForKpi,
    includeNftInTotal,
    nft24hProxyPercent,
    fxRate,
    displayCurrency,
  ]);

  const computedTotalLabel =
    typeof tokenDisplay === "number"
      ? formatUsd(Math.max(0, tokenDisplay + (includeNftInTotal ? effectiveNftDisplay : 0)), displayCurrency)
      : null;
  const totalLabel = computedTotalLabel ?? portfolioData?.portfolioValue ?? "—";
  const holdingsSubtitle =
    walletFilter === "all"
      ? `${stored.wallets.length} wallet${stored.wallets.length === 1 ? "" : "s"} • aggregated`
      : `Viewing ${shortAddr(walletFilter)}`;

  useEffect(() => {
    if (!ready) return;
    try {
      const storedPref = window.localStorage.getItem(TOTAL_VIEW_PREF_KEY);
      if (storedPref === "1") setIncludeNftInTotal(true);
      else if (storedPref === "0") setIncludeNftInTotal(false);
    } catch {
      // Ignore storage access issues and keep default.
    }
  }, [ready]);

  useEffect(() => {
    let ignore = false;
    async function loadNft24hProxy() {
      try {
        const res = await fetch(
          "https://api.coingecko.com/api/v3/simple/price?ids=solana,ethereum&vs_currencies=usd&include_24hr_change=true",
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as Record<string, { usd_24h_change?: number }>;
        if (ignore) return;
        const sol = data.solana?.usd_24h_change;
        const eth = data.ethereum?.usd_24h_change;
        if (typeof sol === "number" && typeof eth === "number") {
          setNft24hProxyPercent((sol + eth) / 2);
        } else if (typeof sol === "number") {
          setNft24hProxyPercent(sol);
        } else if (typeof eth === "number") {
          setNft24hProxyPercent(eth);
        }
      } catch {
        // Keep null; KPI falls back to token-only 24h weighting.
      }
    }
    void loadNft24hProxy();
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(TOTAL_VIEW_PREF_KEY, includeNftInTotal ? "1" : "0");
    } catch {
      // Ignore storage write issues.
    }
  }, [ready, includeNftInTotal]);

  useEffect(() => {
    if (!ready) return;
    setAppSettings(loadSettings(stored.name));
  }, [ready, stored.name]);

  useEffect(() => {
    let ignore = false;
    async function loadFx() {
      try {
        const target = (appSettings.valuationCurrency || "USD").toUpperCase();
        if (target === "USD") {
          if (!ignore) setUsdFxRate(1);
          return;
        }
        const res = await fetch(`/api/fx-rate?target=${encodeURIComponent(target)}`, {
          cache: "no-store",
        });
        const data = (await res.json().catch(() => ({}))) as { rate?: number };
        if (ignore) return;
        const next = typeof data.rate === "number" && Number.isFinite(data.rate) && data.rate > 0 ? data.rate : 1;
        setUsdFxRate(next);
      } catch {
        if (!ignore) setUsdFxRate(1);
      }
    }
    void loadFx();
    return () => {
      ignore = true;
    };
  }, [appSettings.valuationCurrency]);

  useEffect(() => {
    const shouldLoadPnl =
      ready && activeSection === "portfolio" && activeTab === "pnl" && pnlSubView === "performance";
    if (!shouldLoadPnl) return;
    let ignore = false;

    async function loadPnl() {
      setPnlLoading(true);
      setPnlError(null);
      try {
        const params = new URLSearchParams();
        params.set("range", pnlRange);
        params.set("currency", appSettings.baseCurrency || "USD");
        params.set("costBasisMethod", appSettings.costBasisMethod);
        params.set("walletBasedCostTracking", appSettings.walletBasedCostTracking ? "1" : "0");
        if (walletFilter !== "all") {
          params.set("address", walletFilter);
        } else {
          params.set("addresses", stored.wallets.join(","));
          params.set("name", stored.name);
        }
        const url = `/api/portfolio/pnl?${params.toString()}`;
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error(`PnL request failed (${res.status}).`);
        const data = (await res.json()) as {
          summary?: PnlSummary;
          rows?: PnlRow[];
          range?: PnlRangeQuery;
          loadError?: string | null;
        };
        if (ignore) return;
        setPnlRows(Array.isArray(data.rows) ? data.rows : []);
        setPnlSummary(data.summary ?? null);
        setPnlError(data.loadError ?? null);
      } catch (e) {
        if (ignore) return;
        setPnlRows([]);
        setPnlSummary(null);
        setPnlError(e instanceof Error ? e.message : "Unable to load PnL.");
      } finally {
        if (!ignore) setPnlLoading(false);
      }
    }

    void loadPnl();
    return () => {
      ignore = true;
    };
  }, [activeSection, activeTab, pnlSubView, ready, stored, walletFilter, pnlRange, appSettings]);

  useEffect(() => {
    const shouldLoadNfts = activeSection === "nft" || includeNftInTotal;
    if (!ready || !shouldLoadNfts) return;
    const mode = activeSection === "nft" ? "full" : "light";
    let ignore = false;

    async function loadNfts() {
      setNftLoading(true);
      setNftError(null);
      try {
        const nextAssets =
          walletFilter === "all"
            ? await fetchUnifiedNftsForAddresses(stored.wallets, { mode })
            : await fetchUnifiedNftsForAddress(walletFilter, { mode });
        if (ignore) return;
        setNftAssets(nextAssets);
      } catch (e) {
        if (ignore) return;
        setNftAssets([]);
        setNftError(e instanceof Error ? e.message : "Unable to load NFT portfolio.");
      } finally {
        if (!ignore) setNftLoading(false);
      }
    }

    void loadNfts();
    return () => {
      ignore = true;
    };
  }, [activeSection, includeNftInTotal, ready, stored.wallets, walletFilter]);

  if (!ready) {
    return (
      <div className="min-h-screen bg-[#0b1217] text-[#f0f2f5]">
        <Sidebar />
        <main className="w-full max-w-7xl px-4 py-6 lg:ml-64 lg:p-8">
          <div className="h-24 animate-pulse rounded-xl border border-[#262e35] bg-[#151d24]" />
          <div className="mt-6 h-40 animate-pulse rounded-xl border border-[#262e35] bg-[#151d24]" />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0b1217] text-[#f0f2f5]">
      <Sidebar activeSection={activeSection} onSelectSection={setActiveSection} />

      <main className="w-full max-w-7xl px-4 py-6 lg:ml-64 lg:p-8">
        <header className="flex flex-col gap-4 rounded-xl border border-[#262e35] bg-[#151d24] p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <PortfolioBar
            name={stored.name}
            totalLabel={totalLabel}
            includeNftInTotal={includeNftInTotal}
            nftTotalLabel={formatUsd(Math.max(0, effectiveNftDisplay), displayCurrency)}
            nftTotalLoading={includeNftInTotal && nftLoading}
            onToggleIncludeNft={() => setIncludeNftInTotal((v) => !v)}
            onManage={() => setEditOpen(true)}
          />
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
            <label className="sr-only" htmlFor="wallet-scope">
              Wallet scope
            </label>
            <select
              id="wallet-scope"
              value={walletFilter}
              onChange={(e) => setWalletFilter(e.target.value as "all" | string)}
              className="h-11 min-h-[44px] w-full min-w-[200px] rounded-lg border border-[#262e35] bg-[#0f171e] px-3 text-sm text-[#9aabba] outline-none sm:w-auto"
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

        <section className="mt-5 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              {activeSection !== "home" && (
                <p className="text-xs uppercase tracking-[0.2em] text-[#8a9aaa]">
                  {activeSection === "portfolio"
                    ? "Portfolio"
                    : activeSection === "nft"
                      ? "NFT"
                      : activeSection === "activity"
                        ? "Moralis"
                        : "Settings"}
                </p>
              )}
              <h1 className={`text-2xl font-semibold text-white ${activeSection !== "home" ? "mt-1" : ""}`}>
                {activeSection === "home"
                  ? "Dashboard"
                  : activeSection === "portfolio"
                    ? activeTab === "overview"
                      ? "Overview"
                      : activeTab === "holdings"
                        ? "Holdings"
                        : "PnL"
                    : activeSection === "activity"
                      ? "Chain activity"
                      : activeSection === "settings"
                        ? "Settings"
                        : "NFT"}
              </h1>
            </div>
            <p className="text-sm text-[#8a9aaa]">
              {portfolioData
                ? walletFilter === "all"
                  ? `${stored.name} • ${totalLabel}`
                  : `${shortAddr(walletFilter)} • ${totalLabel}`
                : "Loading portfolio…"}
            </p>
          </div>

          {activeSection === "portfolio" && (
            <PortfolioNavigation
              tabs={portfolioNavigationTabs}
              activeTab={activeTab}
              onTabChange={(id) => {
                setActiveTab(id);
                if (id !== "pnl") setPnlSubView("tax");
              }}
            />
          )}

          {error && (
            <div className="rounded-lg border border-[#4f2d34] bg-[#2a1d22] px-4 py-3 text-sm text-[#f7a0ad]">
              {error}
            </div>
          )}

          {activeSection === "home" && (
            <>
              <KpiCards items={displayKpiMetrics} isLoading={isLoading} />
              <HoldingsTable
                rows={portfolioData?.tokenHoldings ?? []}
                isLoading={isLoading}
                subtitle={holdingsSubtitle}
                includeWalletColumn={walletFilter === "all"}
                currency={displayCurrency}
                fxRate={fxRate}
              />
            </>
          )}

          {activeSection === "portfolio" && (
            <>
              {activeTab === "overview" && (
                <>
                  <KpiCards items={displayKpiMetrics} isLoading={isLoading} />
                  <HoldingsTable
                    rows={portfolioData?.tokenHoldings ?? []}
                    isLoading={isLoading}
                    subtitle={holdingsSubtitle}
                    includeWalletColumn={walletFilter === "all"}
                    currency={displayCurrency}
                    fxRate={fxRate}
                  />
                </>
              )}

              {activeTab === "holdings" && (
                <HoldingsBreakdownTable
                  rows={portfolioData?.tokenHoldings ?? []}
                  isLoading={isLoading}
                  subtitle={holdingsSubtitle}
                  includeWalletColumn={walletFilter === "all"}
                  currency={displayCurrency}
                  fxRate={fxRate}
                />
              )}

              {activeTab === "pnl" && (
                <>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setPnlSubView("tax")}
                      className={`h-11 min-h-[44px] rounded-lg border border-[#262e35] bg-[#151d24] px-4 text-sm ${
                        pnlSubView === "tax" ? "text-[#24e394]" : "text-[#9aabba]"
                      }`}
                    >
                      Tax &amp; PnL
                    </button>
                    <button
                      type="button"
                      onClick={() => setPnlSubView("performance")}
                      className={`h-11 min-h-[44px] rounded-lg border border-[#262e35] bg-[#151d24] px-4 text-sm ${
                        pnlSubView === "performance" ? "text-[#24e394]" : "text-[#9aabba]"
                      }`}
                    >
                      Trade performance
                    </button>
                  </div>

                  {pnlSubView === "tax" ? (
                    <TaxDashboard
                      addresses={stored.wallets}
                      walletFilter={walletFilter}
                      settings={appSettings}
                    />
                  ) : (
                    <>
                      {pnlError && (
                        <div className="rounded-lg border border-[#4f2d34] bg-[#2a1d22] px-4 py-3 text-sm text-[#f7a0ad]">
                          {pnlError}
                        </div>
                      )}
                      <PnlTable
                        rows={pnlRows}
                        summary={pnlSummary}
                        isLoading={pnlLoading}
                        range={pnlRange}
                        onRangeChange={setPnlRange}
                        currency={appSettings.baseCurrency || displayCurrency}
                      />
                    </>
                  )}
                </>
              )}
            </>
          )}

          {activeSection === "nft" && (
            <section className="rounded-xl border border-[#262e35] bg-[#151d24] p-5">
              <header className="mb-4 flex items-center gap-2">
                <Layers3 className="h-4 w-4 text-[#24e394]" />
                <h2 className="text-sm font-semibold text-white sm:text-base">NFT Feature</h2>
              </header>
              <NftPortfolioGrid
                assets={nftAssets}
                isLoading={nftLoading}
                error={nftError}
                currency={displayCurrency}
                fxRate={fxRate}
              />
            </section>
          )}

          {activeSection === "activity" && (
            <ActivityDashboard
              addresses={stored.wallets}
              portfolioName={stored.name}
              walletFilter={walletFilter}
            />
          )}

          {activeSection === "settings" && (
            <SettingsDashboard
              portfolioName={stored.name}
              onSaveSettings={setAppSettings}
              onPortfolioNameSave={(nextName) =>
                updateStored({
                  ...stored,
                  name: nextName,
                })
              }
            />
          )}

          {(activeSection === "home" || activeSection === "portfolio") && (
            <p className="inline-flex items-center gap-1 text-sm text-[#24e394]">
              <ArrowUpRight className="h-4 w-4" />
              Live balances across EVM chains, Solana, Bitcoin, and Sui aggregated as one portfolio total.
            </p>
          )}
        </section>
      </main>

      <EditPortfolioModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        initial={stored}
        onSave={(next: StoredPortfolio) => updateStored(next)}
      />
    </div>
  );
}
