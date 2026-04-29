import { NextResponse } from "next/server";

import { getAggregatedPortfolio, getSingleWalletPortfolio } from "@/services/portfolioService";

export const revalidate = 300;

const DEV_MORALIS_GUARD_WINDOW_MS = 30_000;
const recentWalletCalls = new Map<string, number>();

type PortfolioRouteParams = {
  addressesParam: string | null;
  address: string;
  portfolioName?: string;
  apiKey: string;
};

async function getPortfolioCached(params: PortfolioRouteParams) {
  const { addressesParam, address, portfolioName, apiKey } = params;
  if (addressesParam && addressesParam.trim()) {
    const list = addressesParam
      .split(/[,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return getAggregatedPortfolio(list, apiKey, { portfolioLabel: portfolioName });
  }

  return getSingleWalletPortfolio(address, apiKey);
}

function warnIfRapidWalletRepeat(addressesParam: string | null, address: string): void {
  if (process.env.NODE_ENV !== "development") return;
  const wallets =
    addressesParam && addressesParam.trim()
      ? addressesParam
          .split(/[,]+/)
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      : address.trim()
        ? [address.trim().toLowerCase()]
        : [];

  const now = Date.now();
  for (const wallet of wallets) {
    const prev = recentWalletCalls.get(wallet);
    if (typeof prev === "number" && now - prev < DEV_MORALIS_GUARD_WINDOW_MS) {
      console.warn(
        `[portfolio-route] Moralis path requested more than once for wallet ${wallet} inside ${DEV_MORALIS_GUARD_WINDOW_MS / 1000}s window.`
      );
    }
    recentWalletCalls.set(wallet, now);
  }
}

/**
 * Server-side Moralis proxy so the API key is read from .env.local on the server
 * (`MORALIS_API_KEY` or `NEXT_PUBLIC_MORALIS_API_KEY`). Client-side code cannot see
 * non-NEXT_PUBLIC vars, and env files under `.next/` are not loaded by Next.js.
 *
 * Query:
 * - `address` — single wallet (legacy).
 * - `addresses` — comma-separated list; aggregates Ethereum balances via Moralis.
 * - `name` — optional portfolio label for aggregated responses.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const addressesParam = searchParams.get("addresses");
  const address = searchParams.get("address") ?? "";
  const portfolioName = searchParams.get("name")?.trim() || undefined;

  const apiKey =
    process.env.MORALIS_API_KEY?.trim() ??
    process.env.MORALIS_KEY?.trim() ??
    process.env.NEXT_PUBLIC_MORALIS_API_KEY?.trim() ??
    process.env.NEXT_PUBLIC_MORALIS_KEY?.trim() ??
    "";

  warnIfRapidWalletRepeat(addressesParam, address);

  const data = await getPortfolioCached({
    addressesParam,
    address,
    portfolioName,
    apiKey,
  });
  return NextResponse.json(data);
}
