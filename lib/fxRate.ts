const MORALIS_BASE = "https://deep-index.moralis.io/api/v2.2";
const FX_CACHE_TTL_MS = 5 * 60 * 1000;

const stablecoinByCurrency: Record<string, { chain: string; address: string }> = {
  // Circle EURC on Ethereum; used to derive USD->EUR from Moralis token USD pricing.
  EUR: { chain: "eth", address: "0x1aBaEA1f7C830bD89Acc67eC4af516284b1bC33c" },
};

const cache = new Map<string, { rate: number; expiresAt: number; source: string }>();

function now() {
  return Date.now();
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const n = Number.parseFloat(value);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

async function fetchMoralisDerivedRate(
  targetCurrency: string,
  apiKey?: string
): Promise<{ rate: number; source: string } | null> {
  const meta = stablecoinByCurrency[targetCurrency];
  if (!meta || !apiKey) return null;
  try {
    const url = `${MORALIS_BASE}/erc20/${meta.address}/price?chain=${meta.chain}`;
    const res = await fetch(url, {
      headers: { "X-API-Key": apiKey, Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as { usdPrice?: number | string };
    const stableUsd = toNumber(data.usdPrice, 0);
    if (!Number.isFinite(stableUsd) || stableUsd <= 0) return null;
    return { rate: 1 / stableUsd, source: "moralis-stablecoin" };
  } catch {
    return null;
  }
}

async function fetchFallbackFxRate(
  targetCurrency: string
): Promise<{ rate: number; source: string } | null> {
  try {
    const url = `https://api.exchangerate.host/latest?base=USD&symbols=${encodeURIComponent(targetCurrency)}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as {
      rates?: Record<string, number>;
    };
    const rate = toNumber(data.rates?.[targetCurrency], 0);
    if (!Number.isFinite(rate) || rate <= 0) return null;
    return { rate, source: "exchangerate-host" };
  } catch {
    return null;
  }
}

export async function getUsdToCurrencyRate(
  targetCurrencyRaw: string,
  options?: { moralisApiKey?: string }
): Promise<{ rate: number; source: string }> {
  const target = (targetCurrencyRaw || "USD").trim().toUpperCase();
  if (!target || target === "USD") {
    return { rate: 1, source: "identity" };
  }

  const cached = cache.get(target);
  if (cached && cached.expiresAt > now()) {
    return { rate: cached.rate, source: cached.source };
  }

  const fromMoralis = await fetchMoralisDerivedRate(target, options?.moralisApiKey);
  if (fromMoralis) {
    cache.set(target, {
      rate: fromMoralis.rate,
      source: fromMoralis.source,
      expiresAt: now() + FX_CACHE_TTL_MS,
    });
    return fromMoralis;
  }

  const fallback = await fetchFallbackFxRate(target);
  if (fallback) {
    cache.set(target, {
      rate: fallback.rate,
      source: fallback.source,
      expiresAt: now() + FX_CACHE_TTL_MS,
    });
    return fallback;
  }

  return { rate: 1, source: "identity-fallback" };
}

