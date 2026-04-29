"use client";

import { Layers, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { fetchUserYield } from "@/services/defiService";
import type { DeFiPosition } from "@/types/defi";

type DeFiPositionsProps = {
  /** Wallet address to fetch positions for. Ignored if `positions` is provided. */
  address?: string;
  /** Pre-loaded positions (controlled mode). When set, no internal fetch happens. */
  positions?: DeFiPosition[];
  /** Whether the parent is currently fetching positions (controlled mode). */
  loading?: boolean;
  /** Error message to render in the empty state (controlled mode). */
  error?: string | null;
  /** Optional override of the panel title. */
  title?: string;
  /** Optional override of the panel subtitle. */
  subtitle?: string;
  /**
   * Per-chain scan stats supplied by the dashboard. When provided, the
   * empty state is rewritten to call out which chains were scanned —
   * "we checked 2 Solana wallets and 1 Ethereum wallet, found nothing
   * on Solana and 2 EVM positions" — instead of the generic placeholder.
   */
  scanSummary?: {
    evm: number;
    solana: number;
    bitcoin: number;
    unsupported: number;
  };
  /**
   * ISO 4217 code from Settings → Valuation Currency (USD, NOK, EUR, …).
   * All position values are stored upstream as USD; this component multiplies
   * by `fxRate` and formats with `currency` so the table matches the rest of
   * the dashboard. Defaults to "USD" / 1 for backwards compatibility.
   */
  currency?: string;
  /** Multiplier to apply to USD values (e.g. 10.5 for USD→NOK). */
  fxRate?: number;
};

const SKELETON_ROWS = 5;

function formatMoney(usd: number, currency: string, fxRate: number): string {
  const value = (Number.isFinite(usd) ? usd : 0) * (Number.isFinite(fxRate) && fxRate > 0 ? fxRate : 1);
  // Some currencies (e.g. JPY) have no minor units. We let `Intl` decide
  // which currency code is valid; if it isn't, we fall back to USD so the
  // app never crashes on an unknown 3-letter code from Settings.
  try {
    return value.toLocaleString("en-US", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: value >= 1000 ? 0 : 2,
    });
  } catch {
    return value.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: value >= 1000 ? 0 : 2,
    });
  }
}

function formatAmount(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "—";
  if (value >= 1) return value.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return value.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

export function DeFiPositions({
  address,
  positions: controlledPositions,
  loading: controlledLoading,
  error: controlledError,
  title = "DeFi Positions",
  subtitle = "Locked yield, liquidity, staking and lending across all connected chains.",
  scanSummary,
  currency = "USD",
  fxRate = 1,
}: DeFiPositionsProps) {
  const isControlled = controlledPositions !== undefined;

  const [internalPositions, setInternalPositions] = useState<DeFiPosition[]>([]);
  const [internalLoading, setInternalLoading] = useState<boolean>(false);
  const [internalError, setInternalError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const reqIdRef = useRef(0);
  const trimmedAddress = (address ?? "").trim();

  // Effect only runs when there's actually work to do; state for the
  // empty-address case is derived during render below so we don't trigger
  // a synchronous setState inside the effect (react-hooks/set-state-in-effect).
  // All state updates are pushed into the async IIFE / promise callbacks so
  // none of them run during the synchronous effect body.
  useEffect(() => {
    if (isControlled || !trimmedAddress) return;

    const reqId = ++reqIdRef.current;
    let cancelled = false;

    void (async () => {
      setInternalLoading(true);
      setInternalError(null);
      try {
        const data = await fetchUserYield(trimmedAddress);
        if (cancelled || reqId !== reqIdRef.current) return;
        setInternalPositions(data);
        setInternalLoading(false);
      } catch (err) {
        if (cancelled || reqId !== reqIdRef.current) return;
        console.warn("[DeFiPositions] fetchUserYield failed:", err);
        setInternalPositions([]);
        setInternalError("Unable to load DeFi positions right now.");
        setInternalLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [trimmedAddress, isControlled]);

  const positions = useMemo<DeFiPosition[]>(() => {
    if (isControlled) return controlledPositions ?? [];
    if (!trimmedAddress) return [];
    return internalPositions;
  }, [isControlled, controlledPositions, trimmedAddress, internalPositions]);
  const loading = isControlled
    ? Boolean(controlledLoading)
    : trimmedAddress
      ? internalLoading
      : false;
  const error = isControlled ? (controlledError ?? null) : trimmedAddress ? internalError : null;

  const totalUsd = useMemo(
    () => positions.reduce((sum, p) => sum + p.totalValueUsd, 0),
    [positions]
  );

  const protocolCount = useMemo(
    () => new Set(positions.map((p) => p.protocolName.toLowerCase())).size,
    [positions]
  );

  const toggleRow = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-[#273248] bg-[#121c2d]">
        <header className="flex flex-col gap-3 border-b border-[#1f2a3d] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#273248] bg-[#0f1728]">
              <Layers className="h-5 w-5 text-[#38e6b0]" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">{title}</h2>
              <p className="text-xs text-[#8fa0b2]">{subtitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-[#273248] bg-[#0f1728] px-3 py-2">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#8fa0b2]">Total locked</p>
              <p className="text-lg font-semibold text-white">{formatMoney(totalUsd, currency, fxRate)}</p>
            </div>
            <div className="rounded-xl border border-[#273248] bg-[#0f1728] px-3 py-2">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#8fa0b2]">Protocols</p>
              <p className="text-lg font-semibold text-white">{protocolCount}</p>
            </div>
          </div>
        </header>

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-[0.14em] text-[#8fa0b2]">
                <th className="px-4 py-3 sm:px-5">Protocol</th>
                <th className="px-4 py-3 sm:px-5">Position type</th>
                <th className="px-4 py-3 text-right sm:px-5">Total value</th>
                <th className="px-4 py-3 text-right sm:px-5">Underlying</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f2a3d]">
              {loading ? (
                <SkeletonRows />
              ) : positions.length === 0 ? (
                <EmptyRow
                  message={error ?? buildEmptyMessage(scanSummary)}
                />
              ) : (
                positions.map((position, index) => {
                  const key = `${position.protocolName}:${position.positionType}:${index}`;
                  const isOpen = expanded.has(key);
                  return (
                    <PositionRow
                      key={key}
                      rowKey={key}
                      position={position}
                      isOpen={isOpen}
                      onToggle={toggleRow}
                      currency={currency}
                      fxRate={fxRate}
                    />
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading ? (
          <footer className="flex items-center gap-2 border-t border-[#1f2a3d] px-4 py-3 text-xs text-[#8fa0b2] sm:px-5">
            <Sparkles className="h-3.5 w-3.5 text-[#38e6b0]" />
            <span>{buildFooterMessage(positions.length, scanSummary)}</span>
          </footer>
        ) : null}
      </div>
    </section>
  );
}

function PositionRow({
  rowKey,
  position,
  isOpen,
  onToggle,
  currency,
  fxRate,
}: {
  rowKey: string;
  position: DeFiPosition;
  isOpen: boolean;
  onToggle: (key: string) => void;
  currency: string;
  fxRate: number;
}) {
  const valueLabel = `Value (${currency || "USD"})`;
  return (
    <>
      <tr
        className="cursor-pointer text-[#c9d4df] transition-colors hover:bg-[#0f1728]"
        onClick={() => onToggle(rowKey)}
      >
        <td className="px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[#273248] bg-[#0f1728] text-[10px] font-semibold uppercase text-[#9aabba]">
              {position.protocolName.slice(0, 2)}
            </div>
            <div>
              <p className="text-sm font-medium text-white">{position.protocolName}</p>
              {position.chain ? (
                <p className="text-[11px] text-[#8fa0b2] capitalize">{position.chain}</p>
              ) : null}
            </div>
          </div>
        </td>
        <td className="px-4 py-3 sm:px-5">
          <span className="rounded-full border border-[#273248] bg-[#0f1728] px-2.5 py-1 text-[11px] font-medium text-[#9aabba]">
            {position.positionType}
          </span>
        </td>
        <td className="px-4 py-3 text-right text-sm font-semibold text-white sm:px-5">
          {formatMoney(position.totalValueUsd, currency, fxRate)}
        </td>
        <td className="px-4 py-3 text-right text-xs text-[#9aabba] sm:px-5">
          {position.underlyingAssets.length}{" "}
          {position.underlyingAssets.length === 1 ? "asset" : "assets"}
        </td>
      </tr>
      {isOpen && position.underlyingAssets.length > 0 ? (
        <tr className="bg-[#0d1525]">
          <td colSpan={4} className="px-4 py-3 sm:px-5">
            <div className="overflow-hidden rounded-lg border border-[#1f2a3d]">
              <table className="min-w-full text-xs">
                <thead>
                  <tr className="bg-[#0f1728] text-left text-[10px] uppercase tracking-[0.14em] text-[#8fa0b2]">
                    <th className="px-3 py-2">Symbol</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2 text-right">{valueLabel}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f2a3d]">
                  {position.underlyingAssets.map((asset, idx) => (
                    <tr key={`${rowKey}-asset-${idx}`} className="text-[#c9d4df]">
                      <td className="px-3 py-2 font-medium text-white">{asset.symbol}</td>
                      <td className="px-3 py-2 text-right">{formatAmount(asset.amount)}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(asset.usdValue, currency, fxRate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: SKELETON_ROWS }).map((_, idx) => (
        <tr key={`defi-skeleton-${idx}`} className="animate-pulse">
          <td className="px-4 py-4 sm:px-5">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-[#1f2a3d]" />
              <div className="space-y-2">
                <div className="h-3 w-28 rounded bg-[#1f2a3d]" />
                <div className="h-2 w-16 rounded bg-[#1a2436]" />
              </div>
            </div>
          </td>
          <td className="px-4 py-4 sm:px-5">
            <div className="h-5 w-24 rounded-full bg-[#1f2a3d]" />
          </td>
          <td className="px-4 py-4 text-right sm:px-5">
            <div className="ml-auto h-4 w-20 rounded bg-[#1f2a3d]" />
          </td>
          <td className="px-4 py-4 text-right sm:px-5">
            <div className="ml-auto h-3 w-14 rounded bg-[#1f2a3d]" />
          </td>
        </tr>
      ))}
    </>
  );
}

function EmptyRow({ message }: { message: string }) {
  return (
    <tr>
      <td colSpan={4} className="px-4 py-10 text-center text-sm text-[#8fa0b2] sm:px-5">
        {message}
      </td>
    </tr>
  );
}

function pluralWallets(n: number): string {
  return `${n} ${n === 1 ? "wallet" : "wallets"}`;
}

/**
 * Builds an honest empty-state explaining what we actually scanned, e.g.
 *   "Scanned 2 Solana wallets and 1 Ethereum wallet — no LSTs, native
 *    stake accounts, or DeFi positions detected. (1 Bitcoin wallet
 *    skipped — no Bitcoin DeFi provider yet.)"
 */
function buildEmptyMessage(
  scanSummary?: DeFiPositionsProps["scanSummary"]
): string {
  if (!scanSummary) return "No locked DeFi positions detected for this wallet.";
  const { evm, solana, bitcoin, unsupported } = scanSummary;
  const scanned: string[] = [];
  if (solana > 0) scanned.push(`${pluralWallets(solana)} on Solana`);
  if (evm > 0) scanned.push(`${pluralWallets(evm)} on EVM chains`);
  const skipped: string[] = [];
  if (bitcoin > 0) {
    skipped.push(
      `${pluralWallets(bitcoin)} on Bitcoin skipped — no Bitcoin DeFi provider yet`
    );
  }
  if (unsupported > 0) {
    skipped.push(
      `${pluralWallets(unsupported)} on an unsupported chain skipped`
    );
  }

  if (scanned.length === 0 && skipped.length === 0) {
    return "No wallets connected — add a wallet to scan for DeFi positions.";
  }
  if (scanned.length === 0) {
    return `${skipped.join(" · ")}.`;
  }

  const head = `Scanned ${scanned.join(" and ")} — found no LSTs, native stake accounts, or recognised DeFi positions.`;
  return skipped.length === 0 ? head : `${head} (${skipped.join("; ")}.)`;
}

/**
 * Footer message shown under the table — gives a one-liner about what
 * was scanned even when positions exist (so users see Bitcoin/unsupported
 * wallets were intentionally skipped).
 */
function buildFooterMessage(
  positionCount: number,
  scanSummary?: DeFiPositionsProps["scanSummary"]
): string {
  const positionsText =
    positionCount === 0
      ? "No positions returned"
      : `Showing ${positionCount} ${positionCount === 1 ? "position" : "positions"}`;

  if (!scanSummary) {
    return positionCount === 0 ? positionsText : `${positionsText} from the active provider.`;
  }

  const parts: string[] = [];
  if (scanSummary.solana > 0) parts.push(`${pluralWallets(scanSummary.solana)} Solana`);
  if (scanSummary.evm > 0) parts.push(`${pluralWallets(scanSummary.evm)} EVM`);
  const skipped: string[] = [];
  if (scanSummary.bitcoin > 0) skipped.push(`${pluralWallets(scanSummary.bitcoin)} BTC`);
  if (scanSummary.unsupported > 0) skipped.push(`${pluralWallets(scanSummary.unsupported)} other`);

  const scope = parts.length > 0 ? ` across ${parts.join(" + ")}` : "";
  const skip = skipped.length > 0 ? ` · skipped ${skipped.join(", ")}` : "";
  return `${positionsText}${scope}${skip}.`;
}
