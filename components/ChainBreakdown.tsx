import type { ChainAllocation } from "@/lib/mockData";

type ChainBreakdownProps = {
  chains: ChainAllocation[];
};

function usdFormat(value: number) {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  });
}

export function ChainBreakdown({ chains }: ChainBreakdownProps) {
  const gradientStops = chains
    .map((chain, index) => {
      const previousShare = chains
        .slice(0, index)
        .reduce((sum, entry) => sum + entry.share, 0);
      const endShare = previousShare + chain.share;
      return `${chain.color} ${previousShare}% ${endShare}%`;
    })
    .join(", ");

  return (
    <section className="nansen-card rounded-xl p-4">
      <h2 className="text-sm font-semibold text-white sm:text-base">Chain Allocation</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-[140px_minmax(0,1fr)]">
        <div className="mx-auto flex h-36 w-36 items-center justify-center rounded-full border border-nansen-border">
          <div
            className="relative h-28 w-28 rounded-full"
            style={{
              background: `conic-gradient(${gradientStops})`,
            }}
          >
            <div className="absolute inset-4 flex items-center justify-center rounded-full bg-nansen-panel text-center">
              <p className="text-[11px] text-nansen-muted">
                $128.7K
                <br />
                Total
              </p>
            </div>
          </div>
        </div>
        <ul className="space-y-2">
          {chains.map((chain) => (
            <li key={chain.chain} className="flex items-center justify-between text-xs sm:text-sm">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: chain.color }}
                />
                <span className="text-white">{chain.chain}</span>
              </div>
              <div className="text-right">
                <p className="font-medium text-white">{chain.share.toFixed(1)}%</p>
                <p className="text-[11px] text-nansen-muted">{usdFormat(chain.valueUsd)}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
