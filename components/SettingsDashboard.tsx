"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, Settings2 } from "lucide-react";

import {
  applyCountryDefaults,
  defaultSettings,
  loadSettings,
  saveSettings,
  type AppSettings,
  type CostBasisMethod,
  type SettingsPanel,
} from "@/lib/settingsStorage";

type SettingsDashboardProps = {
  portfolioName: string;
  onPortfolioNameSave?: (nextName: string) => void;
  onSaveSettings?: (next: AppSettings) => void;
};

const panelItems: Array<{ id: SettingsPanel; label: string }> = [
  { id: "portfolio", label: "Portfolio" },
  { id: "costBasis", label: "Cost basis" },
  { id: "tax", label: "Tax info" },
  { id: "preferences", label: "Preferences" },
  { id: "rules", label: "Rules" },
];

const currencyOptions = ["USD", "EUR", "GBP", "NOK", "JPY", "CAD", "AUD", "CHF"];
const countryOptions = [
  "United States",
  "United Kingdom",
  "Norway",
  "Canada",
  "Germany",
  "France",
  "Nigeria",
  "South Africa",
  "Singapore",
  "United Arab Emirates",
];
const timezoneOptions = ["UTC", "Europe/London", "Europe/Oslo", "America/New_York", "Asia/Singapore"];
const monthOptions = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function Toggle({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-8 min-h-[44px] w-16 min-w-[44px] items-center rounded-full border transition ${
        checked
          ? "border-[#1c6f4b] bg-[#1d6f4b]"
          : "border-[#3a4350] bg-[#2f3642]"
      } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
      aria-pressed={checked}
    >
      <span
        className={`absolute left-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-white transition ${
          checked ? "translate-x-8" : "translate-x-0"
        }`}
      >
        {checked ? <Check className="h-4 w-4 text-[#1d6f4b]" /> : <span className="h-2 w-2 rounded-full bg-[#8391a3]" />}
      </span>
    </button>
  );
}

function Row({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="grid gap-2 border-b border-[#262e35] py-3 sm:grid-cols-[1fr_auto] sm:items-center">
      <div>
        <p className="text-sm text-[#d8e0e8]">{label}</p>
        {hint ? <p className="mt-0.5 text-xs text-[#8a9aaa]">{hint}</p> : null}
      </div>
      <div>{children}</div>
    </div>
  );
}

export function SettingsDashboard({
  portfolioName,
  onPortfolioNameSave,
  onSaveSettings,
}: SettingsDashboardProps) {
  const [activePanel, setActivePanel] = useState<SettingsPanel>("portfolio");
  const [settings, setSettings] = useState<AppSettings>(() => defaultSettings(portfolioName));
  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => {
    setSettings(loadSettings(portfolioName));
  }, [portfolioName]);

  const formCurrencyHint = useMemo(
    () => `${settings.homeCountry} reporting with ${settings.baseCurrency} tax calculations`,
    [settings.homeCountry, settings.baseCurrency]
  );

  function update<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  function onSave() {
    saveSettings(settings);
    onSaveSettings?.(settings);
    if (settings.portfolioName.trim() && onPortfolioNameSave) {
      onPortfolioNameSave(settings.portfolioName.trim());
    }
    setSavedAt(Date.now());
  }

  return (
    <section className="grid gap-4 lg:grid-cols-[220px_1fr]">
      <aside className="rounded-xl border border-[#262e35] bg-[#151d24] p-3">
        <p className="px-2 py-1 text-xs uppercase tracking-[0.18em] text-[#8a9aaa]">Settings</p>
        <nav className="mt-2 space-y-1">
          {panelItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActivePanel(item.id)}
              className={`h-11 min-h-[44px] w-full rounded-lg px-3 text-left text-sm transition ${
                activePanel === item.id
                  ? "bg-[#1d5cc4] text-white"
                  : "text-[#c0ccda] hover:bg-[#1a242d] hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </aside>

      <div className="rounded-xl border border-[#262e35] bg-[#151d24] p-4 sm:p-6">
        <header className="mb-4 flex items-center gap-2">
          <Settings2 className="h-4 w-4 text-[#24e394]" />
          <h2 className="text-lg font-semibold text-white">
            {activePanel === "portfolio"
              ? "Portfolio settings"
              : activePanel === "costBasis"
                ? "Cost basis"
                : activePanel === "tax"
                  ? "Tax info"
                  : activePanel === "preferences"
                    ? "Preferences"
                    : "Rules"}
          </h2>
        </header>

        {activePanel === "portfolio" && (
          <div className="space-y-1">
            <Row label="Portfolio name">
              <input
                value={settings.portfolioName}
                onChange={(e) => update("portfolioName", e.target.value)}
                className="h-11 min-h-[44px] w-full min-w-[220px] rounded-lg border border-[#334155] bg-[#1f2937] px-3 text-sm text-white outline-none sm:w-[390px]"
              />
            </Row>
            <Row label="Valuation currency" hint={formCurrencyHint}>
              <select
                value={settings.valuationCurrency}
                onChange={(e) => {
                  const nextCurrency = e.target.value;
                  setSettings((prev) => ({
                    ...prev,
                    valuationCurrency: nextCurrency,
                    baseCurrency: nextCurrency,
                  }));
                }}
                className="h-11 min-h-[44px] w-full min-w-[220px] rounded-lg border border-[#334155] bg-[#1f2937] px-3 text-sm text-white sm:w-[260px]"
              >
                {currencyOptions.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Tax base currency">
              <select
                value={settings.baseCurrency}
                onChange={(e) => update("baseCurrency", e.target.value)}
                className="h-11 min-h-[44px] w-full min-w-[220px] rounded-lg border border-[#334155] bg-[#1f2937] px-3 text-sm text-white sm:w-[260px]"
              >
                {currencyOptions.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Home country / tax region">
              <select
                value={settings.homeCountry}
                onChange={(e) => setSettings((prev) => applyCountryDefaults(prev, e.target.value))}
                className="h-11 min-h-[44px] w-full min-w-[220px] rounded-lg border border-[#334155] bg-[#1f2937] px-3 text-sm text-white sm:w-[260px]"
              >
                {countryOptions.map((country) => (
                  <option key={country} value={country}>
                    {country}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Timezone">
              <select
                value={settings.timezone}
                onChange={(e) => update("timezone", e.target.value)}
                className="h-11 min-h-[44px] w-full min-w-[220px] rounded-lg border border-[#334155] bg-[#1f2937] px-3 text-sm text-white sm:w-[260px]"
              >
                {timezoneOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Tax year start (day & month)">
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={settings.taxYearStartDay}
                  onChange={(e) => update("taxYearStartDay", Math.max(1, Math.min(31, Number(e.target.value) || 1)))}
                  className="h-11 min-h-[44px] w-20 rounded-lg border border-[#334155] bg-[#1f2937] px-3 text-sm text-white"
                />
                <select
                  value={settings.taxYearStartMonth}
                  onChange={(e) => update("taxYearStartMonth", e.target.value)}
                  className="h-11 min-h-[44px] min-w-[160px] rounded-lg border border-[#334155] bg-[#1f2937] px-3 text-sm text-white"
                >
                  {monthOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </Row>
            <Row label="Lock transactions prior to date">
              <input
                type="date"
                value={settings.lockTransactionsBefore}
                onChange={(e) => update("lockTransactionsBefore", e.target.value)}
                className="h-11 min-h-[44px] min-w-[220px] rounded-lg border border-[#334155] bg-[#1f2937] px-3 text-sm text-white sm:w-[220px]"
              />
            </Row>
            <Row label="Dust value threshold">
              <div className="flex items-center gap-2 rounded-lg border border-[#334155] bg-[#1f2937] px-3">
                <span className="text-sm text-[#8a9aaa]">{settings.baseCurrency}</span>
                <input
                  type="number"
                  min={0}
                  step={0.01}
                  value={settings.dustThreshold}
                  onChange={(e) => update("dustThreshold", Math.max(0, Number(e.target.value) || 0))}
                  className="h-11 min-h-[44px] w-24 bg-transparent text-sm text-white outline-none"
                />
              </div>
            </Row>
          </div>
        )}

        {activePanel === "costBasis" && (
          <div className="space-y-1">
            <Row label="Cost basis method">
              <select
                value={settings.costBasisMethod}
                onChange={(e) => update("costBasisMethod", e.target.value as CostBasisMethod)}
                className="h-11 min-h-[44px] min-w-[220px] rounded-lg border border-[#334155] bg-[#1f2937] px-3 text-sm text-white sm:w-[220px]"
              >
                <option value="FIFO">FIFO</option>
                <option value="LIFO">LIFO</option>
                <option value="HIFO">HIFO</option>
              </select>
            </Row>
            <Row label="Wallet based cost-tracking">
              <Toggle checked={settings.walletBasedCostTracking} onChange={(v) => update("walletBasedCostTracking", v)} />
            </Row>
            <Row label="Realize gains on crypto to crypto trades">
              <Toggle checked={settings.realizeCryptoToCrypto} onChange={(v) => update("realizeCryptoToCrypto", v)} />
            </Row>
            <Row label="Realize gains on liquidity transactions">
              <Toggle checked={settings.realizeLiquidityTransactions} onChange={(v) => update("realizeLiquidityTransactions", v)} />
            </Row>
            <Row label="Realize gains on transfer fees">
              <Toggle checked={settings.realizeTransferFees} onChange={(v) => update("realizeTransferFees", v)} />
            </Row>
            <Row label="Treat transfer fees as deductible costs">
              <Toggle checked={settings.treatTransferFeesAsDeductible} onChange={(v) => update("treatTransferFeesAsDeductible", v)} />
            </Row>
            <Row label="Treat other gains as capital gains">
              <Toggle checked={settings.treatOtherGainsAsCapitalGains} onChange={(v) => update("treatOtherGainsAsCapitalGains", v)} />
            </Row>
            <Row label="Treat cashbacks and fee refunds as zero-cost deposits">
              <Toggle checked={settings.treatCashbacksAsZeroCostDeposits} onChange={(v) => update("treatCashbacksAsZeroCostDeposits", v)} />
            </Row>
          </div>
        )}

        {activePanel === "tax" && (
          <div className="space-y-1">
            <Row label="Treat airdrops as income">
              <Toggle checked={settings.treatAirdropsAsIncome} onChange={(v) => update("treatAirdropsAsIncome", v)} />
            </Row>
            <Row label="Treat forks as income">
              <Toggle checked={settings.treatForksAsIncome} onChange={(v) => update("treatForksAsIncome", v)} />
            </Row>
            <Row label="Treat mining as income">
              <Toggle checked={settings.treatMiningAsIncome} onChange={(v) => update("treatMiningAsIncome", v)} />
            </Row>
            <Row label="Treat rewards as income">
              <Toggle checked={settings.treatRewardsAsIncome} onChange={(v) => update("treatRewardsAsIncome", v)} />
            </Row>
          </div>
        )}

        {activePanel === "preferences" && (
          <div className="space-y-1">
            <Row label="Group trade fills" hint="Rolls up exchange fills in a short time window to reduce feed clutter.">
              <Toggle checked={settings.groupTradeFills} onChange={(v) => update("groupTradeFills", v)} />
            </Row>
            <Row label="Automatic spam filtering" hint="Hide suspected scam tokens from summary dashboards.">
              <Toggle checked={settings.automaticSpamFiltering} onChange={(v) => update("automaticSpamFiltering", v)} />
            </Row>
            <Row label="Sync on startup" hint="Automatically refresh on-chain data when the app opens.">
              <Toggle checked={settings.syncOnStartup} onChange={(v) => update("syncOnStartup", v)} />
            </Row>
          </div>
        )}

        {activePanel === "rules" && (
          <div className="rounded-lg border border-[#2a3a4a] bg-[#12202d] p-4 text-sm text-[#b7c5d6]">
            <p className="font-medium text-white">Rules engine (coming next)</p>
            <p className="mt-2">
              Define custom tax classification rules per protocol, counterparty, token tags, and transfer patterns.
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onSave}
            className="h-11 min-h-[44px] rounded-lg bg-[#1d5cc4] px-5 text-sm font-medium text-white hover:bg-[#2f6dd0]"
          >
            Save
          </button>
          {savedAt ? <p className="text-xs text-[#8a9aaa]">Saved {new Date(savedAt).toLocaleTimeString()}</p> : null}
        </div>
      </div>
    </section>
  );
}

