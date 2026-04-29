"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { Search, Sparkles } from "lucide-react";

import type { UnifiedNftAsset } from "@/services/nftService";

type NftPortfolioGridProps = {
  assets: UnifiedNftAsset[];
  isLoading?: boolean;
  error?: string | null;
  currency?: string;
  fxRate?: number;
};

const PLACEHOLDER_IMAGE =
  "https://images.unsplash.com/photo-1639762681485-074b7f938ba0?auto=format&fit=crop&w=600&q=60";

function fmtUsd(value: number | null, currency: string): string {
  if (value == null || !Number.isFinite(value)) return "-";
  return value.toLocaleString("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  });
}

function toSafeImageUrl(url: string): string {
  if (!url) return PLACEHOLDER_IMAGE;
  if (url.startsWith("ipfs://")) {
    return `https://ipfs.io/ipfs/${url.replace("ipfs://", "").replace(/^ipfs\//, "")}`;
  }
  return url;
}

function NftCard({
  asset,
  currency,
  fxRate,
}: {
  asset: UnifiedNftAsset;
  currency: string;
  fxRate: number;
}) {
  const [imageSrc, setImageSrc] = useState(() => toSafeImageUrl(asset.imageUrl));
  return (
    <article className="rounded-xl border border-[#273248] bg-[#111a2b] overflow-hidden">
      <div className="relative h-44 w-full bg-[#0f1728]">
        <Image
          src={imageSrc}
          alt={asset.name}
          fill
          className="object-cover"
          onError={() => setImageSrc(PLACEHOLDER_IMAGE)}
          unoptimized
        />
      </div>
      <div className="space-y-1.5 p-3">
        <p className="text-xs text-[#8a9aaa] truncate">{asset.collectionName || "Unknown Collection"}</p>
        <p className="text-sm font-semibold text-white truncate">{asset.name || `#${asset.tokenId}`}</p>
        <div className="pt-2 text-xs">
          <p className="text-[#38e6b0]">Floor Price: {fmtUsd(asset.floorPriceUsd * fxRate, currency)}</p>
          <p className="text-[#8a9aaa]">Last Sale: {fmtUsd((asset.lastSaleUsd ?? 0) * fxRate, currency)}</p>
        </div>
      </div>
    </article>
  );
}

export function NftPortfolioGrid({
  assets,
  isLoading = false,
  error = null,
  currency = "USD",
  fxRate = 1,
}: NftPortfolioGridProps) {
  const [chainFilter, setChainFilter] = useState<string>("All chains");
  const [mode, setMode] = useState<"Assets" | "Wallets" | "All time">("Assets");
  const [sortBy, setSortBy] = useState<"Floor" | "Last sale">("Floor");
  const [searchQuery, setSearchQuery] = useState("");

  const safeAssets = useMemo(() => assets.filter((a) => a.contractAddress && a.tokenId), [assets]);
  const chainOptions = useMemo(() => ["All chains", ...Array.from(new Set(safeAssets.map((a) => a.chain.toUpperCase()))).sort()], [safeAssets]);

  const filteredAssets = useMemo(
    () => {
      const query = searchQuery.trim().toLowerCase();
      const list = safeAssets
        .filter((asset) => {
          if (chainFilter !== "All chains" && asset.chain.toUpperCase() !== chainFilter) return false;
          if (query) {
            const hay = `${asset.name} ${asset.collectionName} ${asset.contractAddress}`.toLowerCase();
            if (!hay.includes(query)) return false;
          }
          return true;
        })
        .sort((a, b) => {
          if (sortBy === "Floor") return (b.floorPriceUsd || 0) - (a.floorPriceUsd || 0);
          return (b.lastSaleUsd || 0) - (a.lastSaleUsd || 0);
        });
      return list;
    },
    [safeAssets, chainFilter, searchQuery, sortBy]
  );

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-[#273248] bg-[#121c2d] p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <p className="text-xs text-[#8a9aaa]">Assets / NFT</p>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#273248] bg-[#0f1728] p-1">
              {(["Assets", "Wallets", "All time"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setMode(tab)}
                  className={`h-7 rounded-md px-2.5 text-[11px] ${mode === tab ? "bg-[#1c3558] text-[#38e6b0]" : "text-[#9aabba]"}`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <select
              value={chainFilter}
              onChange={(e) => setChainFilter(e.target.value)}
              className="h-8 rounded-md border border-[#273248] bg-[#0f1728] px-2 text-[11px] text-[#c9d4df]"
            >
              {chainOptions.map((chain) => (
                <option key={chain} value={chain}>
                  {chain}
                </option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "Floor" | "Last sale")}
              className="h-8 rounded-md border border-[#273248] bg-[#0f1728] px-2 text-[11px] text-[#c9d4df]"
            >
              <option value="Floor">Sort by floor</option>
              <option value="Last sale">Sort by last sale</option>
            </select>
            <div className="flex h-8 items-center gap-1 rounded-md border border-[#273248] bg-[#0f1728] px-2">
              <Search className="h-3.5 w-3.5 text-[#8a9aaa]" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="w-24 bg-transparent text-[11px] text-[#d7deea] outline-none placeholder:text-[#6f7d96]"
              />
            </div>
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-[#5a3140] bg-[#2b1f28] px-4 py-3 text-sm text-[#f7a0ad]">{error}</div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {isLoading
          ? Array.from({ length: 8 }).map((_, i) => (
              <article key={`nft-skeleton-${i}`} className="rounded-xl border border-[#273248] bg-[#111a2b] overflow-hidden">
                <div className="h-44 w-full animate-pulse bg-[#1a2840]" />
                <div className="space-y-2 p-3">
                  <div className="h-3 w-24 animate-pulse rounded bg-[#1a2840]" />
                  <div className="h-4 w-36 animate-pulse rounded bg-[#1a2840]" />
                  <div className="h-3 w-28 animate-pulse rounded bg-[#1a2840]" />
                  <div className="h-3 w-24 animate-pulse rounded bg-[#1a2840]" />
                </div>
              </article>
            ))
          : filteredAssets.map((asset) => (
              <div key={`${asset.chain}-${asset.contractAddress}-${asset.tokenId}`} className="relative">
                <NftCard asset={asset} currency={currency} fxRate={fxRate} />
                <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md border border-[#2e3f4c] bg-[#0e171e]/90 px-2 py-1 text-[10px] text-[#9aabba]">
                  <Sparkles className="h-3 w-3" />
                  {asset.chain.toUpperCase()}
                </span>
                {asset.positionType === "staked" ? (
                  <span className="absolute right-2 top-2 rounded-md border border-[#2e3f4c] bg-[#0e171e]/90 px-2 py-1 text-[10px] text-[#f7d27a]">
                    STAKED (EST)
                  </span>
                ) : null}
              </div>
            ))}
      </div>

      {!isLoading && !error && filteredAssets.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#2f3b48] bg-[#0f1728] px-4 py-5 text-sm text-[#9aabba]">
          No NFTs found for the selected NFT filters.
        </div>
      ) : null}
    </section>
  );
}

