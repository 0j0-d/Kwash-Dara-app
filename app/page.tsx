import type { Metadata } from "next";

import { MarketingHome } from "@/components/marketing/MarketingHome";
import { MarketingShell } from "@/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "Dumore — Oversee your assets and finance in one place",
  description:
    "Dumore aggregates every chain, surfaces yield opportunities, unlocks liquidity from your assets, and helps you invest long-term.",
};

export default function MarketingLandingPage() {
  return (
    <MarketingShell>
      <MarketingHome />
    </MarketingShell>
  );
}
