import {
  getRegisteredSolanaDefiMints,
  lookupSolanaDefiEntry,
  preloadSolanaDefiRegistry,
  type SolanaDefiEntry,
} from "@/lib/solanaDefiRegistry";
import { solanaRpc } from "@/lib/solanaRpc";
import type { DeFiPosition, DeFiPositionAsset, IDeFiProvider } from "@/types/defi";

/**
 * Adapter for Solana wallets.
 *
 * What this finds today:
 *   1. **Liquid Staking Tokens** held as SPL tokens. We auto-pull
 *      Sanctum's full LST list (245+ entries) and merge with a static
 *      table for non-Sanctum LSTs (Marinade, Jito, BlazeStake, Lido,
 *      Helius, JupSOL).
 *   2. **Native SOL stake accounts** delegated by the wallet. We query
 *      Solana RPC `getProgramAccounts(Stake11111…)` filtered by the
 *      wallet's withdraw authority and report a single aggregated
 *      "Native Staking" position priced at the current SOL/USD.
 *
 * Data sources:
 *   - Moralis Solana `/account/.../portfolio`  → SPL token balances.
 *   - Solana RPC                                → native stake accounts.
 *   - Sanctum `/v1/lsts`                        → LST registry (cached).
 *   - Jupiter Lite Price API v3                 → live USD prices.
 *
 * Failure modes:
 *   429 / network errors / parse errors all degrade to `[]` with a
 *   `console.warn`, matching the behaviour of `ZerionProvider`.
 *
 * Sibling providers (registered alongside this one in `defiService`):
 *   - `MeteoraDlmmProvider`    → Meteora concentrated LPs.
 *   - `JupiterStakingProvider` → Locked JUP (vote escrow).
 *
 * What this does NOT yet find (TODO):
 *   - Kamino lending shares (no public price source for cTokens)
 *   - Marginfi / Save / Drift lending positions
 *   - Meteora Dynamic AMM (DAMM) and farming
 */
type MoralisSolanaToken = {
  associatedTokenAddress?: string | null;
  mint?: string | null;
  amountRaw?: string | null;
  amount?: string | null;
  decimals?: number | string | null;
  name?: string | null;
  symbol?: string | null;
};

type MoralisSolanaPortfolio = {
  nativeBalance?: { solana?: string | null; lamports?: string | null } | null;
  tokens?: MoralisSolanaToken[] | null;
};

/**
 * Jupiter Lite Price API v3 returns a *flat* object keyed by mint
 * (no `data` wrapper) with `usdPrice` as a number.
 *
 *   { "<mint>": { usdPrice: 110.99, decimals: 9, … }, … }
 *
 * Mints that Jupiter doesn't index are simply omitted from the response.
 */
type JupPriceResponse = Record<
  string,
  { usdPrice?: number | string; decimals?: number; priceChange24h?: number } | null
>;

const MORALIS_SOLANA_BASE = "https://solana-gateway.moralis.io";
const JUP_PRICE_URL = "https://lite-api.jup.ag/price/v3";
const SOLANA_NETWORK = "mainnet";
const WSOL_MINT = "So11111111111111111111111111111111111111112";

const STAKE_PROGRAM_ID = "Stake11111111111111111111111111111111111111";
const LAMPORTS_PER_SOL = 1_000_000_000;
/** Offset of the withdrawer pubkey inside a Stake program account. */
const STAKE_WITHDRAWER_OFFSET = 44;

export class MoralisSolanaProvider implements IDeFiProvider {
  private readonly apiKey: string;

  constructor(apiKey?: string) {
    this.apiKey = (
      apiKey ??
      process.env.MORALIS_API_KEY ??
      process.env.MORALIS_KEY ??
      ""
    ).trim();
  }

  async getPositions(address: string): Promise<DeFiPosition[]> {
    const trimmed = address.trim();
    if (!trimmed) return [];

    if (!this.apiKey) {
      console.warn(
        "[MoralisSolanaProvider] MORALIS_API_KEY is not configured; returning empty positions."
      );
      return [];
    }

    // Warm the merged Sanctum + static registry once per request so the
    // sync lookup below sees long-tail LSTs (jucySOL, picoSOL, dumSOL, …).
    await preloadSolanaDefiRegistry();

    const [portfolio, stakeLamports] = await Promise.all([
      fetchMoralisSolanaPortfolio(trimmed, this.apiKey),
      fetchTotalStakedLamports(trimmed),
    ]);

    const tokens = Array.isArray(portfolio?.tokens) ? portfolio!.tokens! : [];

    type Hit = {
      entry: SolanaDefiEntry;
      mint: string;
      amount: number;
      moralisSymbol: string | null;
    };

    const hits: Hit[] = [];
    for (const token of tokens) {
      const mint = (token.mint ?? "").trim();
      if (!mint) continue;
      const entry = lookupSolanaDefiEntry(mint);
      if (!entry) continue;

      const amount = toFiniteNumber(token.amount);
      if (amount <= 0) continue;

      hits.push({
        entry,
        mint,
        amount,
        moralisSymbol: typeof token.symbol === "string" ? token.symbol : null,
      });
    }

    // Always include WSOL_MINT so we can value the native stake position.
    const mintsToPrice = new Set<string>(hits.map((h) => h.mint));
    if (stakeLamports > 0) mintsToPrice.add(WSOL_MINT);

    const priceMap =
      mintsToPrice.size > 0 ? await fetchJupPrices(Array.from(mintsToPrice)) : new Map<string, number>();

    const positions: DeFiPosition[] = [];

    for (const hit of hits) {
      const price = priceMap.get(hit.mint) ?? 0;
      const usdValue = price * hit.amount;
      if (usdValue <= 0) continue;

      const symbol = (hit.moralisSymbol || hit.entry.symbol || "UNKNOWN").toUpperCase();
      const underlying: DeFiPositionAsset = {
        symbol,
        amount: hit.amount,
        usdValue,
      };

      positions.push({
        protocolName: hit.entry.protocolName,
        positionType: hit.entry.positionType,
        totalValueUsd: usdValue,
        underlyingAssets: [underlying],
        chain: "solana",
      });
    }

    if (stakeLamports > 0) {
      const solAmount = stakeLamports / LAMPORTS_PER_SOL;
      const solPrice = priceMap.get(WSOL_MINT) ?? 0;
      const usdValue = solAmount * solPrice;
      if (usdValue > 0) {
        positions.push({
          protocolName: "Solana Native Staking",
          positionType: "Validator Stake",
          totalValueUsd: usdValue,
          underlyingAssets: [
            { symbol: "SOL", amount: solAmount, usdValue },
          ],
          chain: "solana",
        });
      }
    }

    return positions.sort((a, b) => b.totalValueUsd - a.totalValueUsd);
  }
}

async function fetchMoralisSolanaPortfolio(
  address: string,
  apiKey: string
): Promise<MoralisSolanaPortfolio | null> {
  const url = `${MORALIS_SOLANA_BASE}/account/${SOLANA_NETWORK}/${encodeURIComponent(address)}/portfolio`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-API-Key": apiKey,
      },
      cache: "no-store",
    });
  } catch (err) {
    console.warn("[MoralisSolanaProvider] Network error fetching Solana portfolio:", err);
    return null;
  }

  if (res.status === 429) {
    console.warn(
      `[MoralisSolanaProvider] Rate limit hit (429) for ${address}. Returning empty positions.`
    );
    return null;
  }
  if (res.status === 400) {
    // Moralis explicitly rejects non-Solana / malformed addresses with
    // "Address is not valid". We treat that as a soft no-op rather than
    // a noisy warn — the upstream classifier already guarantees we only
    // call this for plausibly-Solana addresses.
    return null;
  }
  if (!res.ok) {
    console.warn(
      `[MoralisSolanaProvider] Upstream returned ${res.status} ${res.statusText} for ${address}.`
    );
    return null;
  }

  try {
    return (await res.json()) as MoralisSolanaPortfolio;
  } catch (err) {
    console.warn("[MoralisSolanaProvider] Failed to parse Moralis JSON:", err);
    return null;
  }
}

/**
 * Sum the lamports across every Solana stake account whose withdrawer
 * authority is `address`. Uses the public Solana RPC by default; users
 * can override with `SOLANA_RPC_URL` (e.g. their Helius endpoint) to
 * dodge rate limits.
 *
 * Returns 0 on any failure so the rest of the provider stays useful.
 */
async function fetchTotalStakedLamports(address: string): Promise<number> {
  const result = await solanaRpc<Array<{ account?: { lamports?: number } }>>(
    "getProgramAccounts",
    [
      STAKE_PROGRAM_ID,
      {
        encoding: "base64",
        // Lamports live on the account itself, not in account.data.
        // We only need the lamports field so dataSlice trims the payload.
        dataSlice: { offset: 0, length: 0 },
        filters: [
          { memcmp: { offset: STAKE_WITHDRAWER_OFFSET, bytes: address } },
        ],
      },
    ]
  );
  if (!Array.isArray(result)) return 0;

  let total = 0;
  for (const entry of result) {
    const lamports = entry?.account?.lamports;
    if (typeof lamports === "number" && Number.isFinite(lamports)) {
      total += lamports;
    }
  }
  return total;
}

/**
 * Resolve mint → USD price using Jupiter's free public price endpoint.
 * Falls back to per-mint default of 0 (which then drops the position).
 *
 * We always look up the union of (held mints) and the registry — held
 * mints are what actually need pricing; the registry inclusion is a
 * defensive cap in case a held mint isn't in the registry yet.
 */
async function fetchJupPrices(mintsHeld: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const ids = Array.from(
    new Set([...mintsHeld, ...getRegisteredSolanaDefiMints()].filter(Boolean))
  );
  if (ids.length === 0) return map;

  // Jupiter accepts up to ~100 ids per call; chunk defensively.
  const chunks: string[][] = [];
  const CHUNK = 75;
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));

  await Promise.all(
    chunks.map(async (chunk) => {
      const url = `${JUP_PRICE_URL}?ids=${encodeURIComponent(chunk.join(","))}`;
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) {
          console.warn(`[MoralisSolanaProvider] Jupiter price returned ${res.status}.`);
          return;
        }
        const payload = (await res.json()) as JupPriceResponse;
        for (const [mint, entry] of Object.entries(payload)) {
          if (!entry) continue;
          const price = toFiniteNumber(entry.usdPrice);
          if (price > 0) map.set(mint, price);
        }
      } catch (err) {
        console.warn("[MoralisSolanaProvider] Jupiter price fetch failed:", err);
      }
    })
  );

  return map;
}

function toFiniteNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}
