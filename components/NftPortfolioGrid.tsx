"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";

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
    <article className="rounded-xl border border-[#262e35] bg-[#111920] overflow-hidden">
      <div className="relative h-44 w-full bg-[#0f171e]">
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
          <p className="text-[#24e394]">Floor Price: {fmtUsd(asset.floorPriceUsd * fxRate, currency)}</p>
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
  const [chainFilter, setChainFilter] = useState<string>("All");
  const [collectionFilter, setCollectionFilter] = useState<string>("All");
  const [positionFilter, setPositionFilter] = useState<"All" | "Wallet" | "Staked">("All");
  const [mode, setMode] = useState<"Floor" | "Last Sale" | "Combined" | "All">("All");

  const safeAssets = useMemo(() => assets.filter((a) => a.contractAddress && a.tokenId), [assets]);
  const chainOptions = useMemo(
    () => ["All", ...Array.from(new Set(safeAssets.map((a) => a.chain.toUpperCase()))).sort()],
    [safeAssets]
  );
  const collectionOptions = useMemo(
    () => ["All", ...Array.from(new Set(safeAssets.map((a) => a.collectionName || "Unknown Collection"))).sort()],
    [safeAssets]
  );

  const filteredAssets = useMemo(
    () =>
      safeAssets.filter((asset) => {
        if (chainFilter !== "All" && asset.chain.toUpperCase() !== chainFilter) return false;
        if (collectionFilter !== "All" && (asset.collectionName || "Unknown Collection") !== collectionFilter) return false;
        if (positionFilter !== "All") {
          const normalizedPosition = asset.positionType === "staked" ? "Staked" : "Wallet";
          if (normalizedPosition !== positionFilter) return false;
        }
        if (mode === "Floor") return asset.floorPriceUsd > 0;
        if (mode === "Last Sale") return (asset.lastSaleUsd ?? 0) > 0;
        if (mode === "Combined") return asset.floorPriceUsd > 0 || (asset.lastSaleUsd ?? 0) > 0;
        return true;
      }),
    [safeAssets, chainFilter, collectionFilter, positionFilter, mode]
  );

  const floorTotal = filteredAssets.reduce((sum, asset) => sum + Math.max(0, asset.floorPriceUsd || 0), 0) * fxRate;
  const lastSaleTotal = filteredAssets.reduce((sum, asset) => sum + Math.max(0, asset.lastSaleUsd || 0), 0) * fxRate;
  const pricedCount = filteredAssets.filter((asset) => asset.floorPriceUsd > 0).length;
  const lastSaleCount = filteredAssets.filter((asset) => (asset.lastSaleUsd ?? 0) > 0).length;
  const avgLastSale = lastSaleCount > 0 ? lastSaleTotal / lastSaleCount : 0;

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-[#262e35] bg-[#151d24] p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={collectionFilter}
              onChange={(e) => setCollectionFilter(e.target.value)}
              className="h-11 min-h-[44px] rounded-lg border border-[#262e35] bg-[#0f171e] px-3 text-xs text-[#c9d4df] sm:text-sm"
            >
              {collectionOptions.map((collection) => (
                <option key={collection} value={collection}>
                  Collection | {collection}
                </option>
              ))}
            </select>
            <select
              value={chainFilter}
              onChange={(e) => setChainFilter(e.target.value)}
              className="h-11 min-h-[44px] rounded-lg border border-[#262e35] bg-[#0f171e] px-3 text-xs text-[#c9d4df] sm:text-sm"
            >
              {chainOptions.map((chain) => (
                <option key={chain} value={chain}>
                  Chain | {chain}
                </option>
              ))}
            </select>
            <select
              value={positionFilter}
              onChange={(e) => setPositionFilter(e.target.value as "All" | "Wallet" | "Staked")}
              className="h-11 min-h-[44px] rounded-lg border border-[#262e35] bg-[#0f171e] px-3 text-xs text-[#c9d4df] sm:text-sm"
            >
              {(["All", "Wallet", "Staked"] as const).map((position) => (
                <option key={position} value={position}>
                  Position | {position}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(["Floor", "Last Sale", "Combined", "All"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`h-11 min-h-[44px] rounded-lg border px-3 text-xs sm:text-sm ${
                  mode === m
                    ? "border-[#24e394] bg-[#113528] text-[#24e394]"
                    : "border-[#262e35] bg-[#0f171e] text-[#9aabba]"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-2 text-xs text-[#8a9aaa]">Financial NFT view with floor and last-sale valuation focus.</p>
      </div>

      {error ? (
        <div className="rounded-lg border border-[#4f2d34] bg-[#2a1d22] px-4 py-3 text-sm text-[#f7a0ad]">{error}</div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#262e35] bg-gradient-to-b from-[#18242f] to-[#151d24] p-4">
          <p className="text-xs text-[#8a9aaa]">Visible NFTs</p>
          <p className="mt-1 text-2xl font-semibold text-white">{filteredAssets.length}</p>
          <p className="text-xs text-[#8a9aaa]">assets displayed</p>
        </div>
        <div className="rounded-xl border border-[#262e35] bg-gradient-to-b from-[#18242f] to-[#151d24] p-4">
          <p className="text-xs text-[#8a9aaa]">Floor Total</p>
          <p className="mt-1 text-2xl font-semibold text-[#24e394]">{fmtUsd(floorTotal, currency)}</p>
          <p className="text-xs text-[#8a9aaa]">{pricedCount} with floor data</p>
        </div>
        <div className="rounded-xl border border-[#262e35] bg-gradient-to-b from-[#18242f] to-[#151d24] p-4">
          <p className="text-xs text-[#8a9aaa]">Last Sale Total</p>
          <p className="mt-1 text-2xl font-semibold text-white">{fmtUsd(lastSaleTotal, currency)}</p>
          <p className="text-xs text-[#8a9aaa]">top-transfer valuation</p>
        </div>
        <div className="rounded-xl border border-[#262e35] bg-gradient-to-b from-[#18242f] to-[#151d24] p-4">
          <p className="text-xs text-[#8a9aaa]">Avg Last Sale</p>
          <p className="mt-1 text-2xl font-semibold text-white">{fmtUsd(avgLastSale, currency)}</p>
          <p className="text-xs text-[#8a9aaa]">{lastSaleCount} priced sales</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {isLoading
          ? Array.from({ length: 8 }).map((_, i) => (
              <article key={`nft-skeleton-${i}`} className="rounded-xl border border-[#262e35] bg-[#111920] overflow-hidden">
                <div className="h-44 w-full animate-pulse bg-[#1a242d]" />
                <div className="space-y-2 p-3">
                  <div className="h-3 w-24 animate-pulse rounded bg-[#1a242d]" />
                  <div className="h-4 w-36 animate-pulse rounded bg-[#1a242d]" />
                  <div className="h-3 w-28 animate-pulse rounded bg-[#1a242d]" />
                  <div className="h-3 w-24 animate-pulse rounded bg-[#1a242d]" />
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
        <div className="rounded-lg border border-dashed border-[#2f3b48] bg-[#0f171e] px-4 py-5 text-sm text-[#9aabba]">
          No NFTs found for the selected NFT filters.
        </div>
      ) : null}
    </section>
  );
}
