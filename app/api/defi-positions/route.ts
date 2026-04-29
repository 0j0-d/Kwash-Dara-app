import { NextResponse } from "next/server";

import { fetchUserYield } from "@/services/defiService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const address = (searchParams.get("address") ?? "").trim();

  if (!address) {
    return NextResponse.json(
      { error: "Missing required query parameter: address", positions: [] },
      { status: 400 }
    );
  }

  try {
    const positions = await fetchUserYield(address);
    return NextResponse.json(
      { positions },
      {
        headers: {
          "Cache-Control": "private, max-age=30, stale-while-revalidate=60",
        },
      }
    );
  } catch (err) {
    console.warn("[/api/defi-positions] Unhandled error:", err);
    return NextResponse.json({ positions: [] }, { status: 200 });
  }
}
