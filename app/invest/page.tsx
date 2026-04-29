import type { Metadata } from "next";

import { MarketingPlaceholder } from "@/components/marketing/MarketingPlaceholder";
import { MarketingShell } from "@/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "Invest — Dumore",
  description: "Pair self-custody with broker-led long-term investments.",
};

export default function MarketingInvestPage() {
  return (
    <MarketingShell>
      <MarketingPlaceholder
        title="Invest"
        description="Marketing detail for long-term investing is coming next. Launch the app to explore the dashboard, or return home for the full story."
      />
    </MarketingShell>
  );
}
