const MAGIC_EDEN_BASE_URL = "https://api-mainnet.magiceden.dev/v2";
const COINGECKO_SOL_PRICE_URL =
  "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd";

const CACHE_TTL = 300_000; // 5 minutes
const MAX_RETRIES = 3;
const BASE_BACKOFF_MS = 300;
const MIN_REQUEST_INTERVAL_MS = 550; // ~1.8 QPS max, under free-tier guidance.

type CacheEntry<T> = {
  data: T;
  timestamp: number;
};

const responseCache = new Map<string, CacheEntry<unknown>>();
let lastRequestAt = 0;
let requestQueue: Promise<void> = Promise.resolve();

type MagicEdenCollectionStatsRaw = {
  symbol?: string;
  floorPrice?: number;
  volumeAll?: number;
  volume24hr?: number;
  listedCount?: number;
};

type MagicEdenListingRaw = {
  tokenMint?: string;
  mintAddress?: string;
  id?: string;
  title?: string;
  name?: string;
  img?: string;
  image?: string;
  imageUrl?: string;
  price?: number;
};

type MagicEdenWalletTokenRaw = {
  mintAddress?: string;
  tokenMint?: string;
  name?: string;
  title?: string;
  image?: string;
  img?: string;
  imageUrl?: string;
  collectionName?: string;
  collection?: string;
  collectionSymbol?: string;
  symbol?: string;
  listedPrice?: number;
  listPrice?: number;
  price?: number;
};

type MagicEdenWalletActivityRaw = {
  tokenMint?: string;
  mintAddress?: string;
  type?: string;
  price?: number;
  blockTime?: number;
};

type MagicEdenTokenListingRaw = {
  tokenMint?: string;
  mintAddress?: string;
  token?: {
    image?: string;
    img?: string;
    imageUrl?: string;
    name?: string;
    title?: string;
  };
  price?: number;
};

type MagicEdenTokenMetadataRaw = {
  mintAddress?: string;
  tokenMint?: string;
  name?: string;
  title?: string;
  image?: string;
  img?: string;
  imageUrl?: string;
  collectionName?: string;
  collection?: {
    name?: string;
    symbol?: string;
  };
  collectionSymbol?: string;
  symbol?: string;
};

export type MagicEdenCollectionStats = {
  symbol: string;
  floorPriceSol: number;
  floorPriceUsd: number;
  volume24hSol: number;
  volume24hUsd: number;
  listedCount: number;
};

export type MagicEdenListing = {
  mint: string;
  name: string;
  imageUrl: string;
  priceSol: number;
  priceUsd: number;
};

export type MagicEdenWalletToken = {
  mint: string;
  name: string;
  imageUrl: string;
  collectionName: string;
  collectionSymbol: string;
  floorHintSol: number;
  floorHintUsd: number;
};

export type MagicEdenWalletActivity = {
  mint: string;
  type: string;
  priceSol: number;
  priceUsd: number;
  blockTime: number;
};

export type MagicEdenTokenListing = {
  mint: string;
  name: string;
  imageUrl: string;
  priceSol: number;
  priceUsd: number;
};

export type MagicEdenTokenMetadata = {
  mint: string;
  name: string;
  imageUrl: string;
  collectionName: string;
  collectionSymbol: string;
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toSolAmount(value: unknown): number {
  const n = toNumber(value, 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  // Some endpoints emit SOL values, others lamports.
  return n > 1_000_000 ? n / 1e9 : n;
}

function getCached<T>(key: string): T | null {
  const entry = responseCache.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL) {
    responseCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached<T>(key: string, data: T): void {
  responseCache.set(key, { data, timestamp: Date.now() });
}

async function fetchJsonWithCache<T>(url: string): Promise<T | null> {
  const cached = getCached<T>(url);
  if (cached) return cached;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      requestQueue = requestQueue.then(async () => {
        const now = Date.now();
        const waitMs = Math.max(0, MIN_REQUEST_INTERVAL_MS - (now - lastRequestAt));
        if (waitMs > 0) await delay(waitMs);
        lastRequestAt = Date.now();
      });
      await requestQueue;

      const res = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
        cache: "no-store",
      });

      if (res.status === 429) {
        const backoffMs = BASE_BACKOFF_MS * 2 ** attempt;
        console.warn(`[MagicEden] Rate limited (429) for ${url}. Backing off ${backoffMs}ms.`);
        if (attempt < MAX_RETRIES - 1) {
          await delay(backoffMs);
          continue;
        }
        console.warn(`[MagicEden] Returning safe fallback after repeated 429s for ${url}.`);
        return null;
      }

      if (!res.ok) {
        const backoffMs = BASE_BACKOFF_MS * 2 ** attempt;
        if (attempt < MAX_RETRIES - 1) {
          await delay(backoffMs);
          continue;
        }
        console.warn(`[MagicEden] Request failed (${res.status}) for ${url}.`);
        return null;
      }

      const json = (await res.json().catch(() => null)) as T | null;
      if (!json) return null;

      setCached(url, json);
      return json;
    } catch (error) {
      const backoffMs = BASE_BACKOFF_MS * 2 ** attempt;
      if (attempt < MAX_RETRIES - 1) {
        await delay(backoffMs);
        continue;
      }
      console.warn(
        `[MagicEden] Network error for ${url}. Returning safe fallback.`,
        error instanceof Error ? error.message : error
      );
      return null;
    }
  }

  return null;
}

async function getSolPriceUsd(): Promise<number> {
  const cached = getCached<number>(COINGECKO_SOL_PRICE_URL);
  if (cached && cached > 0) return cached;

  const json = await fetchJsonWithCache<{ solana?: { usd?: number } }>(COINGECKO_SOL_PRICE_URL);
  const price = toNumber(json?.solana?.usd, 0);
  if (price > 0) setCached(COINGECKO_SOL_PRICE_URL, price);
  return price;
}

/**
 * Fetch collection-level stats from Magic Eden V2 and normalize values.
 * Lamports are converted to SOL.
 */
export async function getCollectionStats(symbol: string): Promise<MagicEdenCollectionStats> {
  const normalizedSymbol = symbol.trim();
  if (!normalizedSymbol) {
    return {
      symbol: "",
      floorPriceSol: 0,
      floorPriceUsd: 0,
      volume24hSol: 0,
      volume24hUsd: 0,
      listedCount: 0,
    };
  }

  const url = `${MAGIC_EDEN_BASE_URL}/collections/${encodeURIComponent(normalizedSymbol)}/stats`;
  const raw = await fetchJsonWithCache<MagicEdenCollectionStatsRaw>(url);
  const solUsd = await getSolPriceUsd();

  const floorPriceSol = toSolAmount(raw?.floorPrice);
  const volume24hSol = toSolAmount(raw?.volume24hr);

  return {
    symbol: normalizedSymbol,
    floorPriceSol: Math.max(0, floorPriceSol),
    floorPriceUsd: Math.max(0, floorPriceSol * solUsd),
    volume24hSol: Math.max(0, volume24hSol),
    volume24hUsd: Math.max(0, volume24hSol * solUsd),
    listedCount: Math.max(0, Math.trunc(toNumber(raw?.listedCount, 0))),
  };
}

/**
 * Fetch collection listings from Magic Eden V2 and normalize data for UI.
 * Prices are converted from lamports to SOL and then to USD.
 */
export async function getListings(symbol: string, limit = 20): Promise<MagicEdenListing[]> {
  const normalizedSymbol = symbol.trim();
  const normalizedLimit = Number.isFinite(limit) ? Math.max(1, Math.min(Math.trunc(limit), 100)) : 20;
  if (!normalizedSymbol) return [];

  const url =
    `${MAGIC_EDEN_BASE_URL}/collections/${encodeURIComponent(normalizedSymbol)}` +
    `/listings?offset=0&limit=${normalizedLimit}`;
  const raw = await fetchJsonWithCache<MagicEdenListingRaw[]>(url);
  if (!Array.isArray(raw) || raw.length === 0) return [];

  const solUsd = await getSolPriceUsd();

  return raw.map((item): MagicEdenListing => {
    const priceSol = toSolAmount(item.price);
    return {
      mint: String(item.tokenMint ?? item.mintAddress ?? item.id ?? ""),
      name: String(item.title ?? item.name ?? "Unknown NFT"),
      imageUrl: String(item.img ?? item.image ?? item.imageUrl ?? ""),
      priceSol: Math.max(0, priceSol),
      priceUsd: Math.max(0, priceSol * solUsd),
    };
  });
}

export async function getWalletTokens(walletAddress: string, limit = 200): Promise<MagicEdenWalletToken[]> {
  const normalizedWallet = walletAddress.trim();
  const normalizedLimit = Number.isFinite(limit) ? Math.max(1, Math.min(Math.trunc(limit), 500)) : 200;
  if (!normalizedWallet) return [];

  const url =
    `${MAGIC_EDEN_BASE_URL}/wallets/${encodeURIComponent(normalizedWallet)}` +
    `/tokens?offset=0&limit=${normalizedLimit}`;
  const raw = await fetchJsonWithCache<MagicEdenWalletTokenRaw[]>(url);
  if (!Array.isArray(raw) || raw.length === 0) return [];

  const solUsd = await getSolPriceUsd();
  return raw
    .map((item): MagicEdenWalletToken => {
      const floorHintSol = toSolAmount(item.listedPrice ?? item.listPrice ?? item.price);
      const collectionSlug = String(item.collection ?? "").trim();
      const collectionNameRaw = String(item.collectionName ?? "").trim();
      return {
        mint: String(item.mintAddress ?? item.tokenMint ?? "").trim(),
        name: String(item.name ?? item.title ?? "Unknown NFT"),
        imageUrl: String(item.image ?? item.img ?? item.imageUrl ?? "").trim(),
        // ME wallet tokens often omit collectionSymbol but include `collection` (slug used in /collections/{slug}/stats).
        collectionName: collectionNameRaw || collectionSlug || "Unknown",
        collectionSymbol: String(item.collectionSymbol ?? collectionSlug ?? item.symbol ?? "").trim(),
        floorHintSol,
        floorHintUsd: Math.max(0, floorHintSol * solUsd),
      };
    })
    .filter((token) => token.mint.length > 0);
}

export async function getWalletActivities(walletAddress: string, limit = 200): Promise<MagicEdenWalletActivity[]> {
  const normalizedWallet = walletAddress.trim();
  const normalizedLimit = Number.isFinite(limit) ? Math.max(1, Math.min(Math.trunc(limit), 500)) : 200;
  if (!normalizedWallet) return [];

  const offset = 0;
  const url =
    `${MAGIC_EDEN_BASE_URL}/wallets/${encodeURIComponent(normalizedWallet)}` +
    `/activities?offset=${offset}&limit=${normalizedLimit}`;
  const raw = await fetchJsonWithCache<MagicEdenWalletActivityRaw[]>(url);
  if (!Array.isArray(raw) || raw.length === 0) return [];

  const solUsd = await getSolPriceUsd();
  return raw
    .map((item): MagicEdenWalletActivity => {
      const priceSol = toSolAmount(item.price);
      return {
        mint: String(item.tokenMint ?? item.mintAddress ?? "").trim(),
        type: String(item.type ?? "").trim(),
        priceSol,
        priceUsd: Math.max(0, priceSol * solUsd),
        blockTime: Math.max(0, Math.trunc(toNumber(item.blockTime, 0))),
      };
    })
    .filter((row) => row.mint.length > 0);
}

export async function getWalletActivitiesPage(
  walletAddress: string,
  options?: { limit?: number; offset?: number }
): Promise<MagicEdenWalletActivity[]> {
  const normalizedWallet = walletAddress.trim();
  const normalizedLimit = Number.isFinite(options?.limit)
    ? Math.max(1, Math.min(Math.trunc(options?.limit as number), 500))
    : 200;
  const normalizedOffset = Number.isFinite(options?.offset)
    ? Math.max(0, Math.trunc(options?.offset as number))
    : 0;
  if (!normalizedWallet) return [];

  const url =
    `${MAGIC_EDEN_BASE_URL}/wallets/${encodeURIComponent(normalizedWallet)}` +
    `/activities?offset=${normalizedOffset}&limit=${normalizedLimit}`;
  const raw = await fetchJsonWithCache<MagicEdenWalletActivityRaw[]>(url);
  if (!Array.isArray(raw) || raw.length === 0) return [];

  const solUsd = await getSolPriceUsd();
  return raw
    .map((item): MagicEdenWalletActivity => {
      const priceSol = toSolAmount(item.price);
      return {
        mint: String(item.tokenMint ?? item.mintAddress ?? "").trim(),
        type: String(item.type ?? "").trim(),
        priceSol,
        priceUsd: Math.max(0, priceSol * solUsd),
        blockTime: Math.max(0, Math.trunc(toNumber(item.blockTime, 0))),
      };
    })
    .filter((row) => row.mint.length > 0);
}

export async function getTokenListings(tokenMint: string, limit = 1): Promise<MagicEdenTokenListing[]> {
  const mint = tokenMint.trim();
  const normalizedLimit = Number.isFinite(limit) ? Math.max(1, Math.min(Math.trunc(limit), 20)) : 1;
  if (!mint) return [];

  const url =
    `${MAGIC_EDEN_BASE_URL}/tokens/${encodeURIComponent(mint)}` +
    `/listings?offset=0&limit=${normalizedLimit}`;
  const raw = await fetchJsonWithCache<MagicEdenTokenListingRaw[]>(url);
  if (!Array.isArray(raw) || raw.length === 0) return [];

  const solUsd = await getSolPriceUsd();
  return raw
    .map((item): MagicEdenTokenListing => {
      const priceSol = toSolAmount(item.price);
      return {
        mint: String(item.tokenMint ?? item.mintAddress ?? mint).trim(),
        name: String(item.token?.name ?? item.token?.title ?? "Unknown NFT"),
        imageUrl: String(item.token?.image ?? item.token?.img ?? item.token?.imageUrl ?? "").trim(),
        priceSol,
        priceUsd: Math.max(0, priceSol * solUsd),
      };
    })
    .filter((r) => r.mint.length > 0);
}

export async function getTokenMetadataByMint(tokenMint: string): Promise<MagicEdenTokenMetadata | null> {
  const mint = tokenMint.trim();
  if (!mint) return null;

  const url = `${MAGIC_EDEN_BASE_URL}/tokens/${encodeURIComponent(mint)}`;
  const raw = await fetchJsonWithCache<MagicEdenTokenMetadataRaw>(url);
  if (!raw || typeof raw !== "object") return null;

  const collectionName =
    String(raw.collectionName ?? raw.collection?.name ?? "Unknown").trim() || "Unknown";
  const collectionSymbol = String(raw.collectionSymbol ?? raw.collection?.symbol ?? raw.symbol ?? "").trim();

  return {
    mint: String(raw.mintAddress ?? raw.tokenMint ?? mint).trim(),
    name: String(raw.name ?? raw.title ?? "Unknown NFT").trim(),
    imageUrl: String(raw.image ?? raw.img ?? raw.imageUrl ?? "").trim(),
    collectionName,
    collectionSymbol,
  };
}

export { CACHE_TTL, delay };
