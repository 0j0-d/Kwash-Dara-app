import type { Metadata } from "next";

import { MarketingPlaceholder } from "@/components/marketing/MarketingPlaceholder";
import { MarketingShell } from "@/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "About — Dumore",
  description: "About Dumore — one calm place for your whole crypto life.",
};

export default function MarketingAboutPage() {
  return (
    <MarketingShell>
      <div id="contact">
        <MarketingPlaceholder
          title="About & contact"
          description="Dumore is built for traders who want clarity, not chaos. For partnerships or press, reach out via your usual channels — a dedicated contact form will land here soon."
        />
      </div>
    </MarketingShell>
  );
}
