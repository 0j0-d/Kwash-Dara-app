import { NextResponse } from "next/server";

import { getAggregatedPortfolio, getSingleWalletPortfolio } from "@/services/portfolioService";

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

  if (addressesParam && addressesParam.trim()) {
    const list = addressesParam
      .split(/[,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const data = await getAggregatedPortfolio(list, apiKey, { portfolioLabel: portfolioName });
    return NextResponse.json(data);
  }

  const data = await getSingleWalletPortfolio(address, apiKey);
  return NextResponse.json(data);
}
