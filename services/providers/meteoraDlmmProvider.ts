import type { DeFiPosition, IDeFiProvider } from "@/types/defi";

/**
 * Adapter for Meteora's Dynamic Liquidity Market Maker (DLMM) — concentrated
 * LP positions on Solana.
 *
 * Strategy
 * --------
 * Meteora exposes a public REST endpoint that aggregates every open DLMM
 * position for a wallet and returns them grouped by pool, complete with the
 * current USD balance and unclaimed fees. We don't need an API key, we don't
 * need to read on-chain state ourselves, and we don't need to derive per-bin
 * shares — they do all of that for us.
 *
 *   GET https://dlmm.datapi.meteora.ag/portfolio/open?user=<wallet>
 *
 * Response (relevant fields):
 *   {
 *     pools: [{
 *       poolAddress, tokenX, tokenY,
 *       balances, unclaimedFees,        // strings, USD
 *       openPositionCount,
 *       listPositions: [pubkey, …],
 *     }, …]
 *   }
 *
 * We map one DeFi position per pool (so the user can see SOL-USDC, JUP-SOL,
 * etc. as separate rows) and roll the unclaimed fees into the position's
 * total value because they are live, withdrawable USD.
 *
 * Failure modes
 * -------------
 * Network errors, non-2xx responses, malformed JSON → return [] with a warn.
 * Empty `pools` array (no open positions) → return []. The endpoint replies
 * 200 OK in that case — *not* 404 — so we don't need any special handling.
 */
const METEORA_DLMM_API = "https://dlmm.datapi.meteora.ag";

type MeteoraOpenPool = {
  poolAddress?: string | null;
  tokenX?: string | null;
  tokenY?: string | null;
  balances?: string | number | null;
  unclaimedFees?: string | number | null;
  openPositionCount?: number | null;
  listPositions?: string[] | null;
  outOfRange?: boolean | null;
};

type MeteoraOpenPortfolioResponse = {
  pools?: MeteoraOpenPool[] | null;
};

export class MeteoraDlmmProvider implements IDeFiProvider {
  async getPositions(address: string): Promise<DeFiPosition[]> {
    const trimmed = address.trim();
    if (!trimmed) return [];

    const url = `${METEORA_DLMM_API}/portfolio/open?user=${encodeURIComponent(
      trimmed
    )}&page_size=50`;

    let res: Response;
    try {
      res = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
    } catch (err) {
      console.warn("[MeteoraDlmmProvider] Network error:", err);
      return [];
    }

    if (res.status === 400) {
      // Meteora returns 400 for malformed (non-base58) addresses. Our
      // upstream classifier should keep this from happening, but if it
      // does we treat it as a soft no-op rather than crash.
      return [];
    }
    if (res.status === 429) {
      console.warn(`[MeteoraDlmmProvider] Rate limit (429) for ${trimmed}.`);
      return [];
    }
    if (!res.ok) {
      console.warn(
        `[MeteoraDlmmProvider] Upstream returned ${res.status} ${res.statusText}.`
      );
      return [];
    }

    let payload: MeteoraOpenPortfolioResponse;
    try {
      payload = (await res.json()) as MeteoraOpenPortfolioResponse;
    } catch (err) {
      console.warn("[MeteoraDlmmProvider] Failed to parse JSON:", err);
      return [];
    }

    const pools = Array.isArray(payload?.pools) ? payload.pools! : [];
    if (pools.length === 0) return [];

    const positions: DeFiPosition[] = [];
    for (const pool of pools) {
      const balanceUsd = toFiniteNumber(pool?.balances);
      const feesUsd = toFiniteNumber(pool?.unclaimedFees);
      const totalUsd = balanceUsd + feesUsd;
      if (totalUsd <= 0) continue;

      const tokenX = sanitiseSymbol(pool?.tokenX);
      const tokenY = sanitiseSymbol(pool?.tokenY);
      const pairLabel = tokenX && tokenY ? `${tokenX} / ${tokenY}` : "LP";
      const positionCount = pool?.openPositionCount ?? 1;
      const positionType =
        positionCount > 1
          ? `Concentrated LP · ${positionCount} positions`
          : "Concentrated LP";

      positions.push({
        protocolName: "Meteora DLMM",
        positionType,
        totalValueUsd: totalUsd,
        underlyingAssets: [
          {
            symbol: pairLabel,
            amount: 0, // per-token breakdown isn't returned at the pool level
            usdValue: totalUsd,
          },
        ],
        chain: "solana",
      });
    }

    return positions.sort((a, b) => b.totalValueUsd - a.totalValueUsd);
  }
}

function toFiniteNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function sanitiseSymbol(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.length > 24 ? `${trimmed.slice(0, 21)}…` : trimmed;
}
