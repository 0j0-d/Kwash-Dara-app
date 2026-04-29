import { NextResponse } from "next/server";
import {
  getCollectionStats,
  getListings,
  getTokenMetadataByMint,
  getTokenListings,
  getWalletActivitiesPage,
  getWalletTokens,
} from "@/services/magicEdenService";

/** Allow long Solana enrichment (many collection stats calls) on serverless hosts. */
export const maxDuration = 120;

type SupportedChain = "eth" | "polygon" | "arbitrum" | "base" | "solana";
type FetchMode = "light" | "full";

type UnifiedNftAsset = {
  tokenId: string;
  contractAddress: string;
  name: string;
  collectionName: string;
  collectionSymbol?: string;
  imageUrl: string;
  chain: string;
  floorPriceUsd: number;
  lastSaleUsd: number | null;
  positionType?: "wallet" | "staked";
  detectedAt?: string | null;
};

const EVM_CHAINS: SupportedChain[] = ["eth", "polygon", "arbitrum", "base"];
const NFT_CACHE_TTL_MS_LIGHT = 45_000;
const NFT_CACHE_TTL_MS_FULL = 120_000;
const nftResponseCache = new Map<string, { expiresAt: number; assets: UnifiedNftAsset[] }>();
const nftInFlight = new Map<string, Promise<UnifiedNftAsset[]>>();
const MINT_FLOOR_CACHE_TTL_MS = 10 * 60_000;
const mintFloorSignalCache = new Map<string, { priceUsd: number; expiresAt: number }>();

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
    const n = Number.parseFloat(value);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function toObject(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (typeof value === "object") return value as Record<string, unknown>;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

function sanitizeImageUrl(value: unknown): string {
  if (typeof value !== "string" || value.trim().length === 0) return "";
  const trimmed = value.trim();
  if (trimmed.startsWith("ipfs://")) {
    const cid = trimmed.replace("ipfs://", "").replace(/^ipfs\//, "");
    return `https://ipfs.io/ipfs/${cid}`;
  }
  if (trimmed.startsWith("ar://")) {
    return `https://arweave.net/${trimmed.replace("ar://", "")}`;
  }
  return trimmed;
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function extractImageUrl(
  normalizedMetadata: Record<string, unknown> | null,
  metadata: Record<string, unknown> | null,
  row: Record<string, unknown>
): string {
  const metadataImage = toObject(metadata?.image)?.url ?? metadata?.image;
  const normalizedImage = toObject(normalizedMetadata?.image)?.url ?? normalizedMetadata?.image;
  const candidate =
    normalizedImage ||
    normalizedMetadata?.image_url ||
    metadataImage ||
    metadata?.image_url ||
    metadata?.imageUrl ||
    toObject(metadata?.properties)?.image ||
    row.image;
  return sanitizeImageUrl(candidate);
}

function getNestedRecord(value: unknown, path: string[]): Record<string, unknown> | null {
  let current: unknown = value;
  for (const key of path) {
    if (!current || typeof current !== "object") return null;
    current = (current as Record<string, unknown>)[key];
  }
  return current && typeof current === "object" ? (current as Record<string, unknown>) : null;
}

function getNestedValue(value: unknown, path: string[]): unknown {
  let current: unknown = value;
  for (const key of path) {
    if (!current || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

function collectNumericValuesByKeys(value: unknown, keys: string[], out: number[]): void {
  if (!value || typeof value !== "object") return;
  const obj = value as Record<string, unknown>;
  for (const [k, v] of Object.entries(obj)) {
    const key = k.toLowerCase();
    if (keys.includes(key)) {
      const n = toNumber(v, NaN);
      if (Number.isFinite(n) && n > 0) out.push(n);
    }
    if (v && typeof v === "object") collectNumericValuesByKeys(v, keys, out);
  }
}

function collectStringValuesByKeys(value: unknown, keys: string[], out: string[]): void {
  if (!value || typeof value !== "object") return;
  const obj = value as Record<string, unknown>;
  for (const [k, v] of Object.entries(obj)) {
    const key = k.toLowerCase();
    if (keys.includes(key) && typeof v === "string" && v.trim().length > 0) out.push(v.trim());
    if (v && typeof v === "object") collectStringValuesByKeys(v, keys, out);
  }
}

async function fetchWithRetry(url: string, headers: HeadersInit): Promise<Response> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers, cache: "no-store" });
    if (res.status === 429 && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
      continue;
    }
    return res;
  }
  return fetch(url, { headers, cache: "no-store" });
}

async function fetchLatestSaleUsd(
  apiKey: string,
  chain: SupportedChain,
  contractAddress: string,
  tokenId: string
): Promise<number | null> {
  const base = "https://deep-index.moralis.io/api/v2.2";
  const url =
    `${base}/nft/${encodeURIComponent(contractAddress)}/${encodeURIComponent(tokenId)}` +
    `/transfers?chain=${encodeURIComponent(chain)}&order=DESC&limit=10`;
  const res = await fetchWithRetry(url, {
    "X-API-Key": apiKey,
    Accept: "application/json",
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as { result?: unknown[] };
  const rows = Array.isArray(data.result) ? data.result : [];

  for (const item of rows) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;

    const usdCandidates = [
      toNumber(row.total_price_usd, NaN),
      toNumber(row.amount_usd, NaN),
      toNumber(row.price_usd, NaN),
      toNumber(row.value_usd, NaN),
      toNumber(row.usd_value, NaN),
    ];
    const directUsd = usdCandidates.find((n) => Number.isFinite(n) && n > 0) ?? NaN;
    if (Number.isFinite(directUsd) && directUsd > 0) return directUsd;

    const paymentToken = toObject(row.payment_token);
    const paymentTokenAddress =
      typeof (paymentToken?.token_address ?? row.payment_token_address) === "string"
        ? String(paymentToken?.token_address ?? row.payment_token_address)
        : "";
    const paymentTokenUsd = toNumber(
      paymentToken?.usd_price ?? paymentToken?.usdPrice ?? row.payment_token_usd_price,
      NaN
    );
    const paymentTokenDecimals = toNumber(
      paymentToken?.decimals ?? paymentToken?.token_decimals ?? row.payment_token_decimals,
      18
    );
    const rawTokenAmount = toNumber(row.total_price, NaN);
    if (
      paymentTokenAddress &&
      Number.isFinite(rawTokenAmount) &&
      rawTokenAmount > 0 &&
      Number.isFinite(paymentTokenUsd) &&
      paymentTokenUsd > 0
    ) {
      const normalizedAmount = rawTokenAmount / 10 ** Math.max(0, paymentTokenDecimals);
      const usd = normalizedAmount * paymentTokenUsd;
      if (Number.isFinite(usd) && usd > 0) return usd;
    }
  }

  // Many transfer rows are non-sale moves; return null if no priced sale signal is found.
  return null;
}

async function fetchCollectionFloorUsd(
  apiKey: string,
  chain: SupportedChain,
  contractAddress: string
): Promise<number | null> {
  const url =
    `https://deep-index.moralis.io/api/v2.2/nft/${encodeURIComponent(contractAddress)}` +
    `/lowestprice?chain=${encodeURIComponent(chain)}`;
  const res = await fetchWithRetry(url, {
    "X-API-Key": apiKey,
    Accept: "application/json",
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as unknown;
  const rows = Array.isArray(data) ? data : [data];
  for (const item of rows) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const usd =
      toNumber(row.floor_price_usd, NaN) ||
      toNumber(row.usdPrice, NaN) ||
      toNumber(row.usd_price, NaN) ||
      toNumber(row.price_usd, NaN);
    if (Number.isFinite(usd) && usd > 0) return usd;
  }
  return null;
}

async function fetchNftMetadata(
  apiKey: string,
  chain: SupportedChain,
  contractAddress: string,
  tokenId: string
): Promise<{ name: string; collectionName: string; imageUrl: string } | null> {
  const url =
    `https://deep-index.moralis.io/api/v2.2/nft/${encodeURIComponent(contractAddress)}` +
    `/${encodeURIComponent(tokenId)}?chain=${encodeURIComponent(chain)}&normalizeMetadata=true`;
  const res = await fetchWithRetry(url, {
    "X-API-Key": apiKey,
    Accept: "application/json",
  });
  if (!res.ok) return null;
  const row = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const normalizedMetadata = toObject(row.normalized_metadata);
  const metadata = toObject(row.metadata);
  return {
    name: String(row.name ?? normalizedMetadata?.name ?? metadata?.name ?? `#${tokenId}`),
    collectionName: String(row.collection_name ?? normalizedMetadata?.collectionName ?? "Unknown"),
    imageUrl: extractImageUrl(normalizedMetadata, metadata, row),
  };
}

function normalizeEvmAsset(raw: unknown, chain: SupportedChain): UnifiedNftAsset | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const tokenId = String(row.token_id ?? "");
  const contractAddress = String(row.token_address ?? "");
  if (!tokenId || !contractAddress) return null;

  const normalizedMetadata = toObject(row.normalized_metadata);
  const metadata = toObject(row.metadata);
  const collectionName =
    String(row.collection_name ?? normalizedMetadata?.collectionName ?? normalizedMetadata?.name ?? "Unknown") ||
    "Unknown";

  const imageUrl = extractImageUrl(normalizedMetadata, metadata, row);

  return {
    tokenId,
    contractAddress: contractAddress.toLowerCase(),
    name: String(row.name ?? normalizedMetadata?.name ?? `#${tokenId}`),
    collectionName,
    imageUrl,
    chain,
    floorPriceUsd: Math.max(0, toNumber(row.floor_price_usd, 0)),
    lastSaleUsd: null,
    positionType: "wallet",
    detectedAt: null,
  };
}

// Retained as a reference fallback for Solana NFT normalization; the live path
// is fetchSolanaAssets() below.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function normalizeSolanaAsset(raw: unknown): UnifiedNftAsset | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const mint = String(
    row.mint ??
      row.token_address ??
      row.address ??
      getNestedValue(row, ["mintAddress"]) ??
      getNestedValue(row, ["token", "address"]) ??
      ""
  );
  if (!mint) return null;

  const metadata =
    toObject(row.metadata) ??
    getNestedRecord(row, ["metaplex", "metadata"]) ??
    getNestedRecord(row, ["content", "metadata"]) ??
    null;
  const normalizedMetadata = toObject(row.normalized_metadata) ?? null;
  const tokenId = String(row.token_id ?? mint);
  const collectionSymbol = String(
    row.collection_symbol ??
      row.symbol ??
      getNestedValue(row, ["metaplex", "symbol"]) ??
      getNestedValue(row, ["collection", "symbol"]) ??
      ""
  )
    .trim()
    .toLowerCase();

  const imageUrl = sanitizeImageUrl(
    extractImageUrl(normalizedMetadata, metadata, row) ||
      getNestedValue(row, ["metaplex", "metadata", "image"]) ||
      getNestedValue(row, ["metaplex", "metadata", "json", "image"]) ||
      getNestedValue(row, ["content", "files", "0", "uri"]) ||
      getNestedValue(row, ["content", "links", "image"]) ||
      getNestedValue(row, ["links", "image"])
  );

  return {
    tokenId,
    contractAddress: mint,
    name: String(
      row.name ??
        normalizedMetadata?.name ??
        metadata?.name ??
        getNestedValue(row, ["content", "metadata", "name"]) ??
        `#${tokenId}`
    ),
    collectionName: String(
      row.collection_name ??
        normalizedMetadata?.collectionName ??
        getNestedValue(metadata, ["collection", "name"]) ??
        getNestedValue(row, ["collection", "name"]) ??
        getNestedValue(row, ["grouping", "0", "group_value"]) ??
        "Unknown"
    ),
    collectionSymbol: collectionSymbol || undefined,
    imageUrl,
    chain: "solana",
    floorPriceUsd: 0,
    lastSaleUsd: null,
    positionType: "wallet",
    detectedAt: null,
  };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function extractSolFloorUsd(row: Record<string, unknown>, solUsd: number): number {
  const usdValues: number[] = [];
  collectNumericValuesByKeys(
    row,
    [
      "floor_price_usd",
      "floorpriceusd",
      "usd_floor_price",
      "floorusd",
      "floor_usd",
      "min_price_usd",
      "lowest_price_usd",
    ],
    usdValues
  );
  const directUsd = usdValues.length > 0 ? usdValues[0] : NaN;
  if (Number.isFinite(directUsd) && directUsd > 0) return directUsd;

  const nativeValues: number[] = [];
  collectNumericValuesByKeys(
    row,
    ["floor_price", "floorprice", "floor", "min_price", "lowest_price", "last_price", "price"],
    nativeValues
  );
  const nativeFloor = nativeValues.find((v) => Number.isFinite(v) && v > 0) ?? NaN;
  if (Number.isFinite(nativeFloor) && nativeFloor > 0 && solUsd > 0) {
    // Some providers emit lamports instead of SOL units.
    const floorInSol = nativeFloor > 10_000 ? nativeFloor / 1e9 : nativeFloor;
    return floorInSol * solUsd;
  }

  return 0;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function extractSolLastSaleUsd(row: Record<string, unknown>, solUsd: number): number | null {
  const usdValues: number[] = [];
  collectNumericValuesByKeys(
    row,
    ["last_sale_usd", "lastsaleusd", "sale_price_usd", "price_usd", "usd_price", "lastpriceusd"],
    usdValues
  );
  const directUsd = usdValues.find((v) => Number.isFinite(v) && v > 0) ?? NaN;
  if (Number.isFinite(directUsd) && directUsd > 0) return directUsd;

  const nativeValues: number[] = [];
  collectNumericValuesByKeys(
    row,
    ["last_sale", "lastsale", "sale_price", "last_price", "price", "amount", "value"],
    nativeValues
  );
  const native = nativeValues.find((v) => Number.isFinite(v) && v > 0) ?? NaN;
  if (Number.isFinite(native) && native > 0 && solUsd > 0) {
    const solAmount = native > 10_000 ? native / 1e9 : native;
    const usd = solAmount * solUsd;
    if (Number.isFinite(usd) && usd > 0) return usd;
  }
  return null;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function fetchSolUsdPrice(): Promise<number> {
  const res = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd", {
    cache: "no-store",
  });
  if (!res.ok) return 0;
  const data = (await res.json().catch(() => ({}))) as { solana?: { usd?: number } };
  return toNumber(data.solana?.usd, 0);
}

async function fetchOffchainMetadata(uri: string): Promise<Record<string, unknown> | null> {
  const url = sanitizeImageUrl(uri);
  if (!url) return null;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as unknown;
  return asObject(data);
}

function pickSolMediaImage(meta: Record<string, unknown> | null): string {
  if (!meta) return "";
  const media = toObject(meta.media);
  const mediaCollection = toObject(media?.mediaCollection ?? media?.media_collection);
  const high = toObject(mediaCollection?.high);
  const medium = toObject(mediaCollection?.medium);
  const low = toObject(mediaCollection?.low);
  return sanitizeImageUrl(
    high?.url ??
      medium?.url ??
      low?.url ??
      media?.originalMediaUrl ??
      media?.original_media_url ??
      media?.url ??
      getNestedValue(meta, ["links", "image"]) ??
      getNestedValue(meta, ["content", "links", "image"])
  );
}

function pickSolMetadataUri(meta: Record<string, unknown> | null, row: Record<string, unknown>): string {
  if (!meta) {
    return sanitizeImageUrl(
      getNestedValue(row, ["metaplex", "metadataUri"]) ??
        getNestedValue(row, ["metaplex", "metadata_uri"]) ??
        getNestedValue(row, ["metadataUri"]) ??
        ""
    );
  }
  return sanitizeImageUrl(
    meta.metadataUri ??
      meta.metadata_uri ??
      getNestedValue(meta, ["metaplex", "metadataUri"]) ??
      getNestedValue(meta, ["metaplex", "metadata_uri"]) ??
      getNestedValue(row, ["metaplex", "metadataUri"]) ??
      getNestedValue(row, ["metaplex", "metadata_uri"]) ??
      ""
  );
}

async function fetchSolanaNftMetadata(
  apiKey: string,
  mint: string,
  options?: { refresh?: boolean }
): Promise<Record<string, unknown> | null> {
  const params = new URLSearchParams({ mediaItems: "true" });
  if (options?.refresh) {
    // Moralis may ignore unknown refresh flags; this is a best-effort refresh probe.
    params.set("refreshMetadata", "true");
  }
  const url =
    `https://solana-gateway.moralis.io/nft/mainnet/${encodeURIComponent(mint)}/metadata?${params.toString()}`;
  const res = await fetchWithRetry(url, {
    "X-API-Key": apiKey,
    Accept: "application/json",
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as unknown;
  return asObject(data);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function enrichSolanaWithMagicEden(
  assets: UnifiedNftAsset[],
  mode: FetchMode
): Promise<UnifiedNftAsset[]> {
  const symbols = Array.from(
    new Set(
      assets
        .map((a) => (a.collectionSymbol || "").trim().toLowerCase())
        .filter((s) => s.length > 1 && s.length <= 64)
    )
  );
  if (symbols.length === 0) return assets;

  const statsBySymbol = new Map<string, Awaited<ReturnType<typeof getCollectionStats>>>();
  const listingsBySymbol = new Map<string, Map<string, Awaited<ReturnType<typeof getListings>>[number]>>();
  const fallbackImageBySymbol = new Map<string, string>();

  // Sequential to keep outbound RPS low.
  for (const symbol of symbols) {
    const stats = await getCollectionStats(symbol).catch(() => null);
    if (stats) statsBySymbol.set(symbol, stats);

    if (mode === "full") {
      const listings = await getListings(symbol, 40).catch(() => []);
      const byMint = new Map<string, (typeof listings)[number]>();
      for (const item of listings) {
        const mint = (item.mint || "").toLowerCase();
        if (!mint) continue;
        byMint.set(mint, item);
        if (!fallbackImageBySymbol.has(symbol) && item.imageUrl) {
          fallbackImageBySymbol.set(symbol, item.imageUrl);
        }
      }
      listingsBySymbol.set(symbol, byMint);
    }
  }

  return assets.map((asset) => {
    const symbol = (asset.collectionSymbol || "").toLowerCase();
    if (!symbol) return asset;
    const stats = statsBySymbol.get(symbol);
    const listing = listingsBySymbol.get(symbol)?.get(asset.contractAddress.toLowerCase());
    const listingImage = listing?.imageUrl || fallbackImageBySymbol.get(symbol) || "";
    const listingPriceUsd = listing?.priceUsd ?? 0;

    return {
      ...asset,
      // Magic Eden is now default for Solana valuation.
      floorPriceUsd: stats && stats.floorPriceUsd > 0 ? stats.floorPriceUsd : asset.floorPriceUsd,
      // Keep UI useful with ME market listing price when available.
      lastSaleUsd: listingPriceUsd > 0 ? listingPriceUsd : asset.lastSaleUsd,
      imageUrl: listingImage || asset.imageUrl,
    };
  });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function enrichSolanaMetadata(
  assets: UnifiedNftAsset[],
  rows: Record<string, unknown>[],
  apiKey: string
): Promise<UnifiedNftAsset[]> {
  const out = [...assets];
  for (let i = 0; i < out.length; i++) {
    const asset = out[i];
    if (!asset) continue;
    const row = rows[i] ?? {};
    let nextAsset = { ...asset };

    // 1) Dedicated Solana NFT metadata endpoint (includes mediaItems preview URLs).
    const mint = asset.contractAddress || String(row.mint ?? "");

    if (mint) {
      let directMeta = await fetchSolanaNftMetadata(apiKey, mint).catch(() => null);
      if (directMeta) {
        const mediaImage = pickSolMediaImage(directMeta);
        const name = typeof directMeta.name === "string" ? directMeta.name : nextAsset.name;
        const collection =
          typeof getNestedValue(directMeta, ["metaplex", "collectionName"]) === "string"
            ? String(getNestedValue(directMeta, ["metaplex", "collectionName"]))
            : typeof directMeta.symbol === "string" && nextAsset.collectionName === "Unknown"
              ? String(directMeta.symbol)
              : nextAsset.collectionName;

        nextAsset = {
          ...nextAsset,
          name: name || nextAsset.name,
          collectionName: collection || nextAsset.collectionName,
          imageUrl: mediaImage || nextAsset.imageUrl,
        };

        // 2) Optional refresh attempt when metadata exists but image is still missing.
        if (!nextAsset.imageUrl) {
          const refreshed = await fetchSolanaNftMetadata(apiKey, mint, { refresh: true }).catch(() => null);
          if (refreshed) {
            directMeta = refreshed;
            const refreshImage = pickSolMediaImage(refreshed);
            if (refreshImage) nextAsset.imageUrl = refreshImage;
          }
        }

        // 3) Off-chain metadataUri fallback (Metaplex-style).
        if (!nextAsset.imageUrl || nextAsset.name === `#${nextAsset.tokenId}` || nextAsset.collectionName === "Unknown") {
          const metadataUri = pickSolMetadataUri(directMeta, row);
          if (metadataUri) {
            const meta = await fetchOffchainMetadata(metadataUri).catch(() => null);
            if (meta) {
              const image =
                sanitizeImageUrl(meta.image) ||
                sanitizeImageUrl(getNestedValue(meta, ["properties", "image"])) ||
                sanitizeImageUrl(getNestedValue(meta, ["content", "links", "image"]));
              const nameFromUri = typeof meta.name === "string" ? meta.name : nextAsset.name;
              const collectionFromUri =
                typeof getNestedValue(meta, ["collection", "name"]) === "string"
                  ? String(getNestedValue(meta, ["collection", "name"]))
                  : nextAsset.collectionName;
              nextAsset = {
                ...nextAsset,
                name: nameFromUri || nextAsset.name,
                collectionName: collectionFromUri || nextAsset.collectionName,
                imageUrl: image || nextAsset.imageUrl,
              };
            }
          }
        }
      }
    }

    const uriCandidates: string[] = [];
    collectStringValuesByKeys(
      row,
      ["metadata_uri", "json_uri", "uri", "metauri", "offchainuri", "metadataurl"],
      uriCandidates
    );
    const uri = uriCandidates.find((u) => /^https?:\/\//i.test(sanitizeImageUrl(u)) || u.startsWith("ipfs://"));
    if (!uri) continue;
    const meta = await fetchOffchainMetadata(uri).catch(() => null);
    if (!meta) continue;

    const image =
      sanitizeImageUrl(meta.image) ||
      sanitizeImageUrl(getNestedValue(meta, ["properties", "image"])) ||
      sanitizeImageUrl(getNestedValue(meta, ["content", "links", "image"]));
    const name = typeof meta.name === "string" ? meta.name : asset.name;
    const collection =
      typeof getNestedValue(meta, ["collection", "name"]) === "string"
        ? String(getNestedValue(meta, ["collection", "name"]))
        : asset.collectionName;

    out[i] = {
      ...nextAsset,
      name: name || nextAsset.name,
      collectionName: collection || nextAsset.collectionName,
      imageUrl: image || nextAsset.imageUrl,
    };
  }
  return out;
}

async function enrichFloorFallbacks(
  assets: UnifiedNftAsset[],
  apiKey: string,
  chain: SupportedChain
): Promise<UnifiedNftAsset[]> {
  const cache = new Map<string, number | null>();
  return Promise.all(
    assets.map(async (asset) => {
      if (asset.floorPriceUsd > 0) return asset;
      const key = asset.contractAddress.toLowerCase();
      let floor = cache.get(key);
      if (floor === undefined) {
        floor = await fetchCollectionFloorUsd(apiKey, chain, asset.contractAddress).catch(() => null);
        cache.set(key, floor ?? null);
      }
      return { ...asset, floorPriceUsd: Math.max(0, floor ?? 0) };
    })
  );
}

async function fetchPotentiallyStakedAssets(
  address: string,
  chain: SupportedChain,
  apiKey: string,
  heldKeys: Set<string>
): Promise<UnifiedNftAsset[]> {
  const url =
    `https://deep-index.moralis.io/api/v2.2/wallets/${encodeURIComponent(address)}` +
    `/nft/transfers?chain=${encodeURIComponent(chain)}&order=DESC&limit=120`;
  const res = await fetchWithRetry(url, {
    "X-API-Key": apiKey,
    Accept: "application/json",
  });
  if (!res.ok) return [];
  const data = (await res.json().catch(() => ({}))) as { result?: unknown[] };
  const rows = Array.isArray(data.result) ? data.result : [];
  const wallet = address.toLowerCase();

  const latestDirection = new Map<string, { direction: "in" | "out"; row: Record<string, unknown> }>();
  for (const item of rows) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const tokenAddress = String(row.token_address ?? "").toLowerCase();
    const tokenId = String(row.token_id ?? "");
    if (!tokenAddress || !tokenId) continue;
    const from = String(row.from_address ?? "").toLowerCase();
    const to = String(row.to_address ?? "").toLowerCase();
    const key = `${tokenAddress}:${tokenId}`;
    if (latestDirection.has(key)) continue;
    if (from === wallet) latestDirection.set(key, { direction: "out", row });
    if (to === wallet) latestDirection.set(key, { direction: "in", row });
  }

  const candidates = Array.from(latestDirection.entries())
    .filter(([key, v]) => v.direction === "out" && !heldKeys.has(key))
    .slice(0, 25);

  const out: UnifiedNftAsset[] = [];
  for (const [key, entry] of candidates) {
    const [contractAddress, tokenId] = key.split(":");
    const metadata = await fetchNftMetadata(apiKey, chain, contractAddress, tokenId).catch(() => null);
    const floorPriceUsd = await fetchCollectionFloorUsd(apiKey, chain, contractAddress).catch(() => null);
    out.push({
      tokenId,
      contractAddress,
      name: metadata?.name || `#${tokenId}`,
      collectionName: metadata?.collectionName || String(entry.row.collection_name ?? "Unknown"),
      imageUrl: metadata?.imageUrl || "",
      chain,
      floorPriceUsd: Math.max(0, floorPriceUsd ?? 0),
      lastSaleUsd: null,
      positionType: "staked",
      detectedAt: String(entry.row.block_timestamp ?? "") || null,
    });
  }
  return out;
}

async function enrichTopLastSales(
  assets: UnifiedNftAsset[],
  apiKey: string,
  chain: SupportedChain
): Promise<UnifiedNftAsset[]> {
  const ranked = [...assets].sort((a, b) => b.floorPriceUsd - a.floorPriceUsd).slice(0, 5);
  const lookup = new Map(ranked.map((a) => [`${a.contractAddress}:${a.tokenId}`, true]));

  const saleEntries = await Promise.all(
    ranked.map(async (asset) => {
      const sale = await fetchLatestSaleUsd(apiKey, chain, asset.contractAddress, asset.tokenId).catch(() => null);
      return [`${asset.contractAddress}:${asset.tokenId}`, sale] as const;
    })
  );
  const saleMap = new Map<string, number | null>(saleEntries);

  return assets.map((asset) => {
    const key = `${asset.contractAddress}:${asset.tokenId}`;
    if (!lookup.has(key)) return asset;
    return { ...asset, lastSaleUsd: saleMap.get(key) ?? null };
  });
}

async function fetchEvmAssets(
  address: string,
  chain: SupportedChain,
  apiKey: string,
  mode: FetchMode
): Promise<UnifiedNftAsset[]> {
  const url =
    `https://deep-index.moralis.io/api/v2.2/${encodeURIComponent(address)}` +
    `/nft?chain=${encodeURIComponent(chain)}&normalizeMetadata=true`;
  const res = await fetchWithRetry(url, {
    "X-API-Key": apiKey,
    Accept: "application/json",
  });
  if (res.status === 429) throw new Error("Moralis rate limit reached for NFT endpoint.");
  if (!res.ok) throw new Error(`Moralis NFT request failed (${res.status}).`);

  const data = (await res.json().catch(() => ({}))) as { result?: unknown[] };
  const items = Array.isArray(data.result) ? data.result : [];
  const normalized = items.map((raw) => normalizeEvmAsset(raw, chain)).filter(Boolean) as UnifiedNftAsset[];
  if (mode === "light") {
    return normalized;
  }

  const withFloorFallback = await enrichFloorFallbacks(normalized, apiKey, chain);
  const withSales = await enrichTopLastSales(withFloorFallback, apiKey, chain);

  const heldKeys = new Set(withSales.map((a) => `${a.contractAddress.toLowerCase()}:${a.tokenId}`));
  const possibleStaked = await fetchPotentiallyStakedAssets(address, chain, apiKey, heldKeys).catch(() => []);
  return [...withSales, ...possibleStaked];
}

async function fetchSolanaAssets(address: string, apiKey: string, mode: FetchMode): Promise<UnifiedNftAsset[]> {
  const startedAt = Date.now();
  // Collection stats are sequential (~550ms each); many wallets need 30–80 unique slugs — allow enough time.
  const deadlineMs = mode === "light" ? 14_000 : 60_000;
  const walletTokens = await getWalletTokens(address, mode === "light" ? 120 : 200);
  if (walletTokens.length === 0) return [];

  // Root cause fix: many wallet token rows miss collectionSymbol, which blocks collection floor lookup.
  // Backfill metadata by mint so we can resolve collection-level floors for far more NFTs.
  const missingSymbol = walletTokens
    .filter((t) => !t.collectionSymbol.trim())
    .slice(0, mode === "light" ? 24 : 60);
  for (const token of missingSymbol) {
    if (Date.now() - startedAt > deadlineMs) break;
    const meta = await getTokenMetadataByMint(token.mint).catch(() => null);
    if (!meta) continue;
    token.collectionSymbol = token.collectionSymbol || meta.collectionSymbol || "";
    if (!token.collectionName || token.collectionName === "Unknown") {
      token.collectionName = meta.collectionName || token.collectionName;
    }
    if (!token.imageUrl) {
      token.imageUrl = meta.imageUrl || token.imageUrl;
    }
    if (!token.name || token.name === "Unknown NFT") {
      token.name = meta.name || token.name;
    }
  }

  const activities: Awaited<ReturnType<typeof getWalletActivitiesPage>> = [];
  if (mode !== "light") {
    const pageLimit = 180;
    const maxPages = 5;
    for (let page = 0; page < maxPages; page++) {
      if (Date.now() - startedAt > deadlineMs) break;
      const offset = page * pageLimit;
      const rows = await getWalletActivitiesPage(address, { limit: pageLimit, offset }).catch(() => []);
      if (rows.length === 0) break;
      activities.push(...rows);
      if (rows.length < pageLimit) break;
    }
  }
  const latestSaleByMint = new Map<string, number>();
  const latestListedByMint = new Map<string, number>();
  const latestPricedByMint = new Map<string, number>();
  if (activities.length > 0) {
    const sorted = [...activities].sort((a, b) => b.blockTime - a.blockTime);
    const explicitSaleTypes = new Set(["buynow", "acceptbid", "purchase", "sale", "sweep"]);
    const explicitListingTypes = new Set([
      "list",
      "listnow",
      "listings",
      "createlisting",
      "sellnow",
      "sell",
      "offerlist",
      "ask",
      "asks",
      "makeask",
    ]);
    for (const item of sorted) {
      if (!item.mint || item.priceUsd <= 0) continue;
      const mint = item.mint.toLowerCase();
      const typeNorm = (item.type || "").toLowerCase().replace(/[\s_-]/g, "");
      const isSale =
        explicitSaleTypes.has(typeNorm) ||
        typeNorm.includes("buy") ||
        typeNorm.includes("purchase") ||
        typeNorm.includes("acceptbid") ||
        typeNorm.includes("sale");
      const isListing =
        explicitListingTypes.has(typeNorm) ||
        typeNorm.includes("list") ||
        typeNorm.includes("listing") ||
        typeNorm.includes("ask") ||
        typeNorm.includes("offer");

      if (isSale && !latestSaleByMint.has(mint)) {
        latestSaleByMint.set(mint, item.priceUsd);
      }
      if (isListing && !latestListedByMint.has(mint)) {
        latestListedByMint.set(mint, item.priceUsd);
      }
      if (!latestPricedByMint.has(mint)) {
        latestPricedByMint.set(mint, item.priceUsd);
      }

      // Persist mint-level floor signal cache for sparse collections.
      if (isListing || isSale) {
        mintFloorSignalCache.set(mint, {
          priceUsd: item.priceUsd,
          expiresAt: Date.now() + MINT_FLOOR_CACHE_TTL_MS,
        });
      }
    }
  }

  // Backfill missing collection symbols by collection name where possible.
  const symbolByCollectionName = new Map<string, string>();
  for (const token of walletTokens) {
    const cName = token.collectionName.trim().toLowerCase();
    const cSymbol = token.collectionSymbol.trim();
    if (cName && cSymbol && !symbolByCollectionName.has(cName)) {
      symbolByCollectionName.set(cName, cSymbol);
    }
  }
  for (const token of walletTokens) {
    if (!token.collectionSymbol.trim()) {
      const inferred = symbolByCollectionName.get(token.collectionName.trim().toLowerCase());
      if (inferred) token.collectionSymbol = inferred;
    }
  }

  const uniqueSymbols: string[] = [];
  const seenSymbols = new Set<string>();
  for (const token of walletTokens) {
    const symbol = token.collectionSymbol.trim();
    if (symbol.length <= 1) continue;
    const key = symbol.toLowerCase();
    if (seenSymbols.has(key)) continue;
    seenSymbols.add(key);
    uniqueSymbols.push(symbol);
  }
  const cappedSymbols = uniqueSymbols.slice(0, mode === "light" ? 28 : 96);

  const statsBySymbol = new Map<string, Awaited<ReturnType<typeof getCollectionStats>>>();
  const listingsBySymbol = new Map<string, Map<string, Awaited<ReturnType<typeof getListings>>[number]>>();
  const fallbackImageBySymbol = new Map<string, string>();

  // Sequential collection calls to stay under public rate limits.
  for (let i = 0; i < cappedSymbols.length; i++) {
    if (Date.now() - startedAt > deadlineMs) break;
    const symbol = cappedSymbols[i];
    const symbolVariants = Array.from(
      new Set([symbol, symbol.toLowerCase(), symbol.toUpperCase()])
    ).filter((s) => s.trim().length > 0);

    let stats: Awaited<ReturnType<typeof getCollectionStats>> | null = null;
    for (const variant of symbolVariants) {
      stats = await getCollectionStats(variant).catch(() => null);
      if (stats && stats.floorPriceUsd > 0) break;
      if (stats && stats.floorPriceSol > 0) break;
    }
    if (stats) {
      statsBySymbol.set(symbol, stats);
      statsBySymbol.set(symbol.toLowerCase(), stats);
      statsBySymbol.set(symbol.toUpperCase(), stats);
    }

    if (mode === "full" && i < 10) {
      if (Date.now() - startedAt > deadlineMs) break;
      let listings: Awaited<ReturnType<typeof getListings>> = [];
      for (const variant of symbolVariants) {
        listings = await getListings(variant, 50).catch(() => []);
        if (listings.length > 0) break;
      }
      const byMint = new Map<string, (typeof listings)[number]>();
      for (const listing of listings) {
        const mint = (listing.mint || "").toLowerCase();
        if (!mint) continue;
        byMint.set(mint, listing);
        if (!fallbackImageBySymbol.has(symbol) && listing.imageUrl) {
          fallbackImageBySymbol.set(symbol, listing.imageUrl);
        }
      }
      listingsBySymbol.set(symbol, byMint);
      listingsBySymbol.set(symbol.toLowerCase(), byMint);
      listingsBySymbol.set(symbol.toUpperCase(), byMint);
    }
  }

  let assets = walletTokens.map((token): UnifiedNftAsset => {
    const symbol = token.collectionSymbol.trim();
    const stats =
      symbol
        ? statsBySymbol.get(symbol) ?? statsBySymbol.get(symbol.toLowerCase()) ?? statsBySymbol.get(symbol.toUpperCase())
        : undefined;
    const listing =
      symbol
        ? listingsBySymbol.get(symbol)?.get(token.mint.toLowerCase()) ??
          listingsBySymbol.get(symbol.toLowerCase())?.get(token.mint.toLowerCase()) ??
          listingsBySymbol.get(symbol.toUpperCase())?.get(token.mint.toLowerCase())
        : undefined;
    const fallbackImage =
      symbol
        ? fallbackImageBySymbol.get(symbol) ??
          fallbackImageBySymbol.get(symbol.toLowerCase()) ??
          fallbackImageBySymbol.get(symbol.toUpperCase())
        : "";
    const mintKey = token.mint.toLowerCase();
    const cachedSignal =
      (mintFloorSignalCache.get(mintKey)?.expiresAt ?? 0) > Date.now()
        ? mintFloorSignalCache.get(mintKey)?.priceUsd ?? 0
        : 0;
    const derivedFloorUsd = Math.max(
      0,
      stats?.floorPriceUsd ??
        token.floorHintUsd ??
        listing?.priceUsd ??
        latestListedByMint.get(mintKey) ??
        latestPricedByMint.get(mintKey) ??
        cachedSignal ??
        latestSaleByMint.get(mintKey) ??
        0
    );

    return {
      tokenId: token.mint,
      contractAddress: token.mint,
      name: token.name || `#${token.mint.slice(0, 6)}`,
      collectionName: token.collectionName || "Unknown",
      collectionSymbol: symbol || undefined,
      imageUrl: listing?.imageUrl || token.imageUrl || fallbackImage || "",
      chain: "solana",
      floorPriceUsd: derivedFloorUsd,
      lastSaleUsd: Math.max(
        0,
        latestSaleByMint.get(mintKey) ?? listing?.priceUsd ?? 0
      ) || null,
      positionType: "wallet",
      detectedAt: null,
    };
  });

  // Mint-level fallback for unresolved floors/images.
  const unresolved = assets
    .filter((a) => a.floorPriceUsd <= 0 || !a.imageUrl)
    .slice(0, mode === "light" ? 8 : 16);
  if (unresolved.length > 0) {
    for (const target of unresolved) {
      if (Date.now() - startedAt > deadlineMs) break;
      const listings = await getTokenListings(target.contractAddress, 1).catch(() => []);
      const top = listings[0];
      if (!top) continue;
      if (top.priceUsd > 0) {
        mintFloorSignalCache.set(target.contractAddress.toLowerCase(), {
          priceUsd: top.priceUsd,
          expiresAt: Date.now() + MINT_FLOOR_CACHE_TTL_MS,
        });
      }
      assets = assets.map((asset) =>
        asset.contractAddress.toLowerCase() === target.contractAddress.toLowerCase()
          ? {
              ...asset,
              floorPriceUsd:
                asset.floorPriceUsd > 0
                  ? asset.floorPriceUsd
                  : Math.max(
                      0,
                      top.priceUsd ||
                        latestListedByMint.get(asset.contractAddress.toLowerCase()) ||
                          latestPricedByMint.get(asset.contractAddress.toLowerCase()) ||
                        latestSaleByMint.get(asset.contractAddress.toLowerCase()) ||
                        ((mintFloorSignalCache.get(asset.contractAddress.toLowerCase())?.expiresAt ?? 0) > Date.now()
                          ? mintFloorSignalCache.get(asset.contractAddress.toLowerCase())?.priceUsd ?? 0
                          : 0)
                    ),
              imageUrl: asset.imageUrl || top.imageUrl || "",
              lastSaleUsd: asset.lastSaleUsd ?? (top.priceUsd > 0 ? top.priceUsd : null),
            }
          : asset
      );
    }
  }

  return assets;
}

async function fetchAssetsCached(
  address: string,
  chain: SupportedChain,
  apiKey: string,
  mode: FetchMode
): Promise<UnifiedNftAsset[]> {
  const key = `${address.toLowerCase()}:${chain}:${mode}`;
  const now = Date.now();
  const cached = nftResponseCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.assets;
  }

  const existing = nftInFlight.get(key);
  if (existing) return existing;

  const task = (chain === "solana"
    ? fetchSolanaAssets(address, apiKey, mode)
    : fetchEvmAssets(address, chain, apiKey, mode)
  ).then((assets) => {
    const ttl = mode === "light" ? NFT_CACHE_TTL_MS_LIGHT : NFT_CACHE_TTL_MS_FULL;
    nftResponseCache.set(key, { assets, expiresAt: Date.now() + ttl });
    return assets;
  }).finally(() => {
    nftInFlight.delete(key);
  });

  nftInFlight.set(key, task);
  return task;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const address = (searchParams.get("address") || "").trim();
  const chain = (searchParams.get("chain") || "").trim().toLowerCase() as SupportedChain;
  const modeParam = (searchParams.get("mode") || "").trim().toLowerCase();
  const mode: FetchMode = modeParam === "light" ? "light" : "full";

  if (!address) {
    return NextResponse.json({ error: "Query param 'address' is required." }, { status: 400 });
  }
  if (![...EVM_CHAINS, "solana"].includes(chain)) {
    return NextResponse.json(
      { error: "Unsupported chain. Use: eth, polygon, arbitrum, base, solana." },
      { status: 400 }
    );
  }

  const apiKey = getApiKey();
  if (chain !== "solana" && !apiKey) {
    return NextResponse.json({ error: "Missing Moralis API key." }, { status: 500 });
  }

  try {
    const assets = await fetchAssetsCached(address, chain, apiKey, mode);
    return NextResponse.json({ address, chain, mode, assets });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to fetch NFT portfolio.";
    const status = /rate limit/i.test(message) ? 429 : 502;
    return NextResponse.json({ error: message, assets: [] }, { status });
  }
}

export type { UnifiedNftAsset };
