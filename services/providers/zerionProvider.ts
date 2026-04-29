import type { DeFiPosition, DeFiPositionAsset, IDeFiProvider } from "@/types/defi";

/**
 * Zerion v1 wallets/{address}/positions response (only the fields we read).
 * Full reference: https://developers.zerion.io/reference/listwalletpositions
 */
type ZerionPositionAttributes = {
  name?: string | null;
  position_type?: string | null;
  value?: number | null;
  price?: number | null;
  quantity?: {
    int?: string | null;
    decimals?: number | null;
    float?: number | null;
    numeric?: string | null;
  } | null;
  fungible_info?: {
    name?: string | null;
    symbol?: string | null;
    implementations?: Array<{ chain_id?: string | null }> | null;
  } | null;
  application_metadata?: {
    name?: string | null;
    url?: string | null;
  } | null;
  protocol?: string | null;
  group_id?: string | null;
};

type ZerionPosition = {
  id?: string;
  type?: string;
  attributes?: ZerionPositionAttributes;
  relationships?: {
    chain?: { data?: { id?: string | null } | null } | null;
  } | null;
};

type ZerionPositionsResponse = {
  data?: ZerionPosition[];
};

const ZERION_BASE_URL = "https://api.zerion.io/v1";

/** Position types we treat as "locked DeFi" (i.e. not a plain wallet balance). */
const LOCKED_POSITION_TYPES = new Set([
  "deposit",
  "loan",
  "locked",
  "staked",
  "reward",
  "investment",
  "liquidity",
  "farming",
  "vesting",
  "margin",
  "yield",
]);

/**
 * Adapter for the Zerion REST API.
 *
 * Auth: HTTP Basic — username = api key, password = empty string.
 * Rate limit: ~10 RPS on the free tier; on 429 we log a warning and
 * return [] so the dashboard keeps rendering.
 */
export class ZerionProvider implements IDeFiProvider {
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(apiKey?: string, baseUrl: string = ZERION_BASE_URL) {
    this.apiKey = (apiKey ?? process.env.ZERION_API_KEY ?? "").trim();
    this.baseUrl = baseUrl;
  }

  async getPositions(address: string): Promise<DeFiPosition[]> {
    const trimmed = address.trim();
    if (!trimmed) return [];

    if (!this.apiKey) {
      console.warn("[ZerionProvider] ZERION_API_KEY is not configured; returning empty positions.");
      return [];
    }

    const url =
      `${this.baseUrl}/wallets/${encodeURIComponent(trimmed)}/positions/` +
      `?currency=usd&filter[trash]=only_non_trash&filter[positions]=only_complex&page[size]=100`;

    const auth = Buffer.from(`${this.apiKey}:`).toString("base64");

    let res: Response;
    try {
      res = await fetch(url, {
        method: "GET",
        headers: {
          Authorization: `Basic ${auth}`,
          Accept: "application/json",
        },
        cache: "no-store",
      });
    } catch (err) {
      console.warn("[ZerionProvider] Network error fetching positions:", err);
      return [];
    }

    if (res.status === 429) {
      console.warn(
        `[ZerionProvider] Rate limit hit (429) for ${trimmed}. Returning empty positions.`
      );
      return [];
    }

    if (!res.ok) {
      console.warn(
        `[ZerionProvider] Upstream returned ${res.status} ${res.statusText} for ${trimmed}.`
      );
      return [];
    }

    let payload: ZerionPositionsResponse;
    try {
      payload = (await res.json()) as ZerionPositionsResponse;
    } catch (err) {
      console.warn("[ZerionProvider] Failed to parse JSON response:", err);
      return [];
    }

    const raw = Array.isArray(payload.data) ? payload.data : [];
    return mapZerionPositions(raw);
  }
}

/**
 * Group raw Zerion positions by `group_id` (multi-leg LPs share one) and
 * normalise each group into a single `DeFiPosition`.
 */
function mapZerionPositions(raw: ZerionPosition[]): DeFiPosition[] {
  const buckets = new Map<string, ZerionPosition[]>();

  for (const item of raw) {
    const attrs = item.attributes ?? {};
    const positionType = (attrs.position_type ?? "").toLowerCase();
    if (positionType === "wallet" || positionType === "") continue;
    if (!LOCKED_POSITION_TYPES.has(positionType)) continue;

    const groupId =
      attrs.group_id ||
      `${attrs.application_metadata?.name ?? "unknown"}:${positionType}:${item.id ?? Math.random()}`;
    const list = buckets.get(groupId) ?? [];
    list.push(item);
    buckets.set(groupId, list);
  }

  const positions: DeFiPosition[] = [];

  for (const group of buckets.values()) {
    const head = group[0];
    const headAttrs = head.attributes ?? {};

    const protocolName =
      headAttrs.application_metadata?.name?.trim() ||
      headAttrs.protocol?.trim() ||
      "Unknown protocol";

    const positionType = humanisePositionType(headAttrs.position_type);

    const underlyingAssets: DeFiPositionAsset[] = group.map((entry) => {
      const a = entry.attributes ?? {};
      const symbol =
        a.fungible_info?.symbol?.trim().toUpperCase() ||
        a.fungible_info?.name?.trim() ||
        "UNKNOWN";
      const amount = toFiniteNumber(a.quantity?.float ?? a.quantity?.numeric);
      const usdValue = toFiniteNumber(a.value);
      return { symbol, amount, usdValue };
    });

    const totalValueUsd = underlyingAssets.reduce((sum, leg) => sum + leg.usdValue, 0);
    if (totalValueUsd <= 0) continue;

    const chain = head.relationships?.chain?.data?.id ?? undefined;

    positions.push({
      protocolName,
      positionType,
      totalValueUsd,
      underlyingAssets,
      chain: chain ?? undefined,
    });
  }

  return positions.sort((a, b) => b.totalValueUsd - a.totalValueUsd);
}

function humanisePositionType(raw: string | null | undefined): string {
  const v = (raw ?? "").toLowerCase();
  switch (v) {
    case "deposit":
      return "Lending";
    case "loan":
      return "Borrow";
    case "staked":
      return "Staked";
    case "reward":
      return "Reward";
    case "investment":
      return "Investment";
    case "liquidity":
      return "Liquidity Pool";
    case "farming":
      return "Yield Farm";
    case "locked":
      return "Locked";
    case "vesting":
      return "Vesting";
    case "margin":
      return "Margin";
    case "yield":
      return "Yield";
    default:
      return v ? v.charAt(0).toUpperCase() + v.slice(1) : "Position";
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
