/** PnL time-range helpers shared by API and PnL UI. */

export type PnlRangeQuery = "7D" | "30D" | "90D" | "180D" | "1Y" | "All";

export function parsePnlRangeParam(param: string | null): PnlRangeQuery {
  const u = (param || "All").trim();
  const upper = u.toUpperCase();
  if (upper === "7D" || u === "7") return "7D";
  if (upper === "30D" || u === "30") return "30D";
  if (upper === "90D" || u === "90") return "90D";
  if (upper === "180D" || u === "180") return "180D";
  if (upper === "1Y" || upper === "365D" || u === "365" || u === "1") return "1Y";
  if (upper === "ALL") return "All";
  return "All";
}

export function daysForPnlRange(r: PnlRangeQuery): number | null {
  switch (r) {
    case "7D":
      return 7;
    case "30D":
      return 30;
    case "90D":
      return 90;
    case "180D":
      return 180;
    case "1Y":
      return 365;
    case "All":
      return null;
    default:
      return null;
  }
}

/**
 * Forward % over `days` by compounding the latest 24h return (same model as unrealized projection).
 * `days === null` (All) → no synthetic forward move (0%).
 */
export function estimateForwardPercentFrom24h(change24h: number, days: number | null): number {
  if (days === null || days <= 0) return 0;
  const daily = change24h / 100;
  if (!Number.isFinite(daily)) return 0;
  const projected = (1 + daily) ** days - 1;
  const bounded = Math.max(-0.999, Math.min(projected, 10));
  return bounded * 100;
}

/** Rough USD value at period start implied by the forward % model (fallback when no historical price). */
export function estimatePastValueUsdFrom24h(currentValueUsd: number, change24h: number, days: number): number {
  const fwd = estimateForwardPercentFrom24h(change24h, days) / 100;
  if (!Number.isFinite(fwd) || fwd <= -0.999) return 0;
  return Math.max(0, currentValueUsd / (1 + fwd));
}
