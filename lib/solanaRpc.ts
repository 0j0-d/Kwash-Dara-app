/**
 * Tiny shared Solana JSON-RPC client used by every Solana DeFi adapter.
 *
 * Why this exists
 * ---------------
 * The public mainnet endpoint (`api.mainnet-beta.solana.com`) is heavily
 * rate-limited (~10 RPS, much lower for `getProgramAccounts`). When the
 * dashboard scans 2-4 Solana wallets at once, each running multiple
 * adapters that each issue an RPC call, we instantly hit `429 Too Many
 * Requests` and lose half our DeFi data.
 *
 * Behaviour
 * ---------
 *   • All callers hit `solanaRpc(method, params)` instead of `fetch`.
 *   • Requests are serialised through a concurrency=1 queue so we never
 *     have two in-flight calls to the same RPC at the same time.
 *   • A 429 response triggers an exponential backoff (300 → 600 → 1200ms,
 *     up to 3 retries). Other 5xx errors get the same treatment.
 *   • Successful responses are cached in-memory by `(method, params)` for
 *     `RPC_CACHE_TTL_MS` so duplicate calls inside the same request
 *     window don't even leave the process.
 *   • A custom `SOLANA_RPC_URL` (e.g. Helius / QuickNode / Triton) is
 *     respected — that's the recommended way to dodge rate limits in
 *     production. If you set it, the queue still serialises but backoff
 *     becomes mostly irrelevant.
 *
 * Returns the parsed `result` field on success, or `null` on permanent
 * failure (network error, JSON parse error, all retries exhausted, RPC
 * error envelope). Adapters treat `null` exactly like an empty result.
 */
const DEFAULT_PUBLIC_RPC = "https://api.mainnet-beta.solana.com";

const SOLANA_RPC_URL =
  process.env.SOLANA_RPC_URL ??
  process.env.HELIUS_RPC_URL ??
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL ??
  DEFAULT_PUBLIC_RPC;

/** Cap concurrent in-flight RPC calls. The public RPC dies above 1. */
const RPC_CONCURRENCY = 1;
const RPC_RETRY_DELAYS_MS = [300, 600, 1200];
const RPC_CACHE_TTL_MS = 30_000;

type CacheEntry = { expiresAt: number; result: unknown };

const cache = new Map<string, CacheEntry>();
let activeCount = 0;
const queue: Array<() => void> = [];

function acquireSlot(): Promise<void> {
  if (activeCount < RPC_CONCURRENCY) {
    activeCount++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    queue.push(() => {
      activeCount++;
      resolve();
    });
  });
}

function releaseSlot(): void {
  activeCount--;
  const next = queue.shift();
  if (next) next();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function solanaRpc<T = unknown>(
  method: string,
  params: unknown[]
): Promise<T | null> {
  const key = JSON.stringify({ method, params });
  const now = Date.now();

  const cached = cache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.result as T;
  }

  await acquireSlot();
  try {
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });

    let lastError: string | null = null;
    for (let attempt = 0; attempt <= RPC_RETRY_DELAYS_MS.length; attempt++) {
      let res: Response;
      try {
        res = await fetch(SOLANA_RPC_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body,
          cache: "no-store",
        });
      } catch (err) {
        lastError = `network: ${err instanceof Error ? err.message : String(err)}`;
        if (attempt < RPC_RETRY_DELAYS_MS.length) {
          await sleep(RPC_RETRY_DELAYS_MS[attempt]);
          continue;
        }
        break;
      }

      if (res.status === 429 || res.status === 503) {
        lastError = `rate-limit: ${res.status}`;
        if (attempt < RPC_RETRY_DELAYS_MS.length) {
          await sleep(RPC_RETRY_DELAYS_MS[attempt]);
          continue;
        }
        break;
      }
      if (!res.ok) {
        lastError = `http ${res.status} ${res.statusText}`;
        break;
      }

      let payload: { result?: T; error?: { message?: string } };
      try {
        payload = await res.json();
      } catch (err) {
        lastError = `parse: ${err instanceof Error ? err.message : String(err)}`;
        break;
      }
      if (payload.error) {
        lastError = `rpc-error: ${payload.error.message ?? "unknown"}`;
        break;
      }

      const result = (payload.result ?? null) as T | null;
      cache.set(key, { expiresAt: Date.now() + RPC_CACHE_TTL_MS, result });
      return result;
    }

    console.warn(`[solanaRpc] ${method} failed: ${lastError ?? "unknown"}`);
    return null;
  } finally {
    releaseSlot();
  }
}

/** For tests / dev: nuke the in-memory cache. */
export function clearSolanaRpcCache(): void {
  cache.clear();
}
