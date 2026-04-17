import { NextResponse } from "next/server";

import { getUsdToCurrencyRate } from "@/lib/fxRate";
import { getCountryTaxProfile, getTaxYearWindow } from "@/lib/taxPolicy";
import type { TaxReportResponse, TaxableEventRow } from "@/lib/taxReportTypes";
import { classifyWalletAddress } from "@/services/portfolioService";

const MORALIS = "https://deep-index.moralis.io/api/v2.2";
const CHAIN = "eth";
const MAX_EVENTS = 20;

function getApiKey(): string {
  return (
    process.env.MORALIS_API_KEY?.trim() ??
    process.env.MORALIS_KEY?.trim() ??
    process.env.NEXT_PUBLIC_MORALIS_API_KEY?.trim() ??
    process.env.NEXT_PUBLIC_MORALIS_KEY?.trim() ??
    ""
  );
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function currentTaxYear(): number {
  return new Date().getFullYear();
}

function parseBool(value: string | null, fallback: boolean): boolean {
  if (value == null) return fallback;
  const norm = value.trim().toLowerCase();
  if (norm === "1" || norm === "true" || norm === "yes") return true;
  if (norm === "0" || norm === "false" || norm === "no") return false;
  return fallback;
}

async function fetchMoralis(
  apiKey: string,
  path: string
): Promise<{ ok: boolean; status: number; data: unknown }> {
  try {
    const res = await fetch(`${MORALIS}${path}`, {
      headers: { "X-API-Key": apiKey, Accept: "application/json" },
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

function extractResultArray(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object" && "result" in data) {
    const r = (data as { result?: unknown }).result;
    if (Array.isArray(r)) return r;
  }
  return [];
}

type ProfitabilityTokenRow = {
  token_address?: string;
  symbol?: string;
  realized_profit_usd?: string | number;
  total_sold_usd?: string | number;
  avg_cost_of_quantity_sold?: string | number;
  realized_profit_percentage?: number;
};

/** Split PnL rows into gains vs losses (absolute loss magnitude) */
function sumGainsLossesFromTokens(rows: ProfitabilityTokenRow[]): {
  gains: number;
  losses: number;
} {
  let gains = 0;
  let losses = 0;
  for (const row of rows) {
    const pnl = toNumber(row.realized_profit_usd, NaN);
    if (!Number.isFinite(pnl)) continue;
    if (pnl > 0) gains += pnl;
    else if (pnl < 0) losses += Math.abs(pnl);
  }
  return { gains, losses };
}

function parseHistoryToEvents(
  historyItems: unknown[],
  yearStartMs: number,
  yearEndMs: number,
  options: {
    includeSwaps: boolean;
    includeTransfers: boolean;
    includeLiquidity: boolean;
    includeAirdrops: boolean;
    includeForks: boolean;
    includeMining: boolean;
    includeRewards: boolean;
    includeTransferFees: boolean;
  }
): TaxableEventRow[] {
  const out: TaxableEventRow[] = [];
  for (const raw of historyItems) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const category = String(item.category ?? item.transaction_type ?? item.type ?? "").toLowerCase();
    const isSwap = category.includes("swap") || category.includes("exchange");
    const isTransfer =
      category.includes("transfer") || category.includes("send") || category.includes("receive");
    const isLiquidity = category.includes("liquidity") || category.includes("lp");
    const isAirdrop = category.includes("airdrop");
    const isFork = category.includes("fork");
    const isMining = category.includes("mining");
    const isReward = category.includes("reward") || category.includes("staking");
    const isFee = category.includes("fee");

    if (isSwap && !options.includeSwaps) continue;
    if (isTransfer && !options.includeTransfers) continue;
    if (isLiquidity && !options.includeLiquidity) continue;
    if (isAirdrop && !options.includeAirdrops) continue;
    if (isFork && !options.includeForks) continue;
    if (isMining && !options.includeMining) continue;
    if (isReward && !options.includeRewards) continue;
    if (isFee && !options.includeTransferFees) continue;

    if (!isSwap && !isTransfer && !isLiquidity && !isAirdrop && !isFork && !isMining && !isReward) continue;

    const ts =
      String(item.block_timestamp ?? item.timestamp ?? item.blockTimestamp ?? "") || null;
    let t = ts ? Date.parse(ts) : NaN;
    if (!Number.isFinite(t) && typeof item.block_number === "string") {
      t = NaN;
    }
    if (Number.isFinite(t) && (t < yearStartMs || t > yearEndMs)) continue;

    const hash = String(item.hash ?? item.transaction_hash ?? item.tx_hash ?? Math.random());
    const summary = String(item.summary ?? item.description ?? (category || "activity"));
    const tokenSymbol = String(
      (item as { token_symbol?: string }).token_symbol ??
        (item as { symbol?: string }).symbol ??
        "—"
    );

    let costBasis: number | null = null;
    let sellPrice: number | null = null;
    let pnl: number | null = null;

    const nativeTransfers = item.native_transfers;
    const erc20Transfers = item.erc20_transfers;
    if (Array.isArray(nativeTransfers) && nativeTransfers.length > 0) {
      const nt = nativeTransfers[0] as Record<string, unknown>;
      sellPrice = toNumber(nt.value_formatted ?? nt.value_usd ?? nt.amount_usd, NaN);
      if (!Number.isFinite(sellPrice)) sellPrice = null;
    }
    if (Array.isArray(erc20Transfers) && erc20Transfers.length > 0) {
      const e = erc20Transfers[0] as Record<string, unknown>;
      const v = toNumber(e.value_formatted ?? e.value_usd ?? e.amount_usd, NaN);
      if (Number.isFinite(v)) {
        if (sellPrice == null) sellPrice = v;
        else sellPrice = Math.max(sellPrice, v);
      }
    }

    if (item.pnl_usd != null) pnl = toNumber(item.pnl_usd, NaN);
    if (!Number.isFinite(pnl ?? NaN)) pnl = null;

    out.push({
      id: `${hash}-${out.length}`,
      date: ts || null,
      asset: tokenSymbol !== "—" ? tokenSymbol : summary.slice(0, 32),
      type: isSwap ? "Swap" : isTransfer ? "Transfer" : String(item.category ?? "Event"),
      costBasisUsd: costBasis,
      sellPriceUsd: sellPrice,
      netPnlUsd: pnl,
    });
  }

  out.sort((a, b) => {
    const ta = a.date ? Date.parse(a.date) : 0;
    const tb = b.date ? Date.parse(b.date) : 0;
    return tb - ta;
  });

  return out.slice(0, MAX_EVENTS);
}

function buildEventsFromProfitability(
  rows: ProfitabilityTokenRow[],
  taxYear: number
): TaxableEventRow[] {
  const list: TaxableEventRow[] = [];
  for (let i = 0; i < Math.min(rows.length, MAX_EVENTS); i++) {
    const row = rows[i];
    const pnl = toNumber(row.realized_profit_usd, NaN);
    const sold = toNumber(row.total_sold_usd, NaN);
    const cost = toNumber(row.avg_cost_of_quantity_sold, NaN);
    const sym = String(row.symbol ?? row.token_address ?? "Token").slice(0, 24);
    list.push({
      id: `pnl-${i}-${row.token_address ?? i}`,
      date: new Date(taxYear, 0, 1).toISOString(),
      asset: sym,
      type: "Realized (token)",
      costBasisUsd: Number.isFinite(cost) ? cost : null,
      sellPriceUsd: Number.isFinite(sold) ? sold : null,
      netPnlUsd: Number.isFinite(pnl) ? pnl : null,
    });
  }
  return list;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const addressesParam = searchParams.get("addresses");
  const addressSingle = searchParams.get("address") ?? "";

  const homeCountry = (searchParams.get("homeCountry") || "United States").trim();
  const baseCurrency = (searchParams.get("baseCurrency") || "USD").trim().toUpperCase();
  const profile = getCountryTaxProfile(homeCountry);
  const configuredStartDay = Math.trunc(toNumber(searchParams.get("taxYearStartDay"), profile.taxYearStartDay));
  const configuredStartMonth = (searchParams.get("taxYearStartMonth") || profile.taxYearStartMonth).trim();
  const treatOtherGainsAsCapitalGains = parseBool(searchParams.get("treatOtherGainsAsCapitalGains"), true);
  const realizeCryptoToCrypto = parseBool(searchParams.get("realizeCryptoToCrypto"), true);
  const realizeLiquidityTransactions = parseBool(searchParams.get("realizeLiquidityTransactions"), false);
  const realizeTransferFees = parseBool(searchParams.get("realizeTransferFees"), false);
  const treatAirdropsAsIncome = parseBool(searchParams.get("treatAirdropsAsIncome"), false);
  const treatForksAsIncome = parseBool(searchParams.get("treatForksAsIncome"), false);
  const treatMiningAsIncome = parseBool(searchParams.get("treatMiningAsIncome"), false);
  const treatRewardsAsIncome = parseBool(searchParams.get("treatRewardsAsIncome"), false);

  const now = new Date();
  const window = getTaxYearWindow(now, configuredStartDay, configuredStartMonth);
  const taxYear = window.taxYear;

  const apiKey = getApiKey();
  const emptyResponse = (msg: string, status = 200): NextResponse<TaxReportResponse> =>
    NextResponse.json(
      {
        taxYear,
        chain: CHAIN,
        totalRealizedGainsUsd: 0,
        totalRealizedLossesUsd: 0,
        netRealizedPnlUsd: null,
        estimatedTaxLiabilityUsd: 0,
        capitalGainsRate: profile.capitalGainsRate,
        events: [],
        source: "fallback",
        loadError: msg,
      },
      { status }
    );

  if (!apiKey) {
    return emptyResponse("Missing Moralis API key. Add MORALIS_API_KEY to .env.local.");
  }

  const rawList =
    addressesParam && addressesParam.trim()
      ? addressesParam.split(/[,]+/).map((s) => s.trim()).filter(Boolean)
      : addressSingle.trim()
        ? [addressSingle.trim()]
        : [];

  if (rawList.length === 0) {
    return emptyResponse("No wallet address provided.");
  }

  const evmAddresses = rawList.filter((a) => classifyWalletAddress(a) === "evm");
  if (evmAddresses.length === 0) {
    return emptyResponse(
      "Tax & PnL (MVP) requires an Ethereum (0x…) wallet. Non-EVM addresses are not supported for this endpoint."
    );
  }

  const primary = evmAddresses[0];
  const enc = encodeURIComponent(primary);
  const ytdDays = String(window.ytdDays);
  const yearStart = window.startMs;
  const yearEnd = Math.min(window.endMs, Date.now());

  const pnlPathPrimary = `/wallets/${enc}/profit-and-loss?chain=${CHAIN}`;
  const pnlPathFallback = `/wallets/${enc}/profitability/summary?chain=${CHAIN}&days=${ytdDays}`;
  const pnlBreakdownPath = `/wallets/${enc}/profitability?chain=${CHAIN}&days=${ytdDays}`;
  const historyPath = `/wallets/${enc}/history?chain=${CHAIN}&order=DESC&limit=100`;

  const [pnlPrimary, pnlSummaryFallback, pnlBreakdown, history] = await Promise.all([
    fetchMoralis(apiKey, pnlPathPrimary),
    fetchMoralis(apiKey, pnlPathFallback),
    fetchMoralis(apiKey, pnlBreakdownPath),
    fetchMoralis(apiKey, historyPath),
  ]);

  let totalGains = 0;
  let totalLosses = 0;
  let netPnl: number | null = null;
  const errs: string[] = [];

  const breakdownRows = extractResultArray(pnlBreakdown.data) as ProfitabilityTokenRow[];
  if (pnlBreakdown.ok && breakdownRows.length > 0) {
    const { gains, losses } = sumGainsLossesFromTokens(breakdownRows);
    totalGains = gains;
    totalLosses = losses;
    netPnl = gains - losses;
  }

  if ((!pnlBreakdown.ok || breakdownRows.length === 0) && pnlPrimary.ok && pnlPrimary.data) {
    const d = pnlPrimary.data as Record<string, unknown>;
    const net = toNumber(d.total_realized_profit_usd ?? d.totalRealizedProfitUsd, NaN);
    if (Number.isFinite(net)) {
      netPnl = net;
      if (net >= 0) {
        totalGains = net;
        totalLosses = 0;
      } else {
        totalGains = 0;
        totalLosses = Math.abs(net);
      }
    }
  }

  if (totalGains === 0 && totalLosses === 0 && pnlSummaryFallback.ok && pnlSummaryFallback.data) {
    const d = pnlSummaryFallback.data as Record<string, unknown>;
    const net = toNumber(d.total_realized_profit_usd, NaN);
    if (Number.isFinite(net)) {
      netPnl = net;
      if (net >= 0) {
        totalGains = net;
      } else {
        totalLosses = Math.abs(net);
      }
    }
  }

  if (!pnlBreakdown.ok && pnlBreakdown.status === 429) errs.push("Moralis rate limit (profitability).");
  if (!history.ok && history.status === 429) errs.push("Moralis rate limit (history).");
  if (!pnlBreakdown.ok && pnlBreakdown.status >= 400 && pnlBreakdown.status !== 429) {
    errs.push(`Profitability (${pnlBreakdown.status}).`);
  }

  let events: TaxableEventRow[] = [];
  const historyItems = extractResultArray(history.data);
  events = parseHistoryToEvents(historyItems, yearStart, yearEnd, {
    includeSwaps: realizeCryptoToCrypto,
    includeTransfers: true,
    includeLiquidity: realizeLiquidityTransactions,
    includeAirdrops: treatAirdropsAsIncome,
    includeForks: treatForksAsIncome,
    includeMining: treatMiningAsIncome,
    includeRewards: treatRewardsAsIncome,
    includeTransferFees: realizeTransferFees,
  });

  if (events.length === 0 && breakdownRows.length > 0) {
    events = buildEventsFromProfitability(breakdownRows, taxYear);
  }

  const fx = await getUsdToCurrencyRate(baseCurrency, { moralisApiKey: apiKey });
  const fxRate = fx.rate > 0 ? fx.rate : 1;
  totalGains *= fxRate;
  totalLosses *= fxRate;
  netPnl = netPnl == null ? null : netPnl * fxRate;
  events = events.map((event) => ({
    ...event,
    costBasisUsd: event.costBasisUsd == null ? null : event.costBasisUsd * fxRate,
    sellPriceUsd: event.sellPriceUsd == null ? null : event.sellPriceUsd * fxRate,
    netPnlUsd: event.netPnlUsd == null ? null : event.netPnlUsd * fxRate,
  }));

  const netForTax =
    netPnl !== null && Number.isFinite(netPnl) ? netPnl : totalGains - totalLosses;
  const taxableNet = treatOtherGainsAsCapitalGains ? Math.max(0, netForTax) : 0;
  const estimatedTax = taxableNet * profile.capitalGainsRate;

  const loadError = errs.length > 0 ? errs.join(" ") : null;
  const message =
    events.length === 0 && totalGains === 0 && totalLosses === 0
      ? "No taxable events found for this period."
      : undefined;

  const body: TaxReportResponse = {
    taxYear,
    chain: CHAIN,
    totalRealizedGainsUsd: totalGains,
    totalRealizedLossesUsd: totalLosses,
    netRealizedPnlUsd: netPnl,
    estimatedTaxLiabilityUsd: estimatedTax,
    capitalGainsRate: profile.capitalGainsRate,
    events,
    source: "moralis",
    loadError,
    message,
  };

  return NextResponse.json(body);
}

export const maxDuration = 120;
