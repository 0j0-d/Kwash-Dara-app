import { solanaRpc } from "@/lib/solanaRpc";
import type { DeFiPosition, IDeFiProvider } from "@/types/defi";

/**
 * Adapter for staked JUP (Jupiter governance / vote-escrow positions).
 *
 * Jupiter governance is built on top of Tribeca's `locked-voter` program
 * (program id `voTpe3tHQ7AjQHMapgSue2HJFAh2cGsdokqN3XqmVSj`). Each staker
 * has exactly one `Escrow` account anchored under the JUP-specific Locker
 * (`CVMdMd79no569tjc5Sq7kzz8isbfCcFyBS5TLGsrZ5dN`).
 *
 * Escrow account layout (Anchor; see TribecaHQ/tribeca):
 *   [0..8]    discriminator
 *   [8..40]   locker:        Pubkey
 *   [40..72]  owner:         Pubkey  ← we filter on this
 *   [72..73]  bump:          u8
 *   [73..105] tokens:        Pubkey
 *   [105..113] amount:       u64 (LE)  ← raw JUP atoms (6 decimals)
 *   [113..121] escrow_started_at: i64
 *   [121..129] escrow_ends_at:    i64
 *   [129..161] vote_delegate: Pubkey
 *
 * We:
 *   1. `getProgramAccounts(votePrgmId, filters=[locker@8, owner@40])`
 *      → at most one result per wallet, dataSlice trims to first 120 bytes
 *   2. Decode the u64 amount, divide by 1e6, multiply by JUP USD price
 *   3. Emit a single `Jupiter · Staked JUP` position
 *
 * Failure modes (RPC 429, network error, malformed reply, no escrow,
 * Jupiter price unavailable) → `[]` with a warn. Never throws.
 */
const TRIBECA_LOCKED_VOTER_PROGRAM = "voTpe3tHQ7AjQHMapgSue2HJFAh2cGsdokqN3XqmVSj";
/** Jupiter governance Locker (verified live on-chain). */
const JUP_LOCKER = "CVMdMd79no569tjc5Sq7kzz8isbfCcFyBS5TLGsrZ5dN";
/** Canonical JUP token mint. */
const JUP_MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const JUP_DECIMALS = 6;

const ESCROW_OWNER_OFFSET = 40;
const ESCROW_LOCKER_OFFSET = 8;
/** u64 little-endian raw amount of JUP atoms locked. */
const ESCROW_AMOUNT_OFFSET = 105;
const ESCROW_DATA_SLICE_LEN = 120;

const JUP_PRICE_URL = "https://lite-api.jup.ag/price/v3";

export class JupiterStakingProvider implements IDeFiProvider {
  async getPositions(address: string): Promise<DeFiPosition[]> {
    const trimmed = address.trim();
    if (!trimmed) return [];

    const escrowAmount = await fetchStakedJupAtoms(trimmed);
    if (escrowAmount <= BigInt(0)) return [];

    const jupAmount = Number(escrowAmount) / 10 ** JUP_DECIMALS;
    if (!Number.isFinite(jupAmount) || jupAmount <= 0) return [];

    const price = await fetchJupPrice();
    const usdValue = jupAmount * price;
    // We still surface the position even if Jupiter doesn't price JUP for
    // some reason (price === 0) — a 0-USD entry is dropped by the caller's
    // value gate, but we log so it's visible during debugging.
    if (usdValue <= 0) {
      console.warn(
        `[JupiterStakingProvider] Got ${jupAmount} JUP staked for ${trimmed} but JUP price was unavailable.`
      );
      return [];
    }

    return [
      {
        protocolName: "Jupiter",
        positionType: "Staked JUP (vote escrow)",
        totalValueUsd: usdValue,
        underlyingAssets: [
          { symbol: "JUP", amount: jupAmount, usdValue },
        ],
        chain: "solana",
      },
    ];
  }
}

async function fetchStakedJupAtoms(address: string): Promise<bigint> {
  const ZERO = BigInt(0);

  const result = await solanaRpc<Array<{ account?: { data?: [string, string] } }>>(
    "getProgramAccounts",
    [
      TRIBECA_LOCKED_VOTER_PROGRAM,
      {
        encoding: "base64",
        dataSlice: { offset: 0, length: ESCROW_DATA_SLICE_LEN },
        filters: [
          { memcmp: { offset: ESCROW_LOCKER_OFFSET, bytes: JUP_LOCKER } },
          { memcmp: { offset: ESCROW_OWNER_OFFSET, bytes: address } },
        ],
      },
    ]
  );
  if (!Array.isArray(result) || result.length === 0) return ZERO;

  // There should only ever be one escrow per (locker, owner) pair, but if
  // some misconfigured wallet has more than one we sum them defensively.
  let total = ZERO;
  for (const entry of result) {
    const dataArr = entry?.account?.data;
    if (!Array.isArray(dataArr) || typeof dataArr[0] !== "string") continue;
    let buf: Buffer;
    try {
      buf = Buffer.from(dataArr[0], "base64");
    } catch {
      continue;
    }
    if (buf.length < ESCROW_AMOUNT_OFFSET + 8) continue;
    total += buf.readBigUInt64LE(ESCROW_AMOUNT_OFFSET);
  }
  return total;
}

async function fetchJupPrice(): Promise<number> {
  const url = `${JUP_PRICE_URL}?ids=${encodeURIComponent(JUP_MINT)}`;
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      console.warn(`[JupiterStakingProvider] Jupiter price returned ${res.status}.`);
      return 0;
    }
    const payload = (await res.json()) as Record<
      string,
      { usdPrice?: number | string } | null
    >;
    const entry = payload[JUP_MINT];
    if (!entry) return 0;
    const raw = entry.usdPrice;
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
    if (typeof raw === "string") {
      const parsed = Number.parseFloat(raw);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
  } catch (err) {
    console.warn("[JupiterStakingProvider] Jupiter price fetch failed:", err);
    return 0;
  }
}
