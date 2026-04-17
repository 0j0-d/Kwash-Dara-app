import { NextResponse } from "next/server";

import {
  daysForPnlRange,
  estimatePastValueUsdFrom24h,
  parsePnlRangeParam,
  type PnlRangeQuery,
} from "@/lib/pnlRange";
import type { CostBasisMethod } from "@/lib/settingsStorage";
import { getUsdToCurrencyRate } from "@/lib/fxRate";
import { getAggregatedPortfolio, getSingleWalletPortfolio, type TokenHolding } from "@/services/portfolioService";

type EvmTransferRow = {
  block_number?: string;
  block_timestamp?: string;
  from_address?: string;
  to_address?: string;
  value?: string;
  token_decimals?: string;
};

type PnlRow = {
  id: string;
  token: string;
  tokenName: string;
  chain: string;
  wallet: string;
  change24h: number;
  firstBuyAt: string | null;
  firstBuyPriceUsd: number | null;
  firstBuyQuantity: number | null;
  currentPriceUsd: number | null;
  investedUsd: number;
  currentValueUsd: number;
  /** Lifetime unrealized vs cost basis (same as pre-range API). */
  pnlUsdLifetime: number;
  pnlPercentLifetime: number;
  /** Active window: period move vs value at range start when range ≠ All; else matches lifetime. */
  pnlUsd: number;
  pnlPercent: number;
  valueAtPeriodStartUsd: number | null;
  range: PnlRangeQuery;
};

type PnlSummary = {
  totalInvestedUsd: number;
  totalCurrentUsd: number;
  totalPnlUsd: number;
  totalPnlPercent: number;
  winRate: number;
  avgRoi: number;
  tokenCount: number;
};

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function shortAddress(address: string): string {
  if (address.length <= 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function parseTokenQuantity(token: TokenHolding): number {
  if (typeof token.quantity === "number" && Number.isFinite(token.quantity)) return token.quantity;
  const m = token.balance.match(/^[\d,]+(?:\.\d+)?/);
  if (!m) return 0;
  return toNumber(m[0].replaceAll(",", ""), 0);
}

function isEvmPnlEligible(token: TokenHolding, walletAddress: string): boolean {
  if (!walletAddress || walletAddress.includes(",")) return false;
  if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) return false;
  if (!/^0x[a-fA-F0-9]{40}$/.test(token.id)) return false;
  return token.chain === "Ethereum" || token.chain === "EVM";
}

async function fetchMoralisJson(
  apiKey: string,
  path: string
): Promise<{ ok: boolean; status: number; data: unknown }> {
  try {
    const res = await fetch(`https://deep-index.moralis.io/api/v2.2${path}`, {
      headers: {
        "X-API-Key": apiKey,
        Accept: "application/json",
      },
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

const dateToBlockCache = new Map<string, number | null>();

async function getBlockForDate(apiKey: string, chain: string, dateIso: string): Promise<number | null> {
  const key = `${chain.toLowerCase()}::${dateIso}`;
  if (dateToBlockCache.has(key)) return dateToBlockCache.get(key) ?? null;
  const qs = new URLSearchParams({ chain, date: dateIso });
  const res = await fetchMoralisJson(apiKey, `/dateToBlock?${qs.toString()}`);
  if (!res.ok || !res.data || typeof res.data !== "object") {
    dateToBlockCache.set(key, null);
    return null;
  }
  const block = toNumber((res.data as { block?: unknown }).block, NaN);
  const out = Number.isFinite(block) && block > 0 ? Math.trunc(block) : null;
  dateToBlockCache.set(key, out);
  return out;
}

async function fetchErc20UsdPriceAtBlock(
  apiKey: string,
  tokenAddress: string,
  chain: string,
  block: number
): Promise<number> {
  const path = `/erc20/${encodeURIComponent(tokenAddress)}/price?chain=${encodeURIComponent(chain)}&to_block=${encodeURIComponent(String(block))}`;
  const res = await fetchMoralisJson(apiKey, path);
  if (!res.ok || !res.data || typeof res.data !== "object") return 0;
  return toNumber((res.data as { usdPrice?: unknown }).usdPrice, 0);
}

function isInboundTransfer(row: EvmTransferRow, walletAddress: string): boolean {
  return (
    (row.to_address || "").toLowerCase() === walletAddress.toLowerCase() &&
    toNumber(row.value, 0) > 0
  );
}

async function resolveCostBasis(
  token: TokenHolding,
  walletAddress: string,
  apiKey: string,
  method: CostBasisMethod
): Promise<{
  firstBuyAt: string | null;
  firstBuyPriceUsd: number | null;
  firstBuyQuantity: number | null;
}> {
  const chain = token.chainKey || "eth";
  const order = method === "LIFO" ? "DESC" : "ASC";
  const qs = new URLSearchParams({
    chain,
    order,
    limit: "100",
  });
  qs.append("contract_addresses", token.id);
  const path = `/${encodeURIComponent(walletAddress)}/erc20/transfers?${qs.toString()}`;
  const transfersRes = await fetchMoralisJson(apiKey, path);
  if (!transfersRes.ok || !transfersRes.data || typeof transfersRes.data !== "object") {
    return { firstBuyAt: null, firstBuyPriceUsd: null, firstBuyQuantity: null };
  }
  const result = Array.isArray((transfersRes.data as { result?: unknown[] }).result)
    ? ((transfersRes.data as { result?: unknown[] }).result as EvmTransferRow[])
    : [];
  const inbound = result.filter((r) => isInboundTransfer(r, walletAddress));
  if (inbound.length === 0) {
    return { firstBuyAt: null, firstBuyPriceUsd: null, firstBuyQuantity: null };
  }

  let selected = inbound[0];
  let selectedPrice = 0;
  if (method === "HIFO") {
    const candidateCount = Math.min(inbound.length, 12);
    for (let i = 0; i < candidateCount; i++) {
      const candidate = inbound[i];
      const block = candidate.block_number;
      if (!block) continue;
      const pricePath = `/erc20/${encodeURIComponent(token.id)}/price?chain=${encodeURIComponent(chain)}&to_block=${encodeURIComponent(block)}`;
      const priceRes = await fetchMoralisJson(apiKey, pricePath);
      const p = priceRes.ok && priceRes.data && typeof priceRes.data === "object"
        ? toNumber((priceRes.data as { usdPrice?: unknown }).usdPrice, 0)
        : 0;
      if (p > selectedPrice) {
        selectedPrice = p;
        selected = candidate;
      }
    }
  }

  const decimals = toNumber(selected.token_decimals, 18);
  const quantity = toNumber(selected.value, 0) / 10 ** decimals;
  const block = selected.block_number;
  let firstBuyPriceUsd = selectedPrice;
  if ((!Number.isFinite(firstBuyPriceUsd) || firstBuyPriceUsd <= 0) && block) {
    const pricePath = `/erc20/${encodeURIComponent(token.id)}/price?chain=${encodeURIComponent(chain)}&to_block=${encodeURIComponent(block)}`;
    const priceRes = await fetchMoralisJson(apiKey, pricePath);
    firstBuyPriceUsd = priceRes.ok && priceRes.data && typeof priceRes.data === "object"
      ? toNumber((priceRes.data as { usdPrice?: unknown }).usdPrice, 0)
      : 0;
  }

  return {
    firstBuyAt: selected.block_timestamp || null,
    firstBuyPriceUsd: firstBuyPriceUsd > 0 ? firstBuyPriceUsd : null,
    firstBuyQuantity: quantity > 0 ? quantity : null,
  };
}

function getApiKey(): string {
  return (
    process.env.MORALIS_API_KEY?.trim() ??
    process.env.MORALIS_KEY?.trim() ??
    process.env.NEXT_PUBLIC_MORALIS_API_KEY?.trim() ??
    process.env.NEXT_PUBLIC_MORALIS_KEY?.trim() ??
    ""
  );
}

async function buildLifetimeRow(
  token: TokenHolding,
  portfolioWallet: string,
  apiKey: string,
  options: { costBasisMethod: CostBasisMethod; walletBasedCostTracking: boolean }
): Promise<Omit<PnlRow, "valueAtPeriodStartUsd" | "range">> {
  const walletAddress = options.walletBasedCostTracking
    ? token.sourceWalletAddress || portfolioWallet
    : token.sourceWalletAddress || portfolioWallet;
  const quantity = parseTokenQuantity(token);
  const currentPriceUsd = token.unitPriceUsd ?? (quantity > 0 ? token.usdValue / quantity : 0);
  const currentValueUsd = token.usdValue;

  let firstBuyAt: string | null = null;
  let firstBuyPriceUsd: number | null = null;
  let firstBuyQuantity: number | null = null;

  if (apiKey && isEvmPnlEligible(token, walletAddress)) {
    const first = await resolveCostBasis(token, walletAddress, apiKey, options.costBasisMethod);
    firstBuyAt = first.firstBuyAt;
    firstBuyPriceUsd = first.firstBuyPriceUsd;
    firstBuyQuantity = first.firstBuyQuantity;
  }

  const basisQty = firstBuyQuantity && firstBuyQuantity > 0 ? firstBuyQuantity : quantity;
  const basisPrice = firstBuyPriceUsd && firstBuyPriceUsd > 0 ? firstBuyPriceUsd : currentPriceUsd;
  const investedUsd = Math.max(0, basisQty * basisPrice);
  const basisCurrentValueUsd = Math.max(0, basisQty * currentPriceUsd);
  const pnlUsdLifetime = basisCurrentValueUsd - investedUsd;
  const pnlPercentLifetime = investedUsd > 0 ? (pnlUsdLifetime / investedUsd) * 100 : 0;

  return {
    id: `${token.id}-${walletAddress}`,
    token: token.symbol,
    tokenName: token.name,
    chain: token.chain || "Unknown",
    wallet: shortAddress(walletAddress || ""),
    change24h: toNumber(token.change24h, 0),
    firstBuyAt,
    firstBuyPriceUsd: firstBuyPriceUsd && firstBuyPriceUsd > 0 ? firstBuyPriceUsd : null,
    firstBuyQuantity: firstBuyQuantity && firstBuyQuantity > 0 ? firstBuyQuantity : null,
    currentPriceUsd: currentPriceUsd > 0 ? currentPriceUsd : null,
    investedUsd,
    currentValueUsd: basisCurrentValueUsd > 0 ? basisCurrentValueUsd : currentValueUsd,
    pnlUsdLifetime,
    pnlPercentLifetime,
    pnlUsd: pnlUsdLifetime,
    pnlPercent: pnlPercentLifetime,
  };
}

async function applyRangeToRow(
  row: Omit<PnlRow, "valueAtPeriodStartUsd" | "range">,
  token: TokenHolding,
  portfolioWallet: string,
  days: number,
  apiKey: string,
  range: PnlRangeQuery
): Promise<PnlRow> {
  const walletAddress = token.sourceWalletAddress || portfolioWallet;
  const quantity = parseTokenQuantity(token);
  const currentValue = row.currentValueUsd;
  const change24h = row.change24h;

  const target = new Date(Date.now() - days * 86_400_000);
  const dateIso = target.toISOString();

  let valueAtStart: number | null = null;

  if (apiKey && isEvmPnlEligible(token, walletAddress) && quantity > 0) {
    const chain = token.chainKey || "eth";
    const block = await getBlockForDate(apiKey, chain, dateIso);
    if (block != null && block > 0) {
      const price = await fetchErc20UsdPriceAtBlock(apiKey, token.id, chain, block);
      if (price > 0) {
        valueAtStart = quantity * price;
      }
    }
  }

  if (valueAtStart === null || valueAtStart <= 0) {
    valueAtStart = estimatePastValueUsdFrom24h(currentValue, change24h, days);
  }

  const pnlUsd = currentValue - valueAtStart;
  const pnlPercent = valueAtStart > 0 ? (pnlUsd / valueAtStart) * 100 : 0;

  return {
    ...row,
    pnlUsd,
    pnlPercent,
    valueAtPeriodStartUsd: valueAtStart,
    range,
  };
}

/** Small delay to stay under Moralis public rate guidance when resolving many historical prices. */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const addressesParam = searchParams.get("addresses");
  const address = searchParams.get("address") ?? "";
  const name = searchParams.get("name")?.trim() || undefined;
  const range = parsePnlRangeParam(searchParams.get("range"));
  const currency = (searchParams.get("currency") || "USD").trim().toUpperCase();
  const methodRaw = (searchParams.get("costBasisMethod") || "FIFO").toUpperCase();
  const costBasisMethod: CostBasisMethod =
    methodRaw === "LIFO" || methodRaw === "HIFO" ? methodRaw : "FIFO";
  const walletBasedCostTracking = searchParams.get("walletBasedCostTracking") !== "0";
  const days = daysForPnlRange(range);
  const apiKey = getApiKey();

  dateToBlockCache.clear();

  const portfolio = addressesParam && addressesParam.trim()
    ? await getAggregatedPortfolio(
        addressesParam
          .split(/[,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        apiKey,
        { portfolioLabel: name }
      )
    : await getSingleWalletPortfolio(address, apiKey);

  const baseRows = await Promise.all(
    portfolio.tokenHoldings.map((token) =>
      buildLifetimeRow(token, portfolio.walletAddress, apiKey, {
        costBasisMethod,
        walletBasedCostTracking,
      })
    )
  );

  let rows: PnlRow[];
  if (days === null) {
    rows = baseRows.map((r) => ({
      ...r,
      valueAtPeriodStartUsd: null,
      range,
    }));
  } else {
    const dateIso = new Date(Date.now() - days * 86_400_000).toISOString();
    const chains = new Set(portfolio.tokenHoldings.map((t) => (t.chainKey || "eth").toLowerCase()));
    for (const chain of chains) {
      await getBlockForDate(apiKey, chain, dateIso);
    }

    rows = [];
    for (let i = 0; i < baseRows.length; i++) {
      const token = portfolio.tokenHoldings[i];
      if (i > 0) await delay(80);
      rows.push(
        await applyRangeToRow(baseRows[i], token, portfolio.walletAddress, days, apiKey, range)
      );
    }
  }

  rows.sort((a, b) => b.currentValueUsd - a.currentValueUsd);

  const fx = await getUsdToCurrencyRate(currency, { moralisApiKey: apiKey });
  const fxRate = fx.rate > 0 ? fx.rate : 1;
  rows = rows.map((row) => ({
    ...row,
    firstBuyPriceUsd: row.firstBuyPriceUsd == null ? null : row.firstBuyPriceUsd * fxRate,
    currentPriceUsd: row.currentPriceUsd == null ? null : row.currentPriceUsd * fxRate,
    investedUsd: row.investedUsd * fxRate,
    currentValueUsd: row.currentValueUsd * fxRate,
    pnlUsdLifetime: row.pnlUsdLifetime * fxRate,
    pnlUsd: row.pnlUsd * fxRate,
    valueAtPeriodStartUsd:
      row.valueAtPeriodStartUsd == null ? null : row.valueAtPeriodStartUsd * fxRate,
  }));

  const totalInvestedUsd = rows.reduce((sum, r) => sum + r.investedUsd, 0);
  const totalCurrentUsd = rows.reduce((sum, r) => sum + r.currentValueUsd, 0);
  const totalPnlUsd = rows.reduce((sum, r) => sum + r.pnlUsd, 0);
  const totalValueAtPeriodStart = rows.reduce((sum, r) => sum + (r.valueAtPeriodStartUsd ?? 0), 0);
  const winners = rows.filter((r) => r.pnlUsd > 0).length;
  const avgRoi = rows.length > 0 ? rows.reduce((s, r) => s + r.pnlPercent, 0) / rows.length : 0;
  const summary: PnlSummary = {
    totalInvestedUsd,
    totalCurrentUsd,
    totalPnlUsd,
    totalPnlPercent:
      days !== null && totalValueAtPeriodStart > 0
        ? (totalPnlUsd / totalValueAtPeriodStart) * 100
        : totalInvestedUsd > 0
          ? (totalPnlUsd / totalInvestedUsd) * 100
          : 0,
    winRate: rows.length > 0 ? (winners / rows.length) * 100 : 0,
    avgRoi,
    tokenCount: rows.length,
  };

  return NextResponse.json({
    summary,
    rows,
    range,
    loadError: portfolio.loadError ?? null,
  });
}

export const maxDuration = 120;
