import { NextResponse } from "next/server";

import type { WalletActivityItem } from "@/lib/walletActivityTypes";
import { classifyWalletAddress } from "@/services/portfolioService";

const MORALIS = "https://deep-index.moralis.io/api/v2.2";

/** Chains to scan for native + ERC-20 activity (Moralis chain param). */
const ACTIVITY_CHAINS = ["eth", "base", "arbitrum", "polygon", "optimism"] as const;

function getApiKey(): string {
  return (
    process.env.MORALIS_API_KEY?.trim() ??
    process.env.MORALIS_KEY?.trim() ??
    process.env.NEXT_PUBLIC_MORALIS_API_KEY?.trim() ??
    process.env.NEXT_PUBLIC_MORALIS_KEY?.trim() ??
    ""
  );
}

function shortAddress(address: string): string {
  if (address.length <= 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function extractResultArray(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object" && "result" in data) {
    const r = (data as { result?: unknown }).result;
    if (Array.isArray(r)) return r;
  }
  return [];
}

type MoralisTxRow = {
  hash?: string;
  from_address?: string;
  to_address?: string;
  value?: string;
  block_timestamp?: string;
};

type MoralisErc20Row = {
  transaction_hash?: string;
  hash?: string;
  from_address?: string;
  to_address?: string;
  value?: string;
  block_timestamp?: string;
  address?: string;
  token_symbol?: string;
  token_decimals?: string | number;
  log_index?: string | number;
};

function chainLabel(chain: string): string {
  const c = chain.toLowerCase();
  if (c === "eth" || c === "0x1") return "Ethereum";
  if (c === "polygon" || c === "0x89") return "Polygon";
  if (c === "arbitrum" || c === "0xa4b1") return "Arbitrum";
  if (c === "base" || c === "0x2105") return "Base";
  if (c === "optimism" || c === "0xa") return "Optimism";
  return chain;
}

function formatNativeValue(valueWei: string | undefined): string {
  const wei = toNumber(valueWei, 0);
  if (wei <= 0) return "0";
  const eth = wei / 1e18;
  if (eth >= 1) return `${eth.toLocaleString("en-US", { maximumFractionDigits: 4 })} ETH`;
  if (eth >= 0.0001) return `${eth.toFixed(6)} ETH`;
  return `${eth.toExponential(2)} ETH`;
}

function formatErc20Value(valueRaw: string | undefined, decimals: number, symbol: string): string {
  const raw = toNumber(valueRaw, 0);
  if (raw <= 0) return `0 ${symbol}`;
  const amt = raw / 10 ** Math.max(0, decimals);
  const s = symbol || "?";
  if (amt >= 1_000_000) return `${(amt / 1e6).toFixed(2)}M ${s}`;
  if (amt >= 1) return `${amt.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${s}`;
  return `${amt.toFixed(6)} ${s}`;
}

async function fetchMoralis(
  apiKey: string,
  path: string
): Promise<{ ok: boolean; data: unknown }> {
  try {
    const res = await fetch(`${MORALIS}${path}`, {
      headers: { "X-API-Key": apiKey, Accept: "application/json" },
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: null };
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const addressesParam = searchParams.get("addresses");
  const addressSingle = searchParams.get("address") ?? "";
  const chainFilter = (searchParams.get("chain") ?? "all").toLowerCase();

  const apiKey = getApiKey();
  if (!apiKey) {
    return NextResponse.json(
      {
        items: [] as WalletActivityItem[],
        evmWallets: [] as string[],
        skippedNonEvm: [] as string[],
        loadError: "Missing Moralis API key. Add MORALIS_API_KEY to .env.local.",
      },
      { status: 200 }
    );
  }

  const rawList =
    addressesParam && addressesParam.trim()
      ? addressesParam.split(/[,]+/).map((s) => s.trim()).filter(Boolean)
      : addressSingle.trim()
        ? [addressSingle.trim()]
        : [];

  if (rawList.length === 0) {
    return NextResponse.json({
      items: [],
      evmWallets: [],
      skippedNonEvm: [],
      loadError: "No wallet address provided.",
    });
  }

  const evmWallets: string[] = [];
  const skippedNonEvm: string[] = [];
  for (const a of rawList) {
    if (classifyWalletAddress(a) === "evm") evmWallets.push(a);
    else skippedNonEvm.push(a);
  }

  if (evmWallets.length === 0) {
    return NextResponse.json({
      items: [],
      evmWallets: [],
      skippedNonEvm,
      loadError:
        skippedNonEvm.length > 0
          ? "Chain Activity uses Moralis EVM endpoints. Add an 0x… wallet to see native and ERC-20 transfers."
          : null,
    });
  }

  const chains =
    chainFilter !== "all" && ACTIVITY_CHAINS.includes(chainFilter as (typeof ACTIVITY_CHAINS)[number])
      ? [chainFilter as (typeof ACTIVITY_CHAINS)[number]]
      : [...ACTIVITY_CHAINS];

  const items: WalletActivityItem[] = [];
  const limit = 15;

  for (const wallet of evmWallets) {
    const enc = encodeURIComponent(wallet);
    for (const chain of chains) {
      const ch = chainLabel(chain);

      const txPath = `/${enc}/transactions?chain=${encodeURIComponent(chain)}&order=DESC&limit=${limit}`;
      const txRes = await fetchMoralis(apiKey, txPath);
      if (txRes.ok) {
        for (const row of extractResultArray(txRes.data) as MoralisTxRow[]) {
          const hash = String(row.hash ?? "");
          if (!hash) continue;
          const ts = row.block_timestamp || null;
          items.push({
            id: `native-${chain}-${hash}`,
            kind: "native",
            chain,
            chainLabel: ch,
            txHash: hash,
            blockTime: ts,
            from: String(row.from_address ?? "").toLowerCase(),
            to: String(row.to_address ?? "").toLowerCase(),
            summary: formatNativeValue(row.value),
            wallet: shortAddress(wallet),
          });
        }
      }

      const ercPath =
        `/${enc}/erc20/transfers?chain=${encodeURIComponent(chain)}&order=DESC&limit=${limit}`;
      const ercRes = await fetchMoralis(apiKey, ercPath);
      if (ercRes.ok) {
        for (const row of extractResultArray(ercRes.data) as MoralisErc20Row[]) {
          const hash = String(row.transaction_hash ?? row.hash ?? "");
          if (!hash) continue;
          const decimals = Math.min(30, Math.max(0, Math.trunc(toNumber(row.token_decimals, 18))));
          const sym = String(row.token_symbol ?? "???").slice(0, 12);
          const ts = row.block_timestamp || null;
          const logIdx = row.log_index != null ? String(row.log_index) : "";
          items.push({
            id: `erc20-${chain}-${hash}-${row.address ?? sym}-${logIdx}`,
            kind: "erc20",
            chain,
            chainLabel: ch,
            txHash: hash,
            blockTime: ts,
            from: String(row.from_address ?? "").toLowerCase(),
            to: String(row.to_address ?? "").toLowerCase(),
            summary: formatErc20Value(row.value, decimals, sym),
            wallet: shortAddress(wallet),
          });
        }
      }
    }
  }

  items.sort((a, b) => {
    const ta = a.blockTime ? Date.parse(a.blockTime) : 0;
    const tb = b.blockTime ? Date.parse(b.blockTime) : 0;
    return tb - ta;
  });

  const dedup = new Map<string, WalletActivityItem>();
  for (const it of items) {
    if (!dedup.has(it.id)) dedup.set(it.id, it);
  }
  const merged = Array.from(dedup.values()).slice(0, 200);

  let loadError: string | null = null;
  if (skippedNonEvm.length > 0) {
    loadError = `${skippedNonEvm.length} non-EVM address(es) skipped (Solana/Bitcoin/Sui use other explorers).`;
  }

  return NextResponse.json({
    items: merged,
    evmWallets,
    skippedNonEvm,
    loadError,
  });
}

export const maxDuration = 60;
