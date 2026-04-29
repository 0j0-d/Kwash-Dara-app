import type { DeFiPosition, IDeFiProvider } from "@/types/defi";
import { ZerionProvider } from "@/services/providers/zerionProvider";
import { MoralisSolanaProvider } from "@/services/providers/solanaProvider";
import { MeteoraDlmmProvider } from "@/services/providers/meteoraDlmmProvider";
import { JupiterStakingProvider } from "@/services/providers/jupiterStakingProvider";
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { SonarWatchProvider } from "@/services/providers/sonarWatchProvider";

/**
 * The "master switch" for DeFi data. We dispatch per address because:
 *   - Zerion's `wallets/.../positions` endpoint covers every EVM chain
 *     in one call but explicitly excludes Solana protocol positions
 *     (per docs: https://developers.zerion.io/reference/listwalletpositions).
 *   - Solana DeFi is built up from several specialised adapters that run
 *     in parallel:
 *        • `MoralisSolanaProvider`      — LSTs (Sanctum + curated) and
 *                                         native validator stake.
 *        • `MeteoraDlmmProvider`        — concentrated-LP positions via
 *                                         Meteora's public portfolio API.
 *        • `JupiterStakingProvider`     — locked JUP via the Tribeca
 *                                         vote-escrow program.
 *   - Bitcoin / Cosmos / TRON addresses currently route nowhere — we
 *     classify them as `unsupported` so the UI can show why and we
 *     don't waste an upstream call that we know will 400.
 *
 * Adding a new provider = add a clause in `getProvidersForAddress`.
 * Every caller of `fetchUserYield` keeps working unchanged.
 */
export type AddressKind = "evm" | "solana" | "bitcoin" | "unsupported";

const EVM_RE = /^0x[a-fA-F0-9]{40}$/;
const SOLANA_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
/**
 * Bitcoin legacy P2PKH ("1…") and P2SH ("3…") addresses are 26-35 base58
 * characters long. They overlap with Solana's regex because both use
 * base58, so we must check Bitcoin *before* Solana. Bech32 segwit ("bc1…")
 * addresses are excluded by the Solana regex's character class anyway.
 */
const BTC_LEGACY_RE = /^[13][a-km-zA-HJ-NP-Z1-9]{25,33}$/;
const BTC_BECH32_RE = /^(bc1|tb1)[a-z0-9]{25,87}$/i;

export function classifyAddress(address: string): AddressKind {
  const t = address.trim();
  if (!t) return "unsupported";
  if (EVM_RE.test(t)) return "evm";
  if (BTC_BECH32_RE.test(t)) return "bitcoin";
  // Bitcoin legacy must be checked before Solana (both base58, but BTC
  // legacy addresses are short enough that Solana's range overlaps).
  if (BTC_LEGACY_RE.test(t) && t.length <= 34) return "bitcoin";
  if (SOLANA_RE.test(t)) return "solana";
  return "unsupported";
}

function isEvmAddress(address: string): boolean {
  return classifyAddress(address) === "evm";
}

function isSolanaAddress(address: string): boolean {
  return classifyAddress(address) === "solana";
}

// Exported for tests / consumers that need the predicates directly.
export { isEvmAddress, isSolanaAddress };

function getProvidersForAddress(address: string): IDeFiProvider[] {
  const kind = classifyAddress(address);
  if (kind === "evm") return [new ZerionProvider()];
  if (kind === "solana") {
    // All three Solana adapters run in parallel inside `fetchUserYield`
    // and their outputs are concatenated. Each one is independently
    // resilient: a single failure can't take the others down.
    return [
      new MoralisSolanaProvider(),
      new MeteoraDlmmProvider(),
      new JupiterStakingProvider(),
    ];
  }
  // Bitcoin / unsupported chains have no DeFi provider yet.
  return [];
}

const CLIENT_CACHE_TTL_MS = 60_000;
const clientCache = new Map<string, { expiresAt: number; positions: DeFiPosition[] }>();
const clientInFlight = new Map<string, Promise<DeFiPosition[]>>();

/**
 * Fetch a wallet's locked DeFi positions (Yield, LPs, Staking, Lending, …).
 *
 * Universal entry point:
 *   - On the **server** (API routes, RSC) we run the active provider directly
 *     so the API key never leaves the server.
 *   - On the **client** we proxy to `/api/defi-positions` (which runs this same
 *     function on the server) so the key stays in `process.env`.
 *
 * Always returns an array; never throws. Failures are logged and produce [].
 */
export async function fetchUserYield(address: string): Promise<DeFiPosition[]> {
  const trimmed = address.trim();
  if (!trimmed) return [];

  if (typeof window === "undefined") {
    const providers = getProvidersForAddress(trimmed);
    if (providers.length === 0) return [];

    const results = await Promise.allSettled(
      providers.map((p) => p.getPositions(trimmed))
    );
    const positions: DeFiPosition[] = [];
    for (const r of results) {
      if (r.status === "fulfilled") {
        positions.push(...r.value);
      } else {
        console.warn("[defiService] Provider threw while fetching positions:", r.reason);
      }
    }
    return positions.sort((a, b) => b.totalValueUsd - a.totalValueUsd);
  }

  return fetchFromApiRoute(trimmed);
}

export type WalletScanSummary = {
  positions: DeFiPosition[];
  /** Number of wallets per kind we actually attempted to fetch from. */
  scanned: { evm: number; solana: number; bitcoin: number; unsupported: number };
  /** Wallets where the provider returned ≥1 position. */
  withPositions: { evm: number; solana: number };
};

/**
 * Aggregate DeFi positions across many wallets and return per-chain scan
 * stats so the UI can render an honest empty-state ("we checked 2 Solana
 * wallets and found no LSTs / staked SOL / DeFi").
 *
 * Errors on individual wallets are swallowed (each provider call already
 * returns [] on failure). Bitcoin and unsupported addresses are counted
 * but never hit the network.
 */
export async function fetchUserYieldWithSummary(
  addresses: string[]
): Promise<WalletScanSummary> {
  const cleaned = Array.from(
    new Set(addresses.map((a) => a.trim()).filter((a) => a.length > 0))
  );
  const summary: WalletScanSummary = {
    positions: [],
    scanned: { evm: 0, solana: 0, bitcoin: 0, unsupported: 0 },
    withPositions: { evm: 0, solana: 0 },
  };

  const fetchable: string[] = [];
  for (const addr of cleaned) {
    const kind = classifyAddress(addr);
    summary.scanned[kind]++;
    if (kind === "evm" || kind === "solana") fetchable.push(addr);
  }
  if (fetchable.length === 0) return summary;

  const results = await Promise.allSettled(
    fetchable.map((addr) => fetchUserYield(addr))
  );
  results.forEach((r, i) => {
    if (r.status !== "fulfilled" || r.value.length === 0) return;
    summary.positions.push(...r.value);
    const kind = classifyAddress(fetchable[i]);
    if (kind === "evm" || kind === "solana") summary.withPositions[kind]++;
  });

  summary.positions.sort((a, b) => b.totalValueUsd - a.totalValueUsd);
  return summary;
}

/**
 * Back-compat wrapper used by callers that only need the position list.
 * Prefer `fetchUserYieldWithSummary` when you also want scan metadata.
 */
export async function fetchUserYieldForAddresses(
  addresses: string[]
): Promise<DeFiPosition[]> {
  const { positions } = await fetchUserYieldWithSummary(addresses);
  return positions;
}

async function fetchFromApiRoute(address: string): Promise<DeFiPosition[]> {
  const key = address.toLowerCase();
  const now = Date.now();

  const cached = clientCache.get(key);
  if (cached && cached.expiresAt > now) return cached.positions;

  const existing = clientInFlight.get(key);
  if (existing) return existing;

  const url = `/api/defi-positions?address=${encodeURIComponent(address)}`;
  const task = fetch(url, { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) {
        console.warn(`[defiService] /api/defi-positions returned ${res.status}.`);
        return [] as DeFiPosition[];
      }
      const data = (await res.json().catch(() => ({}))) as { positions?: DeFiPosition[] };
      const positions = Array.isArray(data.positions) ? data.positions : [];
      clientCache.set(key, { positions, expiresAt: Date.now() + CLIENT_CACHE_TTL_MS });
      return positions;
    })
    .catch((err) => {
      console.warn("[defiService] Network error calling /api/defi-positions:", err);
      return [] as DeFiPosition[];
    })
    .finally(() => {
      clientInFlight.delete(key);
    });

  clientInFlight.set(key, task);
  return task;
}
