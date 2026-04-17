import { ArrowDownRight, ArrowUpRight, Wallet } from "lucide-react";

import type { KpiMetric } from "@/services/portfolioService";

type KpiCardsProps = {
  items: KpiMetric[];
  isLoading?: boolean;
};

export function KpiCards({ items, isLoading = false }: KpiCardsProps) {
  if (isLoading) {
    return (
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <article
            key={`kpi-skeleton-${index}`}
            className="bg-[#151d24] border border-[#262e35] rounded-lg p-5 flex flex-col gap-3 animate-pulse"
          >
            <div className="h-3 w-24 rounded bg-gray-800" />
            <div className="h-7 w-28 rounded bg-gray-800" />
            <div className="h-4 w-20 rounded bg-gray-800" />
          </article>
        ))}
      </section>
    );
  }

  return (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item) => {
        const isUp = item.trend === "up";
        const isDown = item.trend === "down";
        return (
          <article
            key={item.label}
            className="bg-[#151d24] border border-[#262e35] rounded-lg p-5 flex flex-col gap-2"
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs uppercase tracking-[0.16em] text-[#8fa0b2]">
                {item.label}
              </p>
              <Wallet className="h-4 w-4 text-[#8fa0b2]" />
            </div>
            <p className="text-xl font-semibold text-white">{item.value}</p>
            <p
              className={`mt-2 flex items-center gap-1 text-sm ${
                isUp
                  ? "text-[#24e394]"
                  : isDown
                    ? "text-[#f16e7f]"
                    : "text-[#8fa0b2]"
              }`}
            >
              {isUp && <ArrowUpRight className="h-4 w-4" />}
              {isDown && <ArrowDownRight className="h-4 w-4" />}
              <span>{item.delta}</span>
            </p>
          </article>
        );
      })}
    </section>
  );
}
