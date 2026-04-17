/** API contract for GET /api/tax-report */

export type TaxableEventRow = {
  id: string;
  date: string | null;
  asset: string;
  type: string;
  costBasisUsd: number | null;
  sellPriceUsd: number | null;
  netPnlUsd: number | null;
};

export type TaxReportResponse = {
  taxYear: number;
  chain: string;
  /** Sum of positive realized PnL components (USD), YTD where data supports it */
  totalRealizedGainsUsd: number;
  /** Sum of absolute negative realized PnL (USD) */
  totalRealizedLossesUsd: number;
  /** Net realized PnL (gains - losses) when derivable */
  netRealizedPnlUsd: number | null;
  estimatedTaxLiabilityUsd: number;
  capitalGainsRate: number;
  events: TaxableEventRow[];
  source: "moralis" | "fallback";
  loadError: string | null;
  message?: string;
};
