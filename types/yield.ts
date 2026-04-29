export type YieldRiskColor = "green" | "yellow" | "red";

export type YieldOpportunity = {
  project: string;
  symbol: string;
  chain: string;
  category: string;
  apy: number;
  tvlUsd: number;
  userExposureUsd: number;
  projectedDailyUsd: number;
  projectedWeeklyUsd: number;
  riskScore: number;
  riskColor: YieldRiskColor;
  deepLink: string;
};

export type YieldHoldingInput = {
  symbol: string;
  usdValue: number;
  chain?: string;
};
