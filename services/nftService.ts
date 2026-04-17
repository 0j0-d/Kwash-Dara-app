export type UnifiedNftAsset = {
  tokenId: string;
  contractAddress: string;
  name: string;
  collectionName: string;
  imageUrl: string;
  chain: string;
  floorPriceUsd: number;
  lastSaleUsd: number | null;
  positionType?: "wallet" | "staked";
  detectedAt?: string | null;
};

type NftApiResponse = {
  assets?: UnifiedNftAsset[];
  error?: string;
};

const EVM_CHAINS = ["eth", "polygon", "arbitrum", "base"] as const;
type NftFetchMode = "light" | "full";

const CLIENT_CACHE_TTL_MS_LIGHT = 30_000;
const CLIENT_CACHE_TTL_MS_FULL = 90_000;
const clientNftCache = new Map<string, { expiresAt: number; assets: UnifiedNftAsset[] }>();
const clientInFlight = new Map<string, Promise<UnifiedNftAsset[]>>();

async function runSequentialSettled<T>(tasks: Array<() => Promise<T>>): Promise<Array<PromiseSettledResult<T>>> {
  const out: Array<PromiseSettledResult<T>> = [];
  for (const task of tasks) {
    try {
      const value = await task();
      out.push({ status: "fulfilled", value });
    } catch (reason) {
      out.push({ status: "rejected", reason });
    }
  }
  return out;
}

function isEvmAddress(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(address.trim());
}

function isSolanaAddress(address: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address.trim());
}

async function fetchChainNfts(
  address: string,
  chain: (typeof EVM_CHAINS)[number] | "solana",
  mode: NftFetchMode
): Promise<UnifiedNftAsset[]> {
  const key = `${address.toLowerCase()}:${chain}:${mode}`;
  const now = Date.now();
  const cached = clientNftCache.get(key);
  if (cached && cached.expiresAt > now) return cached.assets;

  const existing = clientInFlight.get(key);
  if (existing) return existing;

  const url =
    `/api/nft-portfolio?address=${encodeURIComponent(address)}&chain=${encodeURIComponent(chain)}` +
    `&mode=${encodeURIComponent(mode)}`;
  const task = fetch(url, { cache: "no-store" })
    .then(async (res) => {
      const data = (await res.json().catch(() => ({}))) as NftApiResponse;
      if (!res.ok) throw new Error(data.error || `NFT route failed (${res.status}) for ${chain}.`);
      const assets = Array.isArray(data.assets) ? data.assets : [];
      const ttl = mode === "light" ? CLIENT_CACHE_TTL_MS_LIGHT : CLIENT_CACHE_TTL_MS_FULL;
      clientNftCache.set(key, { assets, expiresAt: Date.now() + ttl });
      return assets;
    })
    .finally(() => {
      clientInFlight.delete(key);
    });

  clientInFlight.set(key, task);
  return task;
}

export async function fetchUnifiedNftsForAddress(
  address: string,
  options?: { mode?: NftFetchMode }
): Promise<UnifiedNftAsset[]> {
  const trimmed = address.trim();
  if (!trimmed) return [];
  const mode = options?.mode ?? "full";

  const chains: Array<(typeof EVM_CHAINS)[number] | "solana"> = isEvmAddress(trimmed)
    ? [...EVM_CHAINS]
    : isSolanaAddress(trimmed)
      ? ["solana"]
      : [];
  if (chains.length === 0) return [];

  // Light mode is for aggregate/header calculations and should not burst requests.
  const results =
    mode === "light"
      ? await runSequentialSettled(chains.map((chain) => () => fetchChainNfts(trimmed, chain, mode)))
      : await Promise.allSettled(chains.map((chain) => fetchChainNfts(trimmed, chain, mode)));
  const fulfilled = results.filter((r): r is PromiseFulfilledResult<UnifiedNftAsset[]> => r.status === "fulfilled");
  if (fulfilled.length === 0) {
    const rejected = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    throw new Error(rejected?.reason instanceof Error ? rejected.reason.message : "Unable to fetch NFTs.");
  }

  return fulfilled
    .flatMap((r) => r.value)
    .sort((a, b) => (b.floorPriceUsd || 0) - (a.floorPriceUsd || 0));
}

export async function fetchUnifiedNftsForAddresses(
  addresses: string[],
  options?: { mode?: NftFetchMode }
): Promise<UnifiedNftAsset[]> {
  const cleaned = Array.from(new Set(addresses.map((a) => a.trim()).filter(Boolean)));
  if (cleaned.length === 0) return [];
  const mode = options?.mode ?? "full";

  const all =
    mode === "light"
      ? await runSequentialSettled(cleaned.map((address) => () => fetchUnifiedNftsForAddress(address, { mode })))
      : await Promise.allSettled(cleaned.map((address) => fetchUnifiedNftsForAddress(address, { mode })));
  return all
    .filter((r): r is PromiseFulfilledResult<UnifiedNftAsset[]> => r.status === "fulfilled")
    .flatMap((r) => r.value)
    .sort((a, b) => (b.floorPriceUsd || 0) - (a.floorPriceUsd || 0));
}
