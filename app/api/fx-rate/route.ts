import { NextResponse } from "next/server";

import { getUsdToCurrencyRate } from "@/lib/fxRate";

function getApiKey(): string {
  return (
    process.env.MORALIS_API_KEY?.trim() ??
    process.env.MORALIS_KEY?.trim() ??
    process.env.NEXT_PUBLIC_MORALIS_API_KEY?.trim() ??
    process.env.NEXT_PUBLIC_MORALIS_KEY?.trim() ??
    ""
  );
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const target = (searchParams.get("target") || "USD").trim().toUpperCase();
  const { rate, source } = await getUsdToCurrencyRate(target, {
    moralisApiKey: getApiKey(),
  });

  return NextResponse.json({
    base: "USD",
    target,
    rate,
    source,
  });
}

