import type { Metadata } from "next";

import { MarketingPlaceholder } from "@/components/marketing/MarketingPlaceholder";
import { MarketingShell } from "@/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "Pricing — Dumore",
  description: "Simple pricing for Dumore.",
};

export default function MarketingPricingPage() {
  return (
    <MarketingShell>
      <MarketingPlaceholder
        title="Pricing"
        description="We are finalising plans for individuals and teams. Until then, you can use the dashboard preview at no cost."
      />
    </MarketingShell>
  );
}
