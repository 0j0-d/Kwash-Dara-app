/**
 * Curated registry of well-known Solana SPL mints that represent
 * a "locked DeFi position" (liquid staking, restaking, lending cTokens, …).
 *
 * Resolution order at lookup time:
 *   1. Static fallback table below (always available, no network).
 *   2. Sanctum's public LST registry (245+ liquid-staking tokens),
 *      fetched with a 1-hour in-memory TTL. Sanctum's API is free and
 *      unauthenticated.
 *
 * If Sanctum is unreachable we degrade gracefully to the static list.
 *
 * Used by `MoralisSolanaProvider` to reclassify SPL token balances into
 * `DeFiPosition[]` because Moralis has no Solana-DeFi-positions endpoint
 * and Zerion's positions endpoint explicitly excludes Solana protocol
 * positions today.
 */

export type SolanaDefiEntry = {
  /** Symbol used as fallback if the on-chain metadata is missing. */
  symbol: string;
  /** Display name of the protocol, e.g. "Marinade", "Jito". */
  protocolName: string;
  /** Human-friendly position class: "Liquid Staking", "Restaking", "Lending", … */
  positionType: string;
  /** Optional alias used when forming the underlying-asset symbol in the UI. */
  underlyingSymbol?: string;
};

/**
 * Static fallback entries. Used when Sanctum is unreachable, and as the
 * source of truth for non-Sanctum protocols (Marinade, Jito, BlazeStake,
 * Lido, Helius, JupSOL, …) whose mints are stable.
 *
 * Every entry has been verified to:
 *   1. resolve to a real SPL mint, and
 *   2. price successfully through Jupiter Lite Price API v3.
 */
const STATIC_REGISTRY: Record<string, SolanaDefiEntry> = {
  mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So: {
    symbol: "mSOL",
    protocolName: "Marinade",
    positionType: "Liquid Staking",
  },
  J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn: {
    symbol: "JitoSOL",
    protocolName: "Jito",
    positionType: "Liquid Staking",
  },
  bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1: {
    symbol: "bSOL",
    protocolName: "BlazeStake",
    positionType: "Liquid Staking",
  },
  jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v: {
    symbol: "JupSOL",
    protocolName: "Jupiter",
    positionType: "Liquid Staking",
  },
  "5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm": {
    symbol: "INF",
    protocolName: "Sanctum",
    positionType: "Liquid Staking",
  },
  he1iusmfkpAdwvxLNGV8Y1iSbj4rUy6yMhEA3fotn9A: {
    symbol: "hSOL",
    protocolName: "Helius",
    positionType: "Liquid Staking",
  },
  // Lido stSOL — historic liquid stake, still held by some wallets.
  "7dHbWXmci3dT8UFYWYZweBLXgycu7Y3iL6trKn1Y7ARj": {
    symbol: "stSOL",
    protocolName: "Lido",
    positionType: "Liquid Staking",
  },

  // TODO(Kamino lending): Kamino cTokens (kSOL/kUSDC/kUSDT) aren't priced
  // by Jupiter because they're not directly tradeable on AMMs. Wire up a
  // Kamino-specific price source (or use Pyth oracle redemption rate)
  // before adding them here.
};

/**
 * Sanctum's public LST list. ~245 entries covering JuicySOL, PicoSOL,
 * compassSOL, BonkSOL, dumSOL, defiSOL, orcaSOL, vSOL and the long tail.
 * Free + unauthenticated.
 */
const SANCTUM_LST_LIST_URL = "https://extra-api.sanctum.so/v1/lsts";
const SANCTUM_TTL_MS = 60 * 60 * 1000; // 1 hour

type SanctumLstEntry = {
  symbol?: string | null;
  name?: string | null;
  mint?: string | null;
};

let cachedDynamic:
  | { mergedAt: number; entries: Record<string, SolanaDefiEntry> }
  | null = null;
let inflightFetch: Promise<Record<string, SolanaDefiEntry>> | null = null;

/**
 * Returns a merged registry (static + Sanctum). Always returns at least
 * the static entries so that a Sanctum outage never breaks lookups.
 *
 * Safe to call on every request — results are TTL-cached and the network
 * call is deduplicated.
 */
async function getMergedRegistry(): Promise<Record<string, SolanaDefiEntry>> {
  const now = Date.now();
  if (cachedDynamic && now - cachedDynamic.mergedAt < SANCTUM_TTL_MS) {
    return cachedDynamic.entries;
  }
  if (inflightFetch) return inflightFetch;

  inflightFetch = (async () => {
    const merged: Record<string, SolanaDefiEntry> = { ...STATIC_REGISTRY };
    try {
      const res = await fetch(SANCTUM_LST_LIST_URL, { cache: "no-store" });
      if (!res.ok) {
        console.warn(`[solanaDefiRegistry] Sanctum LST list returned ${res.status}.`);
      } else {
        const payload = (await res.json()) as { lsts?: SanctumLstEntry[] };
        const lsts = Array.isArray(payload.lsts) ? payload.lsts : [];
        for (const lst of lsts) {
          const mint = (lst.mint ?? "").trim();
          if (!mint) continue;
          // Static entries win — they have the canonical protocol naming.
          if (merged[mint]) continue;
          const symbol = (lst.symbol ?? lst.name ?? "LST").trim() || "LST";
          merged[mint] = {
            symbol,
            protocolName: prettyProtocolName(symbol),
            positionType: "Liquid Staking",
          };
        }
      }
    } catch (err) {
      console.warn("[solanaDefiRegistry] Sanctum LST list fetch failed:", err);
    }
    cachedDynamic = { mergedAt: Date.now(), entries: merged };
    return merged;
  })().finally(() => {
    inflightFetch = null;
  });

  return inflightFetch;
}

/**
 * Best-effort: derive a friendly "Sanctum (xxxSOL)" label from the symbol
 * since Sanctum's API doesn't expose a protocol field. Sanctum is the
 * issuer for the long-tail LSTs in their list.
 */
function prettyProtocolName(symbol: string): string {
  const trimmed = symbol.trim();
  if (!trimmed) return "Sanctum";
  return `Sanctum (${trimmed})`;
}

/**
 * Async lookup that consults the merged registry (Sanctum + static).
 * Use this from server-side providers — it transparently warms the
 * Sanctum cache on first call.
 */
export async function lookupSolanaDefiEntryAsync(
  mint: string
): Promise<SolanaDefiEntry | undefined> {
  if (!mint) return undefined;
  const reg = await getMergedRegistry();
  return reg[mint];
}

/**
 * Sync lookup used by callers that already have the merged registry
 * (e.g. inside a single provider request after one preload). Falls back
 * to static entries when no preload happened yet.
 */
export function lookupSolanaDefiEntry(mint: string): SolanaDefiEntry | undefined {
  if (!mint) return undefined;
  if (cachedDynamic) return cachedDynamic.entries[mint];
  return STATIC_REGISTRY[mint];
}

/** All registered mint addresses; used to batch the price lookup. */
export function getRegisteredSolanaDefiMints(): string[] {
  if (cachedDynamic) return Object.keys(cachedDynamic.entries);
  return Object.keys(STATIC_REGISTRY);
}

/** Force-refresh the Sanctum cache; intended for tests / admin tooling. */
export async function refreshSolanaDefiRegistry(): Promise<void> {
  cachedDynamic = null;
  await getMergedRegistry();
}

/**
 * Eagerly preload the merged registry. Call this once at the start of a
 * provider request so subsequent sync lookups see Sanctum entries.
 */
export async function preloadSolanaDefiRegistry(): Promise<
  Record<string, SolanaDefiEntry>
> {
  return getMergedRegistry();
}

/** Back-compat export so existing imports don't break. */
export const SOLANA_DEFI_REGISTRY = STATIC_REGISTRY;
