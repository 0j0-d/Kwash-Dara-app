import type { Metadata } from "next";

import { MarketingPlaceholder } from "@/components/marketing/MarketingPlaceholder";
import { MarketingShell } from "@/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "Fractionalise — Dumore",
  description: "Unlock liquidity from your assets via on-chain fractional ownership.",
};

export default function MarketingFractionalisePage() {
  return (
    <MarketingShell>
      <MarketingPlaceholder
        title="Fractionalise"
        description="Marketing detail for fractionalisation is coming next. Launch the app to explore the dashboard, or return home for the full story."
      />
    </MarketingShell>
  );
}
