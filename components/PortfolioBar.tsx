"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Pencil } from "lucide-react";

type PortfolioBarProps = {
  name: string;
  totalLabel: string;
  includeNftInTotal: boolean;
  nftTotalLabel?: string;
  nftTotalLoading?: boolean;
  onToggleIncludeNft: () => void;
  onManage: () => void;
};

export function PortfolioBar({
  name,
  totalLabel,
  includeNftInTotal,
  nftTotalLabel,
  nftTotalLoading = false,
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
        className="flex min-h-[44px] w-full max-w-md items-center justify-between gap-3 rounded-lg border border-[#262e35] bg-[#0f171e] px-4 py-2 text-left text-sm text-white hover:bg-[#1a242d] sm:w-auto"
      >
        <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
        <div className="shrink-0 text-right">
          <span className="block font-semibold text-[#24e394]">{totalLabel}</span>
          <span className="block text-[10px] text-[#8a9aaa]">
            {includeNftInTotal ? (nftTotalLoading ? "Tokens + NFTs (loading...)" : "Tokens + NFTs") : "Tokens only"}
          </span>
        </div>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[#9aabba] transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-2 rounded-lg border border-[#262e35] bg-[#151d24] py-1 shadow-xl sm:left-auto sm:right-0 sm:w-64">
          <button
            type="button"
            onClick={() => {
              onToggleIncludeNft();
              setOpen(false);
            }}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 px-4 text-left text-sm text-[#9aabba] hover:bg-[#1a242d] hover:text-white"
          >
            <span>{includeNftInTotal ? "Hide NFT value from total" : "Include NFT value in total"}</span>
            {nftTotalLoading ? (
              <span className="font-medium text-[#8a9aaa]">Loading...</span>
            ) : nftTotalLabel ? (
              <span className="font-medium text-[#24e394]">{nftTotalLabel}</span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => {
              onManage();
              setOpen(false);
            }}
            className="flex min-h-[44px] w-full items-center gap-2 px-4 text-left text-sm text-[#9aabba] hover:bg-[#1a242d] hover:text-white"
          >
            <Pencil className="h-4 w-4 shrink-0" />
            Manage wallets
          </button>
        </div>
      )}
    </div>
  );
}
