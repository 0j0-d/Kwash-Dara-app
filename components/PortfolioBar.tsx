"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Circle, Pencil } from "lucide-react";

type PortfolioBarProps = {
  name: string;
  totalLabel: string;
  includeNftInTotal: boolean;
  nftTotalLabel?: string;
  nftTotalLoading?: boolean;
  defiTotalLabel?: string;
  defiTotalLoading?: boolean;
  onToggleIncludeNft: () => void;
  onManage: () => void;
};

export function PortfolioBar({
  name,
  totalLabel,
  includeNftInTotal,
  nftTotalLabel,
  nftTotalLoading = false,
  defiTotalLabel,
  defiTotalLoading = false,
  onToggleIncludeNft,
  onManage,
}: PortfolioBarProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handle = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", handle);
    return () => document.removeEventListener("click", handle);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[40px] w-full max-w-md items-center justify-between gap-2 rounded-xl border border-[#273248] bg-[#0f1728] px-3 py-1.5 text-left text-xs text-white hover:bg-[#17233a] sm:w-auto"
      >
        <span className="inline-flex min-w-0 flex-1 items-center gap-2 truncate font-medium">
          <Circle className="h-2.5 w-2.5 fill-[#38e6b0] text-[#38e6b0]" />
          {name}
        </span>
        <div className="shrink-0 text-right">
          <span className="block text-[11px] font-semibold text-[#8fa0b2]">{totalLabel}</span>
          <span className="block text-[9px] text-[#6e7e95]">
            {(() => {
              const parts = ["Tokens"];
              if (includeNftInTotal) parts.push(nftTotalLoading ? "NFTs (loading...)" : "NFTs");
              parts.push(defiTotalLoading ? "DeFi (loading...)" : "DeFi");
              return parts.join(" + ");
            })()}
          </span>
        </div>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[#9aabba] transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-2 rounded-xl border border-[#273248] bg-[#121c2d] py-1 shadow-xl sm:left-auto sm:right-0 sm:w-64">
          <button
            type="button"
            onClick={() => {
              onToggleIncludeNft();
              setOpen(false);
            }}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 px-4 text-left text-sm text-[#9aabba] hover:bg-[#1a2840] hover:text-white"
          >
            <span>{includeNftInTotal ? "Hide NFT value from total" : "Include NFT value in total"}</span>
            {nftTotalLoading ? (
              <span className="font-medium text-[#8a9aaa]">Loading...</span>
            ) : nftTotalLabel ? (
              <span className="font-medium text-[#38e6b0]">{nftTotalLabel}</span>
            ) : null}
          </button>
          <div className="flex min-h-[44px] w-full items-center justify-between gap-2 px-4 text-sm text-[#9aabba]">
            <span>DeFi locked (always included)</span>
            {defiTotalLoading ? (
              <span className="font-medium text-[#8a9aaa]">Loading...</span>
            ) : defiTotalLabel ? (
              <span className="font-medium text-[#38e6b0]">{defiTotalLabel}</span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => {
              onManage();
              setOpen(false);
            }}
            className="flex min-h-[44px] w-full items-center gap-2 px-4 text-left text-sm text-[#9aabba] hover:bg-[#1a2840] hover:text-white"
          >
            <Pencil className="h-4 w-4 shrink-0" />
            Manage wallets
          </button>
        </div>
      )}
    </div>
  );
}
