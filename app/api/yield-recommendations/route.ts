import { NextResponse } from "next/server";

import { getYieldRecommendations } from "@/services/yieldService";
import type { YieldHoldingInput } from "@/types/yield";

type YieldRequestBody = {
  holdings?: YieldHoldingInput[];
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as YieldRequestBody;
  const holdings = Array.isArray(body.holdings) ? body.holdings : [];
  const opportunities = await getYieldRecommendations(holdings);
  return NextResponse.json({ opportunities });
}
