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
            className="rounded-2xl border border-[#273248] bg-[#121c2d] p-5 flex flex-col gap-3 animate-pulse"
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
    <section className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {items.map((item) => {
        const isUp = item.trend === "up";
        const isDown = item.trend === "down";
        return (
          <article
            key={item.label}
            className="rounded-2xl border border-[#273248] bg-[#0f1728] p-3.5 flex flex-col gap-1.5"
          >
            <div className="mb-1 flex items-center justify-between">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#8fa0b2]">
                {item.label}
              </p>
              <Wallet className="h-3.5 w-3.5 text-[#a4b2c5]" />
            </div>
            <p className="text-[40px] leading-[1] font-semibold text-white">{item.value}</p>
            <p
              className={`mt-0.5 flex items-center gap-1 text-[11px] ${
                isUp
                  ? "text-[#38e6b0]"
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
