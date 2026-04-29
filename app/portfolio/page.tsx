import type { Metadata } from "next";

import { MarketingPortfolio } from "@/components/marketing/MarketingPortfolio";
import { MarketingShell } from "@/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "Portfolio — Dumore",
  description: "See every wallet, every chain. Aggregated tokens, NFTs, balances and history in one quiet place.",
};

export default function MarketingPortfolioPage() {
  return (
    <MarketingShell>
      <MarketingPortfolio />
    </MarketingShell>
  );
}
