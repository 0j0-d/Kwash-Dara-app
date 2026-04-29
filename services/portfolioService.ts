const MORALIS_BASE = "https://deep-index.moralis.io/api/v2.2";
const MORALIS_SOLANA_BASE = "https://solana-gateway.moralis.io";
const EVM_CHAINS = [
  "eth",
  "base",
  "arbitrum",
  "optimism",
  "polygon",
  "bsc",
  "avalanche",
  "fantom",
  "gnosis",
  "linea",
  "sei",
  "monad",
  "0x3e7",
] as const;
const SOLANA_NETWORK = "mainnet";
const SOLANA_WRAPPED_SOL_MINT = "So11111111111111111111111111111111111111112";
const TOKEN_MIN_USD_VALUE = 0.1;
const MAX_PRICE_AGE_DAYS = 30;
const COINGECKO_BASE = "https://api.coingecko.com/api/v3";

export type KpiMetric = {
  label: string;
  value: string;
  delta: string;
  trend: "up" | "down" | "flat";
};

export type TokenHolding = {
  id: string;
  name: string;
  symbol: string;
  logoUrl: string;
  balance: string;
  /** Numeric token quantity when available. */
  quantity?: number;
  /** Unit USD price when available. */
  unitPriceUsd?: number;
  change24h: number;
  usdValue: number;
  /** Set when this row comes from a multi-wallet aggregate */
  sourceWallet?: string;
  /** Full source wallet address when row is aggregated. */
  sourceWalletAddress?: string;
  /** For aggregate table clarity across chains. */
  chain?: "Ethereum" | "Solana" | "Bitcoin" | "Sui" | "EVM";
  /** Chain query key used by API integrations (eth, base, solana, etc.). */
  chainKey?: string;
};

/** Matches prior mock `NftAsset` / UI expectations. */
export type NftHolding = {
  id: string;
  name: string;
  collection: string;
  floor: string;
  estimatedValue: string;
  imageUrl: string;
};

export type PortfolioTotals = {
  headlineUsd: number;
  tokenUsd: number;
  nftUsd: number;
};

export type WalletPortfolio = {
  walletAddress: string;
  walletLabel: string;
  portfolioValue: string;
  kpiMetrics: KpiMetric[];
  tokenHoldings: TokenHolding[];
  nftHoldings: NftHolding[];
  /** Set when address is invalid or Moralis returns an error; data arrays may be empty. */
  loadError: string | null;
  /** Numeric totals for aggregation (single- and multi-wallet). */
  totals?: PortfolioTotals;
  /** Present when multiple EVM addresses were combined. */
  aggregatedFrom?: string[];
  /** Non-EVM or invalid entries the client saved but we did not query on-chain yet. */
  deferredWallets?: string[];
};

const PLACEHOLDER_TOKEN_LOGO =
  "https://assets.coingecko.com/coins/images/279/small/ethereum.png";

function moralisHeaders(apiKey: string): HeadersInit {
  return {
    "X-API-Key": apiKey,
    Accept: "application/json",
  };
}

function shortAddress(address: string): string {
  if (address.length <= 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function isValidEthAddress(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(address.trim());
}

function formatUsd(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "$0";
  return `$${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

/** Moralis ERC20 / wallet-token row (v2 / v2.2 shapes vary slightly). */
type MoralisErc20Row = {
  token_address?: string;
  name?: string;
  symbol?: string;
  decimals?: number;
  balance?: string;
  balance_formatted?: string;
  logo?: string;
  thumbnail?: string;
  usd_price?: string | number;
  usd_value?: string | number;
  usd_price_24hr_percent_change?: string | number;
  possible_spam?: boolean;
  /** Present on `/wallets/.../tokens` for chain native currency (e.g. ETH). */
  native_token?: boolean;
  /** Sometimes present on Moralis responses for quality filtering. */
  verified_contract?: boolean;
};

type MoralisEvmBatchPrice = {
  tokenAddress?: string;
  usdPrice?: number | string;
  usdPrice24hrPercentChange?: number | string;
  possibleSpam?: boolean;
  verifiedContract?: boolean;
  securityScore?: number | string;
  blockTimestamp?: string;
};

/** Moralis wallet NFT row. */
type MoralisNftRow = {
  token_address?: string;
  token_id?: string;
  name?: string;
  symbol?: string;
  contract_type?: string;
  metadata?: {
    name?: string;
    image?: string;
    image_url?: string;
  };
  normalized_metadata?: {
    name?: string;
    image?: string;
  };
  floor_price?: number | string;
  floor_price_usd?: number | string;
  media?: {
    media_collection?: { high?: { url?: string } };
    original_media_url?: string;
  };
};

type MoralisSolNativeBalance = {
  solana?: string;
  lamports?: string;
};

type MoralisSolTokenRow = {
  associatedTokenAddress?: string;
  mint?: string;
  name?: string;
  symbol?: string;
  amount?: string;
  amountRaw?: string;
  decimals?: number;
  logo?: string | null;
  isVerifiedContract?: boolean;
  possibleSpam?: boolean;
};

type MoralisSolPortfolio = {
  nativeBalance?: MoralisSolNativeBalance;
  tokens?: MoralisSolTokenRow[];
};

type MoralisSolPrice = {
  tokenAddress?: string;
  usdPrice?: number | string;
  usdPrice24hrPercentChange?: number | string;
};

type MoralisSolBatchPriceResponse = MoralisSolPrice[];

function extractResultArray(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object" && "result" in data) {
    const r = (data as { result?: unknown }).result;
    if (Array.isArray(r)) return r;
  }
  return [];
}

function extractMoralisMessage(data: unknown): string | null {
  if (data && typeof data === "object" && "message" in data) {
    const m = (data as { message?: unknown }).message;
    if (typeof m === "string") return m;
  }
  return null;
}

/** Cursor for list endpoints (`wallets/.../tokens`, NFTs, etc.). */
function extractCursorFromListResponse(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const c = (data as { cursor?: unknown }).cursor;
  if (c === null || c === undefined) return null;
  if (typeof c === "string" && c.length > 0) return c;
  return null;
}

function looksSuspiciousToken(name: string, symbol: string): boolean {
  const s = `${name} ${symbol}`.toLowerCase();
  return (
    s.includes("visit ") ||
    s.includes("claim") ||
    s.includes("airdrop") ||
    s.includes("reward") ||
    s.includes(".org") ||
    s.includes(".net")
  );
}

function shouldDropToken(params: {
  name: string;
  symbol: string;
  usdValue: number;
  possibleSpam?: boolean;
  nativeToken?: boolean;
  verifiedContract?: boolean;
  securityScore?: number;
}): boolean {
  const { name, symbol, usdValue, possibleSpam, nativeToken, verifiedContract, securityScore } = params;
  if (possibleSpam) return true;
  if (looksSuspiciousToken(name, symbol)) return true;
  if (nativeToken) return false;
  if (usdValue < TOKEN_MIN_USD_VALUE) return true;
  if (verifiedContract === false && usdValue < 1) return true;
  if (typeof securityScore === "number" && Number.isFinite(securityScore) && securityScore < 20 && usdValue < 2) {
    return true;
  }
  return false;
}

function mergeTokenAliases(tokens: TokenHolding[]): TokenHolding[] {
  const merged = new Map<string, TokenHolding>();
  for (const t of tokens) {
    // Use chain + contract id for dedupe. Symbol-level collapsing can merge
    // unrelated assets (same ticker, different contracts) and skew totals.
    const key = `${(t.chain ?? "Ethereum").toLowerCase()}::${t.id.toLowerCase()}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, t);
      continue;
    }
    const existingQty = existing.quantity ?? 0;
    const nextQty = t.quantity ?? 0;
    const totalQty = existingQty + nextQty;
    const existingUnit = existing.unitPriceUsd ?? 0;
    const nextUnit = t.unitPriceUsd ?? 0;
    const weightedUnit =
      totalQty > 0 ? (existingUnit * existingQty + nextUnit * nextQty) / totalQty : Math.max(existingUnit, nextUnit);
    merged.set(key, {
      ...existing,
      usdValue: existing.usdValue + t.usdValue,
      quantity: totalQty > 0 ? totalQty : existing.quantity ?? t.quantity,
      unitPriceUsd: weightedUnit > 0 ? weightedUnit : existing.unitPriceUsd ?? t.unitPriceUsd,
      balance: totalQty > 0 ? `${totalQty.toLocaleString("en-US", { maximumFractionDigits: 8 })} ${existing.symbol}` : existing.balance,
    });
  }
  return Array.from(merged.values()).sort((a, b) => b.usdValue - a.usdValue);
}

function evmChainLabel(chain: string): TokenHolding["chain"] {
  if (chain === "eth") return "Ethereum";
  return "EVM";
}

function shouldIgnoreChainError(message: string | null): boolean {
  if (!message) return true;
  const lower = message.toLowerCase();
  return lower.includes("valid enum value") || lower.includes("unsupported chain");
}

async function fetchAllWalletTokens(
  apiKey: string,
  address: string,
  chain: string
): Promise<{ rows: MoralisErc20Row[]; ok: boolean; status: number; message: string | null }> {
  const encoded = encodeURIComponent(address);
  const rows: MoralisErc20Row[] = [];

  let cursor: string | null = null;
  for (let guard = 0; guard < 100; guard++) {
    const qs = new URLSearchParams({
      chain,
      exclude_spam: "true",
      limit: "100",
    });
    if (cursor) qs.set("cursor", cursor);

    const path = `/wallets/${encoded}/tokens?${qs.toString()}`;
    const res = await fetchMoralisJson(apiKey, path);
    if (!res.ok) {
      return {
        rows,
        ok: rows.length > 0,
        status: res.status,
        message: extractMoralisMessage(res.data) || `Wallet tokens failed (${res.status}).`,
      };
    }
    const batch = extractResultArray(res.data) as MoralisErc20Row[];
    rows.push(...batch);
    const next = extractCursorFromListResponse(res.data);
    if (!next || batch.length === 0) break;
    cursor = next;
  }

  return { rows, ok: true, status: 200, message: null };
}

function parseTokenBalanceAmount(raw: MoralisErc20Row): number {
  if (raw.balance_formatted != null && raw.balance_formatted !== "") {
    return toNumber(raw.balance_formatted, 0);
  }
  if (raw.balance != null) {
    const decimals = typeof raw.decimals === "number" ? raw.decimals : 18;
    const amountRaw = toNumber(raw.balance, 0);
    if (decimals >= 0) {
      return amountRaw / 10 ** decimals;
    }
  }
  return 0;
}

function isStalePriceTimestamp(timestamp: string | undefined): boolean {
  if (!timestamp) return false;
  let whenMs = Date.parse(timestamp);
  if (!Number.isFinite(whenMs) && /^\d+$/.test(timestamp)) {
    const raw = Number(timestamp);
    if (Number.isFinite(raw)) {
      whenMs = raw > 10_000_000_000 ? raw : raw * 1000;
    }
  }
  if (!Number.isFinite(whenMs)) return false;
  const ageDays = (Date.now() - whenMs) / (1000 * 60 * 60 * 24);
  return ageDays > MAX_PRICE_AGE_DAYS;
}

function mapErc20ToTokenHolding(
  raw: MoralisErc20Row,
  index: number,
  livePrice?: MoralisEvmBatchPrice,
  chain = "eth"
): TokenHolding | null {
  const address = raw.token_address ?? `unknown-${index}`;
  const symbol = (raw.symbol || "?").slice(0, 12);
  const name = raw.name || symbol;
  const formatted =
    raw.balance_formatted != null && raw.balance_formatted !== ""
      ? String(raw.balance_formatted)
      : raw.balance != null
        ? String(raw.balance)
        : "0";
  const balanceLabel = `${formatted} ${symbol}`.trim();

  const balanceAmount = parseTokenBalanceAmount(raw);
  const fallbackUsdPrice = toNumber(raw.usd_price, 0);
  const liveUsdPrice = toNumber(livePrice?.usdPrice, 0);
  const fallbackUsdValue = toNumber(raw.usd_value, 0);
  const hasStaleLivePrice = isStalePriceTimestamp(livePrice?.blockTimestamp);
  const usdValue = hasStaleLivePrice
    ? 0
    : liveUsdPrice > 0
      ? balanceAmount * liveUsdPrice
      : fallbackUsdPrice > 0
        ? balanceAmount * fallbackUsdPrice
        : fallbackUsdValue;
  const effectiveUnitPriceUsd = hasStaleLivePrice
    ? 0
    : liveUsdPrice > 0
      ? liveUsdPrice
      : fallbackUsdPrice > 0
        ? fallbackUsdPrice
        : 0;
  const change24h = toNumber(
    livePrice?.usdPrice24hrPercentChange ?? raw.usd_price_24hr_percent_change,
    0
  );
  const verifiedContract =
    typeof livePrice?.verifiedContract === "boolean"
      ? livePrice.verifiedContract
      : typeof raw.verified_contract === "boolean"
        ? raw.verified_contract
        : undefined;
  const possibleSpam =
    typeof livePrice?.possibleSpam === "boolean" ? livePrice.possibleSpam : raw.possible_spam;
  const securityScore = toNumber(livePrice?.securityScore, NaN);
  if (
    shouldDropToken({
      name,
      symbol,
      usdValue,
      possibleSpam,
      nativeToken: raw.native_token,
      verifiedContract,
      securityScore: Number.isFinite(securityScore) ? securityScore : undefined,
    })
  ) {
    return null;
  }
  const logoUrl =
    typeof raw.logo === "string" && raw.logo.length > 0
      ? raw.logo
      : typeof raw.thumbnail === "string" && raw.thumbnail.length > 0
        ? raw.thumbnail
        : PLACEHOLDER_TOKEN_LOGO;

  return {
    id: address.toLowerCase(),
    name,
    symbol,
    logoUrl,
    balance: balanceLabel,
    quantity: balanceAmount > 0 ? balanceAmount : undefined,
    unitPriceUsd: effectiveUnitPriceUsd > 0 ? effectiveUnitPriceUsd : undefined,
    change24h,
    usdValue,
    chain: evmChainLabel(chain),
    chainKey: chain,
  };
}

async function fetchEvmTokenPrices(
  apiKey: string,
  tokenAddresses: string[],
  chain: string
): Promise<Map<string, MoralisEvmBatchPrice>> {
  const out = new Map<string, MoralisEvmBatchPrice>();
  const unique = Array.from(
    new Set(
      tokenAddresses
        .map((t) => t.trim().toLowerCase())
        .filter((t) => /^0x[a-f0-9]{40}$/.test(t) && t !== "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee")
    )
  );
  if (unique.length === 0) return out;

  for (let i = 0; i < unique.length; i += 30) {
    const chunk = unique.slice(i, i + 30);
    const path = `/erc20/prices?chain=${chain}&include=percent_change`;
    const res = await fetchMoralisJson(apiKey, path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tokens: chunk.map((token_address) => ({ token_address })),
      }),
    });
    if (!res.ok || !Array.isArray(res.data)) continue;

    for (const row of res.data as MoralisEvmBatchPrice[]) {
      if (typeof row.tokenAddress === "string") {
        out.set(row.tokenAddress.toLowerCase(), row);
      }
    }
  }

  return out;
}

function mapSolanaToTokenHolding(raw: MoralisSolTokenRow, usdPrice: number, index: number): TokenHolding | null {
  const mint = (raw.mint || `sol-${index}`).trim();
  const symbol = (raw.symbol || "?").slice(0, 12);
  const name = raw.name || symbol;
  const amount = toNumber(raw.amount, 0);
  const usdValue = amount * usdPrice;
  const change24h = 0;
  if (
    shouldDropToken({
      name,
      symbol,
      usdValue,
      possibleSpam: raw.possibleSpam,
      verifiedContract: raw.isVerifiedContract,
    })
  ) {
    return null;
  }

  return {
    id: mint,
    name,
    symbol,
    logoUrl: raw.logo || PLACEHOLDER_TOKEN_LOGO,
    balance: `${amount.toLocaleString("en-US", { maximumFractionDigits: 8 })} ${symbol}`.trim(),
    quantity: amount > 0 ? amount : undefined,
    unitPriceUsd: usdPrice > 0 ? usdPrice : undefined,
    change24h,
    usdValue,
    chain: "Solana",
    chainKey: "solana",
  };
}

function pickNftImage(row: MoralisNftRow): string {
  const meta =
    row.normalized_metadata?.image ||
    row.metadata?.image_url ||
    row.metadata?.image ||
    row.media?.media_collection?.high?.url ||
    row.media?.original_media_url ||
    "";
  if (typeof meta === "string" && meta.startsWith("ipfs://")) {
    return `https://ipfs.io/ipfs/${meta.replace("ipfs://", "")}`;
  }
  return typeof meta === "string" ? meta : "";
}

function mapNftToNftHolding(raw: MoralisNftRow, index: number): NftHolding {
  const contract = (raw.token_address ?? `nft-${index}`).toLowerCase();
  const tokenId = raw.token_id ?? String(index);
  const id = `${contract}-${tokenId}`;

  const collectionName = raw.name || raw.symbol || "Collection";
  const displayName =
    raw.normalized_metadata?.name ||
    raw.metadata?.name ||
    `${collectionName} #${tokenId}`;

  const floorEth = raw.floor_price != null ? toNumber(raw.floor_price, 0) : 0;
  const floorUsd = raw.floor_price_usd != null ? toNumber(raw.floor_price_usd, 0) : 0;

  const floorLabel =
    floorEth > 0 ? `${floorEth.toLocaleString("en-US", { maximumFractionDigits: 4 })} ETH` : "—";

  return {
    id,
    name: displayName,
    collection: collectionName,
    floor: floorLabel,
    estimatedValue: floorUsd > 0 ? formatUsd(floorUsd) : "—",
    imageUrl: pickNftImage(raw) || PLACEHOLDER_TOKEN_LOGO,
  };
}

function buildKpiMetrics(
  headlineTotalUsd: number,
  tokenTotalUsd: number,
  nftTotalUsd: number,
  tokens: TokenHolding[]
): KpiMetric[] {
  let weightedChange = 0;
  let weightSum = 0;
  for (const t of tokens) {
    if (t.usdValue > 0) {
      weightedChange += t.change24h * t.usdValue;
      weightSum += t.usdValue;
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
      value: formatUsd(headlineTotalUsd),
      delta: changeLabel,
      trend: changeTrend,
    },
    {
      label: "Net Worth",
      value: formatUsd(tokenTotalUsd),
      delta: `${tokens.length} tokens (incl. ETH)`,
      trend: tokenTotalUsd > 0 ? "up" : "flat",
    },
    {
      label: "NFTs",
      value: formatUsd(nftTotalUsd),
      delta: nftTotalUsd > 0 ? "Net worth est." : "—",
      trend: nftTotalUsd > 0 ? "up" : "flat",
    },
    {
      label: "24h Change",
      value: changeLabel,
      delta: "Tokens (avg)",
      trend: changeTrend,
    },
  ];
}

async function fetchJson(
  url: string,
  apiKey: string,
  init?: RequestInit
): Promise<{ ok: boolean; data: unknown; status: number }> {
  if (!apiKey) {
    return { ok: false, data: null, status: 401 };
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: {
          ...moralisHeaders(apiKey),
          ...(init?.headers ?? {}),
        },
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429 && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 450 * (attempt + 1)));
        continue;
      }
      return { ok: res.ok, data, status: res.status };
    } catch {
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
        continue;
      }
      return { ok: false, data: null, status: 0 };
    }
  }
  return { ok: false, data: null, status: 0 };
}

async function fetchMoralisJson(
  apiKey: string,
  path: string,
  init?: RequestInit
): Promise<{ ok: boolean; data: unknown; status: number }> {
  return fetchJson(`${MORALIS_BASE}${path}`, apiKey, init);
}

async function fetchSolanaJson(
  apiKey: string,
  path: string,
  init?: RequestInit
): Promise<{ ok: boolean; data: unknown; status: number }> {
  return fetchJson(`${MORALIS_SOLANA_BASE}${path}`, apiKey, init);
}

async function fetchCoingeckoSimplePrices(
  ids: string[]
): Promise<Record<string, { usd?: number; usd_24h_change?: number }>> {
  if (ids.length === 0) return {};
  const deduped = Array.from(new Set(ids));
  const qs = new URLSearchParams({
    ids: deduped.join(","),
    vs_currencies: "usd",
    include_24hr_change: "true",
  });
  try {
    const res = await fetch(`${COINGECKO_BASE}/simple/price?${qs.toString()}`, {
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as Record<
      string,
      { usd?: number; usd_24h_change?: number }
    >;
    return res.ok && data ? data : {};
  } catch {
    return {};
  }
}

const MISSING_KEY_MESSAGE =
  "Missing Moralis API key. Add MORALIS_API_KEY or NEXT_PUBLIC_MORALIS_API_KEY to .env.local next to package.json (not inside .next/), then restart npm run dev.";

/**
 * Fetches and maps Moralis data. Pass the API key from a Route Handler / Server Action
 * so both `MORALIS_API_KEY` (server-only) and public keys work.
 */
export async function getWalletPortfolio(address: string, apiKey: string): Promise<WalletPortfolio> {
  const trimmed = address.trim();
  if (!trimmed) {
    return {
      walletAddress: "",
      walletLabel: "",
      portfolioValue: "$0",
      kpiMetrics: buildKpiMetrics(0, 0, 0, []),
      tokenHoldings: [],
      nftHoldings: [],
      loadError: "Wallet address is required.",
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
    };
  }

  if (!isValidEthAddress(trimmed)) {
    return {
      walletAddress: trimmed,
      walletLabel: shortAddress(trimmed),
      portfolioValue: "$0",
      kpiMetrics: buildKpiMetrics(0, 0, 0, []),
      tokenHoldings: [],
      nftHoldings: [],
      loadError: "Invalid Ethereum address (expected 0x + 40 hex characters).",
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
    };
  }

  if (!apiKey.trim()) {
    return {
      walletAddress: trimmed,
      walletLabel: shortAddress(trimmed),
      portfolioValue: "$0",
      kpiMetrics: buildKpiMetrics(0, 0, 0, []),
      tokenHoldings: [],
      nftHoldings: [],
      loadError: MISSING_KEY_MESSAGE,
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
    };
  }

  const key = apiKey.trim();
  const errors: string[] = [];
  const tokenRowsByChain = new Map<string, MoralisErc20Row[]>();

  try {
    const chainResults = await Promise.all(
      EVM_CHAINS.map(async (chain) => {
        const tw = await fetchAllWalletTokens(key, trimmed, chain);
        return { chain, tw };
      })
    );
    for (const { chain, tw } of chainResults) {
      if (tw.rows.length > 0) {
        tokenRowsByChain.set(chain, tw.rows);
      } else if (!tw.ok && tw.status !== 404 && tw.message && !shouldIgnoreChainError(tw.message)) {
        errors.push(`${chain}: ${tw.message}`);
      }
    }
  } catch {
    return {
      walletAddress: trimmed,
      walletLabel: shortAddress(trimmed),
      portfolioValue: "$0",
      kpiMetrics: buildKpiMetrics(0, 0, 0, []),
      tokenHoldings: [],
      nftHoldings: [],
      loadError: "Network error while contacting chain APIs.",
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
    };
  }

  const allTokenRows = Array.from(tokenRowsByChain.entries());
  const mappedNested = await Promise.all(
    allTokenRows.map(async ([chain, rows]) => {
      const priceMap = await fetchEvmTokenPrices(
        key,
        rows.map((r) => (r.token_address ? r.token_address.toLowerCase() : "")).filter(Boolean),
        chain
      );
      return rows
        .map((row, i) => {
          const addr = (row.token_address || "").toLowerCase();
          return mapErc20ToTokenHolding(row, i, priceMap.get(addr), chain);
        })
        .filter((t): t is TokenHolding => t !== null);
    })
  );
  const mappedTokens = mappedNested.flat();

  const tokenHoldings = mergeTokenAliases(mappedTokens).sort((a, b) => b.usdValue - a.usdValue);

  const encoded = encodeURIComponent(trimmed);
  const nftPath = `/${encoded}/nft?chain=eth`;
  let nftHoldings: NftHolding[] = [];
  const nftRes = await fetchMoralisJson(key, nftPath);
  if (nftRes.ok && nftRes.data != null) {
    const rows = extractResultArray(nftRes.data) as MoralisNftRow[];
    nftHoldings = rows.map((row, i) => mapNftToNftHolding(row, i));
  }

  const tokenTotalUsd = tokenHoldings.reduce((s, t) => s + t.usdValue, 0);
  const headlineUsd = tokenTotalUsd;
  const nftForKpi = 0;
  const portfolioValue = formatUsd(headlineUsd);
  const kpiMetrics = buildKpiMetrics(headlineUsd, tokenTotalUsd, nftForKpi, tokenHoldings);
  const loadError = errors.length > 0 ? errors.join(" ") : null;

  return {
    walletAddress: trimmed,
    walletLabel: shortAddress(trimmed),
    portfolioValue,
    kpiMetrics,
    tokenHoldings,
    nftHoldings,
    loadError,
    totals: {
      headlineUsd,
      tokenUsd: tokenTotalUsd,
      nftUsd: nftForKpi,
    },
  };
}

async function getSolanaWalletPortfolio(address: string, apiKey: string): Promise<WalletPortfolio> {
  const trimmed = address.trim();
  if (!trimmed) {
    return {
      walletAddress: "",
      walletLabel: "",
      portfolioValue: "$0",
      kpiMetrics: buildKpiMetrics(0, 0, 0, []),
      tokenHoldings: [],
      nftHoldings: [],
      loadError: "Wallet address is required.",
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
    };
  }
  if (classifyWalletAddress(trimmed) !== "solana") {
    return {
      walletAddress: trimmed,
      walletLabel: shortAddress(trimmed),
      portfolioValue: "$0",
      kpiMetrics: buildKpiMetrics(0, 0, 0, []),
      tokenHoldings: [],
      nftHoldings: [],
      loadError: "Invalid Solana address.",
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
    };
  }
  if (!apiKey.trim()) {
    return {
      walletAddress: trimmed,
      walletLabel: shortAddress(trimmed),
      portfolioValue: "$0",
      kpiMetrics: buildKpiMetrics(0, 0, 0, []),
      tokenHoldings: [],
      nftHoldings: [],
      loadError: MISSING_KEY_MESSAGE,
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
    };
  }

  const key = apiKey.trim();
  const encoded = encodeURIComponent(trimmed);
  const errors: string[] = [];

  const portfolioPath = `/account/${SOLANA_NETWORK}/${encoded}/portfolio?excludeSpam=true`;
  const portfolioRes = await fetchSolanaJson(key, portfolioPath);
  if (!portfolioRes.ok || !portfolioRes.data || typeof portfolioRes.data !== "object") {
    const detail = extractMoralisMessage(portfolioRes.data);
    return {
      walletAddress: trimmed,
      walletLabel: shortAddress(trimmed),
      portfolioValue: "$0",
      kpiMetrics: buildKpiMetrics(0, 0, 0, []),
      tokenHoldings: [],
      nftHoldings: [],
      loadError: detail || `Solana portfolio request failed (${portfolioRes.status || "network"}).`,
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
    };
  }

  const solData = portfolioRes.data as MoralisSolPortfolio;
  const tokenRows = Array.isArray(solData.tokens) ? solData.tokens : [];
  const mintSet = new Set<string>();
  mintSet.add(SOLANA_WRAPPED_SOL_MINT);
  for (const row of tokenRows) {
    if (row.mint) mintSet.add(row.mint);
  }

  const pricePath = `/token/${SOLANA_NETWORK}/prices`;
  const priceRes = await fetchSolanaJson(key, pricePath, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      addresses: Array.from(mintSet).slice(0, 100),
    }),
  });

  const priceMap = new Map<string, MoralisSolPrice>();
  if (priceRes.ok && Array.isArray(priceRes.data)) {
    for (const p of priceRes.data as MoralisSolBatchPriceResponse) {
      if (typeof p.tokenAddress === "string" && p.tokenAddress) {
        priceMap.set(p.tokenAddress, p);
      }
    }
  } else {
    const detail = extractMoralisMessage(priceRes.data);
    errors.push(detail || "Solana token pricing unavailable; values may be incomplete.");
  }

  const solAmount = toNumber(solData.nativeBalance?.solana, 0);
  const solPrice = toNumber(priceMap.get(SOLANA_WRAPPED_SOL_MINT)?.usdPrice, 0);
  const solChange = toNumber(priceMap.get(SOLANA_WRAPPED_SOL_MINT)?.usdPrice24hrPercentChange, 0);
  const solHolding: TokenHolding | null =
    solAmount > 0 && solPrice > 0
      ? {
          id: SOLANA_WRAPPED_SOL_MINT,
          name: "Solana",
          symbol: "SOL",
          logoUrl: "https://assets.coingecko.com/coins/images/4128/small/solana.png",
          balance: `${solAmount.toLocaleString("en-US", { maximumFractionDigits: 8 })} SOL`,
          quantity: solAmount,
          unitPriceUsd: solPrice,
          change24h: solChange,
          usdValue: solAmount * solPrice,
          chain: "Solana",
          chainKey: "solana",
        }
      : null;

  let tokenHoldings = tokenRows
    .map((row, i) => {
      const price = toNumber(priceMap.get(row.mint || "")?.usdPrice, 0);
      return mapSolanaToTokenHolding(row, price, i);
    })
    .filter((t): t is TokenHolding => t !== null);

  if (solHolding) tokenHoldings.unshift(solHolding);
  tokenHoldings = mergeTokenAliases(tokenHoldings);

  const tokenTotalUsd = tokenHoldings.reduce((sum, t) => sum + t.usdValue, 0);
  const headlineUsd = tokenTotalUsd;
  const nftUsd = 0;

  return {
    walletAddress: trimmed,
    walletLabel: shortAddress(trimmed),
    portfolioValue: formatUsd(headlineUsd),
    kpiMetrics: buildKpiMetrics(headlineUsd, tokenTotalUsd, nftUsd, tokenHoldings),
    tokenHoldings: tokenHoldings.sort((a, b) => b.usdValue - a.usdValue),
    nftHoldings: [],
    loadError: errors.length > 0 ? errors.join(" ") : null,
    totals: {
      headlineUsd,
      tokenUsd: tokenTotalUsd,
      nftUsd,
    },
  };
}

type UnisatBrc20BalanceRow = {
  ticker?: string;
  decimal?: number;
  overallBalance?: string;
  transferableBalance?: string;
  availableBalance?: string;
};

type UnisatBrc20SummaryResponse = {
  code?: number;
  msg?: string;
  data?: {
    total?: number;
    detail?: UnisatBrc20BalanceRow[];
  };
};

type UnisatBrc20MarketRow = {
  tick?: string;
  curPrice?: number | string;
  changePercent?: number | string;
};

type UnisatBrc20MarketResponse = {
  code?: number;
  msg?: string;
  data?: {
    BTCPrice?: number | string;
    list?: UnisatBrc20MarketRow[];
  };
};

type SuiBalanceRow = {
  coinType?: string;
  totalBalance?: string;
};

type SuiCoinMetadata = {
  id?: string;
  decimals?: number;
  name?: string;
  symbol?: string;
  iconUrl?: string;
};

type DexpaprikaTokenResponse = {
  id?: string;
  name?: string;
  symbol?: string;
  summary?: {
    price_usd?: number | string;
    "24h"?: {
      last_price_usd_change?: number | string;
    };
  };
};

async function suiRpc<T>(method: string, params: unknown[]): Promise<T | null> {
  try {
    const rpcRes = await fetch("https://fullnode.mainnet.sui.io:443", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method,
        params,
      }),
      cache: "no-store",
    });
    const rpcData = (await rpcRes.json().catch(() => ({}))) as { result?: T };
    return rpcData.result ?? null;
  } catch {
    return null;
  }
}

async function fetchDexpaprikaSuiToken(coinType: string): Promise<DexpaprikaTokenResponse | null> {
  try {
    const url = `https://api.dexpaprika.com/networks/sui/tokens/${encodeURIComponent(coinType)}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json().catch(() => null)) as DexpaprikaTokenResponse | null;
  } catch {
    return null;
  }
}

async function fetchUnisatBrc20Balances(address: string): Promise<UnisatBrc20BalanceRow[]> {
  try {
    const res = await fetch(
      `https://open-api.unisat.io/v1/indexer/address/${encodeURIComponent(address)}/brc20/summary`,
      { cache: "no-store" }
    );
    const data = (await res.json().catch(() => ({}))) as UnisatBrc20SummaryResponse;
    if (!res.ok || data.code !== 0) return [];
    return Array.isArray(data.data?.detail) ? data.data.detail : [];
  } catch {
    return [];
  }
}

async function fetchUnisatBrc20Market(
  tickers: string[]
): Promise<{ btcPrice: number; byTicker: Map<string, UnisatBrc20MarketRow> }> {
  const deduped = Array.from(new Set(tickers.map((t) => t.trim()).filter(Boolean)));
  if (deduped.length === 0) return { btcPrice: 0, byTicker: new Map() };
  try {
    const res = await fetch("https://open-api.unisat.io/v3/market/brc20/auction/brc20_types", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticks: deduped,
        timeType: "day1",
      }),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as UnisatBrc20MarketResponse;
    if (!res.ok || data.code !== 0) return { btcPrice: 0, byTicker: new Map() };
    const byTicker = new Map<string, UnisatBrc20MarketRow>();
    for (const row of data.data?.list ?? []) {
      if (typeof row.tick === "string" && row.tick.length > 0) {
        byTicker.set(row.tick.toLowerCase(), row);
      }
    }
    return {
      btcPrice: toNumber(data.data?.BTCPrice, 0),
      byTicker,
    };
  } catch {
    return { btcPrice: 0, byTicker: new Map() };
  }
}

async function getBitcoinWalletPortfolio(address: string): Promise<WalletPortfolio> {
  const trimmed = address.trim();
  if (!trimmed) {
    return {
      walletAddress: "",
      walletLabel: "",
      portfolioValue: "$0",
      kpiMetrics: buildKpiMetrics(0, 0, 0, []),
      tokenHoldings: [],
      nftHoldings: [],
      loadError: "Wallet address is required.",
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
    };
  }

  let btcAmount = 0;
  let btcUsd = 0;
  let btcChange = 0;
  const errors: string[] = [];

  try {
    const balanceRes = await fetch(
      `https://blockchain.info/balance?active=${encodeURIComponent(trimmed)}`,
      { cache: "no-store" }
    );
    const balanceData = (await balanceRes.json().catch(() => ({}))) as Record<
      string,
      { final_balance?: number }
    >;
    const satoshis = toNumber(balanceData?.[trimmed]?.final_balance, 0);
    btcAmount = satoshis / 100_000_000;
  } catch {
    errors.push("Unable to fetch Bitcoin balance.");
  }

  const prices = await fetchCoingeckoSimplePrices(["bitcoin"]);
  btcUsd = toNumber(prices.bitcoin?.usd, 0);
  btcChange = toNumber(prices.bitcoin?.usd_24h_change, 0);
  if (btcUsd <= 0) {
    try {
      const fallbackRes = await fetch("https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT", {
        cache: "no-store",
      });
      const fallback = (await fallbackRes.json().catch(() => ({}))) as {
        lastPrice?: string;
        priceChangePercent?: string;
      };
      btcUsd = toNumber(fallback.lastPrice, 0);
      btcChange = toNumber(fallback.priceChangePercent, 0);
    } catch {
      // no-op
    }
  }
  if (btcUsd <= 0) {
    errors.push("Unable to fetch Bitcoin price.");
  }

  const brcRows = await fetchUnisatBrc20Balances(trimmed);
  const market = await fetchUnisatBrc20Market(
    brcRows
      .map((r) => (r.ticker ? r.ticker.toLowerCase() : ""))
      .filter(Boolean)
  );
  if (btcUsd <= 0 && market.btcPrice > 0) {
    btcUsd = market.btcPrice;
  }

  const tokenHoldings: TokenHolding[] = [];
  const btcUsdValue = btcAmount * btcUsd;
  if (btcUsdValue > 0) {
    tokenHoldings.push({
      id: "btc-native",
      name: "Bitcoin",
      symbol: "BTC",
      logoUrl: "https://assets.coingecko.com/coins/images/1/small/bitcoin.png",
      balance: `${btcAmount.toLocaleString("en-US", { maximumFractionDigits: 8 })} BTC`,
      quantity: btcAmount,
      unitPriceUsd: btcUsd > 0 ? btcUsd : undefined,
      change24h: btcChange,
      usdValue: btcUsdValue,
      chain: "Bitcoin",
      chainKey: "btc",
    });
  }

  for (const row of brcRows) {
    const ticker = row.ticker || "";
    if (!ticker) continue;
    const amount = toNumber(row.overallBalance, 0);
    if (amount <= 0) continue;
    const m = market.byTicker.get(ticker.toLowerCase());
    const tokenBtcPrice = toNumber(m?.curPrice, 0) / 100_000_000;
    const tokenUsdPrice = tokenBtcPrice * btcUsd;
    const usdValue = amount * tokenUsdPrice;
    if (
      shouldDropToken({
        name: `BRC-20 ${ticker.toUpperCase()}`,
        symbol: ticker.toUpperCase(),
        usdValue,
      })
    ) {
      continue;
    }
    tokenHoldings.push({
      id: `brc20-${ticker.toLowerCase()}`,
      name: `BRC-20 ${ticker.toUpperCase()}`,
      symbol: ticker.toUpperCase(),
      logoUrl: "https://assets.coingecko.com/coins/images/1/small/bitcoin.png",
      balance: `${amount.toLocaleString("en-US", { maximumFractionDigits: 8 })} ${ticker.toUpperCase()}`,
      quantity: amount,
      unitPriceUsd: tokenUsdPrice > 0 ? tokenUsdPrice : undefined,
      change24h: toNumber(m?.changePercent, 0),
      usdValue,
      chain: "Bitcoin",
      chainKey: "btc",
    });
  }

  tokenHoldings.sort((a, b) => b.usdValue - a.usdValue);
  const totalUsd = tokenHoldings.reduce((sum, t) => sum + t.usdValue, 0);

  return {
    walletAddress: trimmed,
    walletLabel: shortAddress(trimmed),
    portfolioValue: formatUsd(totalUsd),
    kpiMetrics: buildKpiMetrics(totalUsd, totalUsd, 0, tokenHoldings),
    tokenHoldings,
    nftHoldings: [],
    loadError: errors.length > 0 ? errors.join(" ") : null,
    totals: { headlineUsd: totalUsd, tokenUsd: totalUsd, nftUsd: 0 },
  };
}

async function getSuiWalletPortfolio(address: string): Promise<WalletPortfolio> {
  const trimmed = address.trim();
  if (!trimmed) {
    return {
      walletAddress: "",
      walletLabel: "",
      portfolioValue: "$0",
      kpiMetrics: buildKpiMetrics(0, 0, 0, []),
      tokenHoldings: [],
      nftHoldings: [],
      loadError: "Wallet address is required.",
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
    };
  }

  const errors: string[] = [];
  const balances = (await suiRpc<SuiBalanceRow[]>("suix_getAllBalances", [trimmed])) ?? [];
  if (!Array.isArray(balances)) {
    return {
      walletAddress: trimmed,
      walletLabel: shortAddress(trimmed),
      portfolioValue: "$0",
      kpiMetrics: buildKpiMetrics(0, 0, 0, []),
      tokenHoldings: [],
      nftHoldings: [],
      loadError: "Unable to fetch Sui balances.",
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
    };
  }

  const nonZeroBalances = balances.filter((b) => toNumber(b.totalBalance, 0) > 0 && !!b.coinType);
  const tokenHoldings: TokenHolding[] = [];
  let missingPriceCount = 0;

  await Promise.all(
    nonZeroBalances.map(async (b, idx) => {
      const coinType = b.coinType || "";
      const metadata = await suiRpc<SuiCoinMetadata>("suix_getCoinMetadata", [coinType]);
      const market = await fetchDexpaprikaSuiToken(coinType);
      const decimals = typeof metadata?.decimals === "number" ? metadata.decimals : 9;
      const amountRaw = toNumber(b.totalBalance, 0);
      const amount = amountRaw / 10 ** decimals;
      const usdPrice = toNumber(market?.summary?.price_usd, 0);
      const change24h = toNumber(market?.summary?.["24h"]?.last_price_usd_change, 0);
      const symbol = (metadata?.symbol || market?.symbol || `SUI-${idx + 1}`).slice(0, 16);
      const name = metadata?.name || market?.name || symbol;
      const usdValue = amount * usdPrice;
      if (usdPrice <= 0) {
        missingPriceCount += 1;
      }
      if (
        shouldDropToken({
          name,
          symbol,
          usdValue,
        })
      ) {
        return;
      }
      tokenHoldings.push({
        id: coinType.toLowerCase(),
        name,
        symbol,
        logoUrl: metadata?.iconUrl || "https://assets.coingecko.com/coins/images/26375/small/sui-ocean-square.png",
        balance: `${amount.toLocaleString("en-US", { maximumFractionDigits: 8 })} ${symbol}`,
        quantity: amount,
        unitPriceUsd: usdPrice > 0 ? usdPrice : undefined,
        change24h,
        usdValue,
        chain: "Sui",
        chainKey: "sui",
      });
    })
  );

  tokenHoldings.sort((a, b) => b.usdValue - a.usdValue);
  const totalUsd = tokenHoldings.reduce((sum, t) => sum + t.usdValue, 0);
  if (nonZeroBalances.length > 0 && tokenHoldings.length === 0 && missingPriceCount > 0) {
    errors.push("Sui token balances found, but prices were unavailable for valuation.");
  }

  return {
    walletAddress: trimmed,
    walletLabel: shortAddress(trimmed),
    portfolioValue: formatUsd(totalUsd),
    kpiMetrics: buildKpiMetrics(totalUsd, totalUsd, 0, tokenHoldings),
    tokenHoldings,
    nftHoldings: [],
    loadError: errors.length > 0 ? errors.join(" ") : null,
    totals: { headlineUsd: totalUsd, tokenUsd: totalUsd, nftUsd: 0 },
  };
}

const MAX_PORTFOLIO_WALLETS = 10;

export type AddressKind = "evm" | "solana" | "bitcoin" | "sui" | "other";

export function classifyWalletAddress(raw: string): AddressKind {
  const t = raw.trim();
  if (/^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,90}$/.test(t)) return "bitcoin";
  if (/^0x[a-fA-F0-9]{64}$/.test(t)) return "sui";
  if (/^0x[a-fA-F0-9]{40}$/.test(t)) return "evm";
  if (/^[1-9A-HJ-NP-Za-km-z]{32,48}$/.test(t)) return "solana";
  return "other";
}

/**
 * Fetches several wallets in parallel and merges holdings across supported chains.
 */
export async function getAggregatedPortfolio(
  rawAddresses: string[],
  apiKey: string,
  meta?: { portfolioLabel?: string }
): Promise<WalletPortfolio> {
  const trimmed = rawAddresses.map((a) => a.trim()).filter(Boolean);
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const a of trimmed) {
    const k = a.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    unique.push(a);
  }

  if (unique.length === 0) {
    return {
      walletAddress: "",
      walletLabel: meta?.portfolioLabel ?? "My Portfolio",
      portfolioValue: "$0",
      kpiMetrics: buildKpiMetrics(0, 0, 0, []),
      tokenHoldings: [],
      nftHoldings: [],
      loadError: "Add at least one wallet address.",
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
    };
  }

  const limited = unique.slice(0, MAX_PORTFOLIO_WALLETS);
  const evm: string[] = [];
  const solana: string[] = [];
  const bitcoin: string[] = [];
  const sui: string[] = [];
  const deferred: string[] = [];

  for (const a of limited) {
    const kind = classifyWalletAddress(a);
    if (kind === "evm") evm.push(a);
    else if (kind === "solana") solana.push(a);
    else if (kind === "bitcoin") bitcoin.push(a);
    else if (kind === "sui") sui.push(a);
    else deferred.push(a);
  }

  if (evm.length === 0 && solana.length === 0 && bitcoin.length === 0 && sui.length === 0) {
    const msg =
      deferred.length > 0
        ? "No supported wallet addresses found in this list."
        : "No supported wallet addresses.";
    return {
      walletAddress: "",
      walletLabel: meta?.portfolioLabel ?? "My Portfolio",
      portfolioValue: "$0",
      kpiMetrics: buildKpiMetrics(0, 0, 0, []),
      tokenHoldings: [],
      nftHoldings: [],
      loadError: msg,
      totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
      aggregatedFrom: [],
      deferredWallets: deferred,
    };
  }

  const [evmResults, solResults, btcResults, suiResults] = await Promise.all([
    Promise.all(evm.map((addr) => getWalletPortfolio(addr, apiKey))),
    Promise.all(solana.map((addr) => getSolanaWalletPortfolio(addr, apiKey))),
    Promise.all(bitcoin.map((addr) => getBitcoinWalletPortfolio(addr))),
    Promise.all(sui.map((addr) => getSuiWalletPortfolio(addr))),
  ]);
  const results = [...evmResults, ...solResults, ...btcResults, ...suiResults];

  let headlineUsd = 0;
  let tokenUsdSum = 0;
  let nftUsdSum = 0;
  const allTokens: TokenHolding[] = [];
  const allNfts: NftHolding[] = [];
  const errBits: string[] = [];

  for (const r of results) {
    headlineUsd += r.totals?.headlineUsd ?? 0;
    tokenUsdSum += r.totals?.tokenUsd ?? 0;
    nftUsdSum += r.totals?.nftUsd ?? 0;

    const src = r.walletLabel;
    for (const t of r.tokenHoldings) {
      allTokens.push({
        ...t,
        sourceWallet: src,
        sourceWalletAddress: r.walletAddress,
      });
    }
    for (const n of r.nftHoldings) {
      allNfts.push({
        ...n,
        id: `${r.walletAddress.toLowerCase()}-${n.id}`,
      });
    }
    if (r.loadError) {
      errBits.push(`${r.walletLabel}: ${r.loadError}`);
    }
  }

  allTokens.sort((a, b) => b.usdValue - a.usdValue);
  const kpiMetrics = buildKpiMetrics(headlineUsd, tokenUsdSum, nftUsdSum, allTokens);
  const portfolioValue = formatUsd(headlineUsd);

  let loadError: string | null = errBits.length > 0 ? errBits.join(" • ") : null;
  if (deferred.length > 0) {
    const defMsg = `${deferred.length} unsupported address(es) saved for later.`;
    loadError = loadError ? `${loadError} ${defMsg}` : defMsg;
  }

  const supportedCount = evm.length + solana.length + bitcoin.length + sui.length;
  const label = meta?.portfolioLabel ?? `My Portfolio (${supportedCount})`;

  return {
    walletAddress: [...evm, ...solana, ...bitcoin, ...sui].join(","),
    walletLabel: label,
    portfolioValue,
    kpiMetrics,
    tokenHoldings: allTokens,
    nftHoldings: allNfts,
    loadError,
    totals: {
      headlineUsd,
      tokenUsd: tokenUsdSum,
      nftUsd: nftUsdSum,
    },
    aggregatedFrom: [...evm, ...solana, ...bitcoin, ...sui],
    deferredWallets: deferred.length > 0 ? deferred : undefined,
  };
}

export async function getSingleWalletPortfolio(address: string, apiKey: string): Promise<WalletPortfolio> {
  const kind = classifyWalletAddress(address);
  if (kind === "solana") {
    return getSolanaWalletPortfolio(address, apiKey);
  }
  if (kind === "bitcoin") {
    return getBitcoinWalletPortfolio(address);
  }
  if (kind === "sui") {
    return getSuiWalletPortfolio(address);
  }
  if (kind === "evm") {
    return getWalletPortfolio(address, apiKey);
  }
  return {
    walletAddress: address.trim(),
    walletLabel: shortAddress(address.trim()),
    portfolioValue: "$0",
    kpiMetrics: buildKpiMetrics(0, 0, 0, []),
    tokenHoldings: [],
    nftHoldings: [],
    loadError: "Unsupported wallet format. Use EVM (0x...), Solana, Bitcoin, or Sui addresses.",
    totals: { headlineUsd: 0, tokenUsd: 0, nftUsd: 0 },
  };
}
