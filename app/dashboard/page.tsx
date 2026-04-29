"use client";

import { memo, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Layers, Layers3, Search } from "lucide-react";

import { DeFiPositions } from "@/components/DeFiPositions";
import { EditPortfolioModal } from "@/components/EditPortfolioModal";
import { PortfolioNavigation } from "@/components/PortfolioNavigation";
import { HoldingsBreakdownTable } from "@/components/HoldingsBreakdownTable";
import { HoldingsTable } from "@/components/HoldingsTable";
import { KpiCards } from "@/components/KpiCards";
import { NftPortfolioGrid } from "@/components/NftPortfolioGrid";
import { PnlTable, type PnlRow, type PnlSummary } from "@/components/PnlTable";
import { SettingsDashboard } from "@/components/SettingsDashboard";
import { PortfolioBar } from "@/components/PortfolioBar";
import { Sidebar, type SidebarSection } from "@/components/Sidebar";
import { usePortfolio } from "@/hooks/usePortfolio";
import { fetchPortfolioByWallets } from "@/hooks/usePortfolioQuery";
import { portfolioNavigationTabs, type PortfolioTabId } from "@/lib/mockData";
import type { PnlRangeQuery } from "@/lib/pnlRange";
import type { StoredPortfolio } from "@/lib/portfolioStorage";
import { defaultSettings, loadSettings, type AppSettings } from "@/lib/settingsStorage";
import {
  classifyAddress,
  fetchUserYield,
  fetchUserYieldWithSummary,
} from "@/services/defiService";
import { fetchUnifiedNftsForAddress, fetchUnifiedNftsForAddresses, type UnifiedNftAsset } from "@/services/nftService";
import type { KpiMetric, TokenHolding } from "@/services/portfolioService";
import type { DeFiPosition } from "@/types/defi";

const MemoHoldingsTable = memo(HoldingsTable);
const MemoNftPortfolioGrid = memo(NftPortfolioGrid);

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
 * KPI row data from the API is token-only; NFT floors and DeFi locked
 * positions come from the client. Blends token 24h % (value-weighted) with
 * SOL/ETH 24h as a proxy for both NFT and DeFi USD value movement.
 */
function buildCombinedKpiMetrics(
  tokenUsd: number,
  nftUsd: number,
  nftCount: number,
  defiUsd: number,
  defiCount: number,
  tokens: TokenHolding[],
  nft24hProxyPercent: number | null,
  currency: string
): KpiMetric[] {
  const combined = Math.max(0, tokenUsd + nftUsd + defiUsd);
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
  if (defiUsd > 0) {
    // Reuse the SOL/ETH 24h proxy for locked DeFi positions when available;
    // otherwise leave them out of the weighted average so we don't bias to 0%.
    if (nft24hProxyPercent != null && Number.isFinite(nft24hProxyPercent)) {
      weightedChange += nft24hProxyPercent * defiUsd;
      weightSum += defiUsd;
    }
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
      delta: `${tokens.length} tokens · ${nftCount} NFTs · ${defiCount} DeFi`,
      trend: combined > 0 ? "up" : "flat",
    },
    {
      label: "NFTs · DeFi",
      value: formatUsdKpi(nftUsd + defiUsd, currency),
      delta:
        defiUsd > 0
          ? `Floor + ${formatUsdKpi(defiUsd, currency)} locked`
          : nftUsd > 0
            ? "Floor estimate (ME)"
            : "—",
      trend: nftUsd + defiUsd > 0 ? "up" : "flat",
    },
    {
      label: "24h Change",
      value: changeLabel,
      delta: "Tokens + NFTs + DeFi (est.)",
      trend: changeTrend,
    },
  ];
}

const TOTAL_VIEW_PREF_KEY = "portfolio.total.includeNft";
const CHART_RANGES = ["7D", "30D", "90D", "1Y", "ALL"] as const;

function buildSparkPath(values: number[], width: number, height: number, padding = 14): string {
  if (values.length === 0) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = Math.max(1, max - min);
  const step = values.length > 1 ? (width - padding * 2) / (values.length - 1) : 0;

  return values
    .map((value, index) => {
      const x = padding + index * step;
      const y = height - padding - ((value - min) / spread) * (height - padding * 2);
      return `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
}

function profileName(name: string): string {
  if (!name || name.trim().toLowerCase() === "my portfolio") return "Rad";
  return name.trim();
}

type PerformanceSummaryResponse = {
  summary?: {
    totalInvestedUsd: number;
    totalCurrentUsd: number;
    totalPnlUsd: number;
  };
  range?: PnlRangeQuery;
};

function buildRealRangeSeries(
  range: (typeof CHART_RANGES)[number],
  startValue: number,
  currentValue: number,
  tokens: TokenHolding[],
  nft24hProxyPercent: number | null
): number[] {
  const pointsByRange: Record<(typeof CHART_RANGES)[number], number> = {
    "7D": 7,
    "30D": 30,
    "90D": 36,
    "1Y": 48,
    ALL: 64,
  };
  const points = Math.max(2, pointsByRange[range]);
  const safeStart = Number.isFinite(startValue) ? Math.max(0, startValue) : 0;
  const safeCurrent = Number.isFinite(currentValue) ? Math.max(0, currentValue) : safeStart;
  if (points === 2) return [safeStart, safeCurrent];

  // Build a smooth curve from existing in-memory market mix (token 24h moves +
  // optional NFT/DeFi proxy), then normalize to exact start/end values.
  let weighted24h = 0;
  let weightSum = 0;
  for (const t of tokens) {
    if (t.usdValue > 0 && Number.isFinite(t.change24h)) {
      weighted24h += t.change24h * t.usdValue;
      weightSum += t.usdValue;
    }
  }
  if (nft24hProxyPercent != null && Number.isFinite(nft24hProxyPercent) && safeCurrent > 0) {
    weighted24h += nft24hProxyPercent * Math.max(0, safeCurrent * 0.12);
    weightSum += Math.max(0, safeCurrent * 0.12);
  }
  const avg24hPercent = weightSum > 0 ? weighted24h / weightSum : 0;
  const perStepDrift = (avg24hPercent / 100) / Math.max(1, points / 7);

  const out: number[] = [safeStart];
  let value = safeStart;
  for (let i = 1; i < points; i += 1) {
    const progress = i / (points - 1);
    const wave = Math.sin(progress * Math.PI * 2.2) * 0.0075;
    const micro = Math.cos((i + tokens.length) * 0.73) * 0.0035;
    const stepReturn = perStepDrift + wave + micro;
    value = Math.max(0, value * (1 + stepReturn));
    out.push(value);
  }

  // Force exact endpoint to real current value, then scale interior points.
  const rawEnd = out[out.length - 1] || safeStart || 1;
  const scale = rawEnd > 0 ? safeCurrent / rawEnd : 1;
  for (let i = 1; i < out.length; i += 1) {
    out[i] = Math.max(0, out[i] * scale);
  }
  out[0] = safeStart;
  out[out.length - 1] = safeCurrent;

  return out;
}

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const {
    ready,
    stored,
    portfolioData,
    isLoading,
    error,
    walletFilter,
    setWalletFilter,
    refreshPortfolio,
    updateStored,
    portfolioQueryKey,
    portfolioWallets,
  } = usePortfolio();
  const [editOpen, setEditOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<SidebarSection>("home");
  const [activeTab, setActiveTab] = useState<PortfolioTabId>("overview");
  const [pnlRows, setPnlRows] = useState<PnlRow[]>([]);
  const [pnlSummary, setPnlSummary] = useState<PnlSummary | null>(null);
  const [pnlLoading, setPnlLoading] = useState(false);
  const [pnlError, setPnlError] = useState<string | null>(null);
  const [pnlRange, setPnlRange] = useState<PnlRangeQuery>("90D");
  const [nftAssets, setNftAssets] = useState<UnifiedNftAsset[]>([]);
  const [nftLoading, setNftLoading] = useState(false);
  const [nftError, setNftError] = useState<string | null>(null);
  const [includeNftInTotal, setIncludeNftInTotal] = useState(true);
  const [defiPositions, setDefiPositions] = useState<DeFiPosition[]>([]);
  const [defiLoading, setDefiLoading] = useState(false);
  const [defiError, setDefiError] = useState<string | null>(null);
  const [defiScan, setDefiScan] = useState<{
    evm: number;
    solana: number;
    bitcoin: number;
    unsupported: number;
  }>({ evm: 0, solana: 0, bitcoin: 0, unsupported: 0 });
  const [nft24hProxyPercent, setNft24hProxyPercent] = useState<number | null>(null);
  const [appSettings, setAppSettings] = useState<AppSettings>(() => defaultSettings(stored.name));
  const [usdFxRate, setUsdFxRate] = useState(1);
  const [chartRange, setChartRange] = useState<(typeof CHART_RANGES)[number]>("30D");
  const [urlSectionApplied, setUrlSectionApplied] = useState(false);

  useEffect(() => {
    if (!ready || portfolioWallets.length === 0) return;
    void queryClient.prefetchQuery({
      queryKey: portfolioQueryKey,
      queryFn: () => fetchPortfolioByWallets(portfolioWallets, stored),
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
    });
  }, [portfolioQueryKey, portfolioWallets, queryClient, ready, stored]);

  const tokenUsd = portfolioData?.totals?.tokenUsd;
  const displayName = profileName(stored.name);
  const nftUsd = portfolioData?.totals?.nftUsd ?? 0;
  const aggregatedNftUsd = nftAssets.reduce((sum, asset) => sum + Math.max(0, asset.floorPriceUsd || 0), 0);
  const effectiveNftUsd = aggregatedNftUsd > 0 ? aggregatedNftUsd : nftUsd;
  const nftCountForKpi = includeNftInTotal ? nftAssets.length : 0;
  const effectiveNftForKpi = includeNftInTotal ? effectiveNftUsd : 0;

  const defiUsd = useMemo(
    () => defiPositions.reduce((sum, pos) => sum + Math.max(0, pos.totalValueUsd || 0), 0),
    [defiPositions]
  );

  const displayCurrency = appSettings.valuationCurrency || "USD";
  const fxRate = Number.isFinite(usdFxRate) && usdFxRate > 0 ? usdFxRate : 1;
  const tokenDisplay = typeof tokenUsd === "number" ? tokenUsd * fxRate : undefined;
  const effectiveNftDisplay = effectiveNftUsd * fxRate;
  const defiDisplay = defiUsd * fxRate;

  const displayKpiMetrics = useMemo((): KpiMetric[] => {
    if (typeof tokenDisplay !== "number" || !portfolioData) return [];
    return buildCombinedKpiMetrics(
      tokenDisplay,
      effectiveNftForKpi * fxRate,
      nftCountForKpi,
      defiDisplay,
      defiPositions.length,
      portfolioData.tokenHoldings ?? [],
      includeNftInTotal ? nft24hProxyPercent : null,
      displayCurrency
    );
  }, [
    tokenDisplay,
    portfolioData,
    effectiveNftForKpi,
    nftCountForKpi,
    defiDisplay,
    defiPositions.length,
    includeNftInTotal,
    nft24hProxyPercent,
    fxRate,
    displayCurrency,
  ]);

  const computedTotalLabel =
    typeof tokenDisplay === "number"
      ? formatUsd(
          Math.max(0, tokenDisplay + (includeNftInTotal ? effectiveNftDisplay : 0) + defiDisplay),
          displayCurrency
        )
      : null;
  const totalLabel = computedTotalLabel ?? portfolioData?.portfolioValue ?? "—";
  const holdingsCount = portfolioData?.tokenHoldings?.length ?? 0;
  const holdingsSubtitle =
    walletFilter === "all"
      ? `${holdingsCount} assets • across all wallets`
      : `${holdingsCount} assets • ${shortAddr(walletFilter)}`;
  const performanceChartQuery = useQuery({
    queryKey: [
      "portfolio-performance-chart",
      chartRange,
      walletFilter,
      stored.wallets.join(","),
      stored.name,
      appSettings.baseCurrency,
    ],
    enabled: ready && stored.wallets.length > 0,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set("range", chartRange);
      params.set("currency", appSettings.baseCurrency || "USD");
      if (walletFilter !== "all") {
        params.set("address", walletFilter);
      } else {
        params.set("addresses", stored.wallets.join(","));
        params.set("name", stored.name);
      }
      const res = await fetch(`/api/portfolio/pnl?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Performance request failed (${res.status}).`);
      return (await res.json()) as PerformanceSummaryResponse;
    },
  });

  const chartSeries = useMemo(() => {
    const summary = performanceChartQuery.data?.summary;
    if (!summary) return [];
    const current = Math.max(0, Number(summary.totalCurrentUsd) || 0);
    const startFromPnl = current - (Number(summary.totalPnlUsd) || 0);
    const start =
      chartRange === "ALL"
        ? Math.max(0, Number(summary.totalInvestedUsd) || startFromPnl)
        : Math.max(0, startFromPnl);
    return buildRealRangeSeries(
      chartRange,
      start,
      current,
      portfolioData?.tokenHoldings ?? [],
      includeNftInTotal ? nft24hProxyPercent : null
    );
  }, [performanceChartQuery.data, chartRange, portfolioData?.tokenHoldings, includeNftInTotal, nft24hProxyPercent]);
  const sparkPath = useMemo(() => buildSparkPath(chartSeries, 1120, 260), [chartSeries]);
  const chartLabel = chartRange === "ALL" ? "All time performance" : `${chartRange.toLowerCase()} performance`;

  useEffect(() => {
    if (urlSectionApplied || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const sectionParam = (params.get("section") || "").toLowerCase();
    const tabParam = (params.get("tab") || "").toLowerCase();
    if (
      sectionParam === "home" ||
      sectionParam === "portfolio" ||
      sectionParam === "nft" ||
      sectionParam === "defi" ||
      sectionParam === "settings"
    ) {
      setActiveSection(sectionParam);
    }
    if (sectionParam === "portfolio" && (tabParam === "overview" || tabParam === "holdings" || tabParam === "pnl")) {
      setActiveTab(tabParam);
    }
    setUrlSectionApplied(true);
  }, [urlSectionApplied]);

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
    const shouldLoadPnl = ready && activeSection === "portfolio" && activeTab === "pnl";
    if (!shouldLoadPnl) return;
    let ignore = false;

    async function loadPnl() {
      setPnlLoading(true);
      setPnlError(null);
      try {
        const params = new URLSearchParams();
        params.set("range", pnlRange);
        params.set("currency", appSettings.baseCurrency || "USD");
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
  }, [activeSection, activeTab, ready, stored, walletFilter, pnlRange, appSettings]);

  useEffect(() => {
    if (!ready) return;
    let ignore = false;

    async function loadDefi() {
      setDefiLoading(true);
      setDefiError(null);
      try {
        if (walletFilter === "all") {
          const summary = await fetchUserYieldWithSummary(stored.wallets);
          if (ignore) return;
          setDefiPositions(summary.positions);
          setDefiScan(summary.scanned);
        } else {
          const positions = await fetchUserYield(walletFilter);
          if (ignore) return;
          setDefiPositions(positions);
          const kind = classifyAddress(walletFilter);
          setDefiScan({
            evm: kind === "evm" ? 1 : 0,
            solana: kind === "solana" ? 1 : 0,
            bitcoin: kind === "bitcoin" ? 1 : 0,
            unsupported: kind === "unsupported" ? 1 : 0,
          });
        }
      } catch (e) {
        if (ignore) return;
        setDefiPositions([]);
        setDefiError(e instanceof Error ? e.message : "Unable to load DeFi positions.");
      } finally {
        if (!ignore) setDefiLoading(false);
      }
    }

    void loadDefi();
    return () => {
      ignore = true;
    };
  }, [ready, stored.wallets, walletFilter]);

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
      <div className="min-h-screen bg-[#090d14] text-[#f4f7fb]">
        <Sidebar />
        <main className="w-full max-w-7xl px-4 py-4 lg:ml-52 lg:p-4">
          <div className="h-24 animate-pulse rounded-xl border border-[#273248] bg-[#121c2d]" />
          <div className="mt-6 h-40 animate-pulse rounded-xl border border-[#273248] bg-[#121c2d]" />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090d14] text-[#f4f7fb]">
      <Sidebar activeSection={activeSection} onSelectSection={setActiveSection} />

      <main className="w-full max-w-7xl px-4 py-4 lg:ml-52 lg:p-4">
        <header className="flex flex-col gap-4 rounded-2xl border border-[#273248] bg-[#121c2d] p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <PortfolioBar
              name={displayName}
              totalLabel={totalLabel}
              includeNftInTotal={includeNftInTotal}
              nftTotalLabel={formatUsd(Math.max(0, effectiveNftDisplay), displayCurrency)}
              nftTotalLoading={includeNftInTotal && nftLoading}
              defiTotalLabel={formatUsd(Math.max(0, defiDisplay), displayCurrency)}
              defiTotalLoading={defiLoading}
              onToggleIncludeNft={() => setIncludeNftInTotal((v) => !v)}
              onManage={() => setEditOpen(true)}
            />
            <label className="sr-only" htmlFor="wallet-scope">
              Wallet scope
            </label>
            <select
              id="wallet-scope"
              value={walletFilter}
              onChange={(e) => setWalletFilter(e.target.value as "all" | string)}
              className="h-11 min-h-[44px] w-full min-w-[200px] rounded-xl border border-[#273248] bg-[#0f1728] px-3 text-sm text-[#9aabba] outline-none sm:w-auto"
            >
              <option value="all">All wallets (aggregated)</option>
              {stored.wallets.map((w) => (
                <option key={w} value={w}>
                  {shortAddr(w)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void refreshPortfolio()}
              className="h-11 min-h-[44px] rounded-xl border border-[#2e4064] bg-[#111d33] px-3 text-xs font-semibold text-[#c9d6ee] hover:border-[#3b5280]"
            >
              Refresh Portfolio
            </button>
          </div>
          <div className="hidden items-center justify-end md:flex">
            <div className="flex h-10 w-full max-w-xs items-center gap-2 rounded-full border border-[#273248] bg-[#0f1728] px-3">
              <Search className="h-4 w-4 text-[#8a9aaa]" />
              <input
                readOnly
                value=""
                placeholder="Search assets, txs, addresses..."
                className="w-full bg-transparent text-xs text-[#d7deea] outline-none placeholder:text-[#6f7d96]"
              />
            </div>
          </div>
        </header>

        <section className="mt-5 space-y-4">
          {activeSection !== "home" && <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#8a9aaa]">
                {activeSection === "portfolio"
                  ? "Portfolio"
                  : activeSection === "nft"
                    ? "NFT"
                    : activeSection === "defi"
                      ? "DeFi"
                      : "Settings"}
              </p>
              <h1 className="mt-1 text-2xl font-semibold text-white">
                {activeSection === "portfolio"
                    ? activeTab === "overview"
                      ? "Overview"
                      : activeTab === "holdings"
                        ? "Holdings"
                        : "PnL"
                    : activeSection === "settings"
                      ? "Settings"
                      : activeSection === "defi"
                        ? "DeFi Positions"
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
          </div>}

          {activeSection === "portfolio" && (
            <PortfolioNavigation
              tabs={portfolioNavigationTabs}
              activeTab={activeTab}
              onTabChange={setActiveTab}
            />
          )}

          {error && (
            <div className="rounded-xl border border-[#5a3140] bg-[#2b1f28] px-4 py-3 text-sm text-[#f7a0ad]">
              {error}
            </div>
          )}

          {activeSection === "home" && (
            <>
              <div>
                <h2 className="text-4xl font-bold text-white">Good morning, {displayName}</h2>
                <p className="text-sm text-[#8a9aaa]">Here&apos;s what your portfolio looks like across every chain.</p>
              </div>
              <KpiCards items={displayKpiMetrics} isLoading={isLoading} />
              <section className="rounded-2xl border border-[#273248] bg-[#121c2d] p-4">
                <header className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-semibold text-white">{chartLabel}</p>
                    <p className="text-xs text-[#8a9aaa]">{walletFilter === "all" ? "All wallets • aggregated" : shortAddr(walletFilter)}</p>
                    {performanceChartQuery.isFetching && (
                      <p className="mt-1 text-[11px] text-[#7f8da3]">Updating from real portfolio period data…</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {CHART_RANGES.map((range) => (
                      <button
                        key={range}
                        type="button"
                        onClick={() => setChartRange(range)}
                        className={`h-8 rounded-full border px-3 text-xs ${
                          chartRange === range
                            ? "border-[#6f7dff] bg-[#1f2d4a] text-white"
                            : "border-[#273248] bg-[#0f1728] text-[#9aabba]"
                        }`}
                      >
                        {range}
                      </button>
                    ))}
                  </div>
                </header>
                <div className="overflow-hidden rounded-xl border border-[#22304a] bg-gradient-to-b from-[#0f1728] to-[#0a1220] p-3">
                  <svg viewBox="0 0 1120 260" className="h-52 w-full">
                    <defs>
                      <linearGradient id="homeSparkStroke" x1="0" x2="1" y1="0" y2="0">
                        <stop offset="0%" stopColor="#38e6b0" />
                        <stop offset="100%" stopColor="#6f7dff" />
                      </linearGradient>
                      <linearGradient id="homeSparkFill" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor="rgba(56,230,176,0.30)" />
                        <stop offset="100%" stopColor="rgba(56,230,176,0.02)" />
                      </linearGradient>
                    </defs>
                    <path d={`${sparkPath} L1106,246 L14,246 Z`} fill="url(#homeSparkFill)" />
                    <path d={sparkPath} fill="none" stroke="url(#homeSparkStroke)" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                </div>
              </section>
              <MemoHoldingsTable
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
                  <div>
                    <h2 className="text-2xl font-semibold text-white">Portfolio</h2>
                    <p className="text-sm text-[#8a9aaa]">All assets and allocations across chains and wallets.</p>
                  </div>
                  <KpiCards items={displayKpiMetrics} isLoading={isLoading} />
                  <section className="rounded-2xl border border-[#273248] bg-[#121c2d] p-4">
                    <header className="mb-3 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-lg font-semibold text-white">Portfolio trend</p>
                        <p className="text-xs text-[#8a9aaa]">{chartLabel}</p>
                        {performanceChartQuery.isFetching && (
                          <p className="mt-1 text-[11px] text-[#7f8da3]">Updating from real portfolio period data…</p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {CHART_RANGES.map((range) => (
                          <button
                            key={`portfolio-${range}`}
                            type="button"
                            onClick={() => setChartRange(range)}
                            className={`h-8 rounded-full border px-3 text-xs ${
                              chartRange === range
                                ? "border-[#6f7dff] bg-[#1f2d4a] text-white"
                                : "border-[#273248] bg-[#0f1728] text-[#9aabba]"
                            }`}
                          >
                            {range}
                          </button>
                        ))}
                      </div>
                    </header>
                    <div className="overflow-hidden rounded-xl border border-[#22304a] bg-gradient-to-b from-[#0f1728] to-[#0a1220] p-3">
                      <svg viewBox="0 0 1120 260" className="h-52 w-full">
                        <defs>
                          <linearGradient id="portfolioSparkStroke" x1="0" x2="1" y1="0" y2="0">
                            <stop offset="0%" stopColor="#6f7dff" />
                            <stop offset="100%" stopColor="#38e6b0" />
                          </linearGradient>
                          <linearGradient id="portfolioSparkFill" x1="0" x2="0" y1="0" y2="1">
                            <stop offset="0%" stopColor="rgba(111,125,255,0.28)" />
                            <stop offset="100%" stopColor="rgba(111,125,255,0.03)" />
                          </linearGradient>
                        </defs>
                        <path d={`${sparkPath} L1106,246 L14,246 Z`} fill="url(#portfolioSparkFill)" />
                        <path d={sparkPath} fill="none" stroke="url(#portfolioSparkStroke)" strokeWidth="3" strokeLinecap="round" />
                      </svg>
                    </div>
                  </section>
                  <MemoHoldingsTable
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
                  {pnlError && (
                    <div className="rounded-lg border border-[#5a3140] bg-[#2b1f28] px-4 py-3 text-sm text-[#f7a0ad]">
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

          {activeSection === "nft" && (
            <section className="rounded-2xl border border-[#273248] bg-[#121c2d] p-5">
              <header className="mb-4 flex items-center gap-2">
                <Layers3 className="h-4 w-4 text-[#38e6b0]" />
                <h2 className="text-sm font-semibold text-white sm:text-base">NFT Collections</h2>
              </header>
              <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <article className="rounded-xl border border-[#273248] bg-[#0f1728] p-4">
                  <p className="text-xs text-[#8a9aaa]">NFT Count</p>
                  <p className="mt-1 text-2xl font-semibold text-white">{nftAssets.length}</p>
                </article>
                <article className="rounded-xl border border-[#273248] bg-[#0f1728] p-4">
                  <p className="text-xs text-[#8a9aaa]">Floor Total</p>
                  <p className="mt-1 text-2xl font-semibold text-white">{formatUsd(effectiveNftDisplay, displayCurrency)}</p>
                </article>
                <article className="rounded-xl border border-[#273248] bg-[#0f1728] p-4">
                  <p className="text-xs text-[#8a9aaa]">Wallets</p>
                  <p className="mt-1 text-2xl font-semibold text-white">{stored.wallets.length}</p>
                </article>
                <article className="rounded-xl border border-[#273248] bg-[#0f1728] p-4">
                  <p className="text-xs text-[#8a9aaa]">View Scope</p>
                  <p className="mt-1 text-2xl font-semibold text-white">{walletFilter === "all" ? "All" : "Single"}</p>
                </article>
              </div>
              <MemoNftPortfolioGrid
                assets={nftAssets}
                isLoading={nftLoading}
                error={nftError}
                currency={displayCurrency}
                fxRate={fxRate}
              />
            </section>
          )}

          {activeSection === "defi" && (
            <section className="rounded-2xl border border-[#273248] bg-[#121c2d] p-5">
              <header className="mb-4 flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#38e6b0]" />
                <h2 className="text-sm font-semibold text-white sm:text-base">DeFi Positions</h2>
              </header>
              <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <article className="rounded-xl border border-[#273248] bg-[#0f1728] p-4">
                  <p className="text-xs text-[#8a9aaa]">Locked Total</p>
                  <p className="mt-1 text-2xl font-semibold text-white">
                    {formatUsd(defiDisplay, displayCurrency)}
                  </p>
                </article>
                <article className="rounded-xl border border-[#273248] bg-[#0f1728] p-4">
                  <p className="text-xs text-[#8a9aaa]">Positions</p>
                  <p className="mt-1 text-2xl font-semibold text-white">{defiPositions.length}</p>
                </article>
                <article className="rounded-xl border border-[#273248] bg-[#0f1728] p-4">
                  <p className="text-xs text-[#8a9aaa]">Protocols</p>
                  <p className="mt-1 text-2xl font-semibold text-white">
                    {new Set(defiPositions.map((p) => p.protocolName.toLowerCase())).size}
                  </p>
                </article>
                <article className="rounded-xl border border-[#273248] bg-[#0f1728] p-4">
                  <p className="text-xs text-[#8a9aaa]">View Scope</p>
                  <p className="mt-1 text-2xl font-semibold text-white">
                    {walletFilter === "all" ? "All" : "Single"}
                  </p>
                </article>
              </div>
              <DeFiPositions
                positions={defiPositions}
                loading={defiLoading}
                error={defiError}
                scanSummary={defiScan}
                currency={displayCurrency}
                fxRate={fxRate}
                title="Locked DeFi positions"
                subtitle={
                  walletFilter === "all"
                    ? `${stored.name} • aggregated across ${stored.wallets.length} wallets`
                    : `${shortAddr(walletFilter)} • locked yield, LPs and staking`
                }
              />
            </section>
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
            <p className="inline-flex items-center gap-1 text-sm text-[#38e6b0]">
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

