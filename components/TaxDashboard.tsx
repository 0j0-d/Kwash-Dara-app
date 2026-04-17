"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Calculator, TrendingDown, TrendingUp } from "lucide-react";

import type { TaxReportResponse } from "@/lib/taxReportTypes";
import type { AppSettings } from "@/lib/settingsStorage";

type TaxDashboardProps = {
  addresses: string[];
  walletFilter: "all" | string;
  settings: AppSettings;
  taxYear?: number;
};

function usd(value: number | null | undefined, currency = "USD"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  });
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "—";
  return new Date(t).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function TaxDashboard({ addresses, walletFilter, settings, taxYear }: TaxDashboardProps) {
  const [data, setData] = useState<TaxReportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scopeAddresses = walletFilter === "all" ? addresses : addresses.filter((a) => a === walletFilter);

  const load = useCallback(async () => {
    if (scopeAddresses.length === 0) {
      setData(null);
      setError("Add an EVM (0x…) wallet to load tax estimates.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("addresses", scopeAddresses.join(","));
      if (taxYear != null) params.set("year", String(taxYear));
      params.set("homeCountry", settings.homeCountry);
      params.set("baseCurrency", settings.baseCurrency);
      params.set("taxYearStartDay", String(settings.taxYearStartDay));
      params.set("taxYearStartMonth", settings.taxYearStartMonth);
      params.set("costBasisMethod", settings.costBasisMethod);
      params.set("walletBasedCostTracking", settings.walletBasedCostTracking ? "1" : "0");
      params.set("realizeCryptoToCrypto", settings.realizeCryptoToCrypto ? "1" : "0");
      params.set("realizeLiquidityTransactions", settings.realizeLiquidityTransactions ? "1" : "0");
      params.set("realizeTransferFees", settings.realizeTransferFees ? "1" : "0");
      params.set("treatTransferFeesAsDeductible", settings.treatTransferFeesAsDeductible ? "1" : "0");
      params.set("treatOtherGainsAsCapitalGains", settings.treatOtherGainsAsCapitalGains ? "1" : "0");
      params.set("treatCashbacksAsZeroCostDeposits", settings.treatCashbacksAsZeroCostDeposits ? "1" : "0");
      params.set("treatAirdropsAsIncome", settings.treatAirdropsAsIncome ? "1" : "0");
      params.set("treatForksAsIncome", settings.treatForksAsIncome ? "1" : "0");
      params.set("treatMiningAsIncome", settings.treatMiningAsIncome ? "1" : "0");
      params.set("treatRewardsAsIncome", settings.treatRewardsAsIncome ? "1" : "0");
      const res = await fetch(`/api/tax-report?${params.toString()}`, { cache: "no-store" });
      const json = (await res.json()) as TaxReportResponse;
      if (!res.ok) {
        setError(json.loadError ?? `Request failed (${res.status}).`);
        setData(null);
        return;
      }
      setData(json);
      if (json.loadError) setError(json.loadError);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load tax report.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [scopeAddresses, taxYear, settings]);

  useEffect(() => {
    void load();
  }, [load]);

  const net =
    data?.netRealizedPnlUsd ??
    (data ? data.totalRealizedGainsUsd - data.totalRealizedLossesUsd : null);

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#8fa0b2]">Moralis Wallet API · Ethereum</p>
          <h2 className="mt-1 text-lg font-semibold text-white sm:text-xl">Tax &amp; PnL</h2>
          <p className="mt-1 text-xs text-[#8a9aaa]">
            Tax year starting {settings.taxYearStartDay} {settings.taxYearStartMonth} ({data?.taxYear ?? taxYear ?? new Date().getFullYear()}) · Realized gains/losses
            (swap-based PnL). Not tax advice.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex h-11 min-h-[44px] items-center justify-center rounded-lg border border-[#262e35] bg-[#0f171e] px-4 text-sm text-[#24e394] hover:bg-[#1a242d]"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-[#4f3d2d] bg-[#2a2218] px-4 py-3 text-sm text-[#f0d4a8]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={`tax-sk-${i}`}
              className="animate-pulse rounded-xl border border-[#262e35] bg-[#151d24] p-5"
            >
              <div className="h-3 w-24 rounded bg-[#262e35]" />
              <div className="mt-3 h-8 w-32 rounded bg-[#262e35]" />
              <div className="mt-2 h-3 w-20 rounded bg-[#262e35]" />
            </div>
          ))}
          <div className="col-span-full animate-pulse rounded-xl border border-[#262e35] bg-[#151d24] p-4">
            <div className="h-4 w-full rounded bg-[#262e35]" />
            <div className="mt-3 h-4 max-w-[83%] rounded bg-[#262e35]" />
            <div className="mt-2 h-4 max-w-[66%] rounded bg-[#262e35]" />
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <article className="rounded-xl border border-[#262e35] bg-[#151d24] p-5">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs uppercase tracking-[0.16em] text-[#8fa0b2]">Est. tax liability</p>
                <Calculator className="h-4 w-4 text-[#8fa0b2]" />
              </div>
              <p className="text-2xl font-semibold text-white">
                {data ? usd(data.estimatedTaxLiabilityUsd, settings.baseCurrency) : "—"}
              </p>
              <p className="mt-2 text-xs text-[#8a9aaa]">
                Flat {(data?.capitalGainsRate ?? 0.2) * 100}% on net realized gain (MVP)
              </p>
            </article>

            <article className="rounded-xl border border-[#262e35] bg-[#151d24] p-5">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs uppercase tracking-[0.16em] text-[#24e394]">YTD realized gains</p>
                <TrendingUp className="h-4 w-4 text-[#24e394]" />
              </div>
              <p className="text-2xl font-semibold text-[#24e394]">
                {data ? usd(data.totalRealizedGainsUsd, settings.baseCurrency) : "—"}
              </p>
              <p className="mt-2 text-xs text-[#8a9aaa]">Positive PnL components</p>
            </article>

            <article className="rounded-xl border border-[#262e35] bg-[#151d24] p-5">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs uppercase tracking-[0.16em] text-[#f16e7f]">YTD realized losses</p>
                <TrendingDown className="h-4 w-4 text-[#f16e7f]" />
              </div>
              <p className="text-2xl font-semibold text-[#f16e7f]">
                {data ? usd(data.totalRealizedLossesUsd, settings.baseCurrency) : "—"}
              </p>
              <p className="mt-2 text-xs text-[#8a9aaa]">Absolute loss magnitude</p>
            </article>
          </div>

          {data?.message && (
            <p className="rounded-lg border border-[#262e35] bg-[#0f171e] px-4 py-3 text-sm text-[#9aabba]">
              {data.message}
            </p>
          )}

          <div className="overflow-hidden rounded-xl border border-[#262e35] bg-[#151d24]">
            <header className="border-b border-[#262e35] px-4 py-3 sm:px-5">
              <h3 className="text-sm font-semibold text-white sm:text-base">Taxable events</h3>
              <p className="text-xs text-[#8a9aaa]">Swaps &amp; transfers (recent). Net PnL in green/red.</p>
            </header>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-[#262e35] text-[#8fa0b2]">
                  <tr>
                    <th className="px-4 py-3 font-medium sm:px-5">Date</th>
                    <th className="px-4 py-3 font-medium sm:px-5">Asset</th>
                    <th className="px-4 py-3 font-medium sm:px-5">Type</th>
                    <th className="px-4 py-3 font-medium sm:px-5">Cost basis</th>
                    <th className="px-4 py-3 font-medium sm:px-5">Sell / notional</th>
                    <th className="px-4 py-3 font-medium sm:px-5">Net PnL</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && data ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-[#8a9aaa]">
                        Updating…
                      </td>
                    </tr>
                  ) : !data || data.events.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-[#9aabba]">
                        No taxable events found for this period.
                      </td>
                    </tr>
                  ) : (
                    data.events.map((row) => {
                      const pnl = row.netPnlUsd;
                      const pnlClass =
                        pnl == null ? "text-[#9aabba]" : pnl >= 0 ? "text-[#24e394]" : "text-[#f16e7f]";
                      return (
                        <tr key={row.id} className="border-t border-[#262e35] hover:bg-[#1a242d]">
                          <td className="whitespace-nowrap px-4 py-3 text-white sm:px-5">{fmtDate(row.date)}</td>
                          <td className="px-4 py-3 font-medium text-white sm:px-5">{row.asset}</td>
                          <td className="px-4 py-3 text-[#c9d4df] sm:px-5">{row.type}</td>
                          <td className="px-4 py-3 text-[#c9d4df] sm:px-5">{usd(row.costBasisUsd, settings.baseCurrency)}</td>
                          <td className="px-4 py-3 text-[#c9d4df] sm:px-5">{usd(row.sellPriceUsd, settings.baseCurrency)}</td>
                          <td className={`px-4 py-3 font-medium sm:px-5 ${pnlClass}`}>
                            {pnl == null ? "—" : usd(pnl, settings.baseCurrency)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {net != null && Number.isFinite(net) && (
            <p className="text-xs text-[#718293]">
              Net realized PnL (approx.): <span className="text-[#c9d4df]">{usd(net, settings.baseCurrency)}</span>
            </p>
          )}
        </>
      )}
    </section>
  );
}
