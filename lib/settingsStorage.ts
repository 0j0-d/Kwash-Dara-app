import { getCountryTaxProfile } from "@/lib/taxPolicy";

export type CostBasisMethod = "FIFO" | "LIFO" | "HIFO";
export type SettingsPanel = "portfolio" | "costBasis" | "tax" | "preferences" | "rules";

export type AppSettings = {
  portfolioName: string;
  valuationCurrency: string;
  baseCurrency: string;
  homeCountry: string;
  timezone: string;
  taxYearStartDay: number;
  taxYearStartMonth: string;
  lockTransactionsBefore: string;
  dustThreshold: number;
  costBasisMethod: CostBasisMethod;
  walletBasedCostTracking: boolean;
  realizeCryptoToCrypto: boolean;
  realizeLiquidityTransactions: boolean;
  realizeTransferFees: boolean;
  treatTransferFeesAsDeductible: boolean;
  treatOtherGainsAsCapitalGains: boolean;
  treatCashbacksAsZeroCostDeposits: boolean;
  treatAirdropsAsIncome: boolean;
  treatForksAsIncome: boolean;
  treatMiningAsIncome: boolean;
  treatRewardsAsIncome: boolean;
  groupTradeFills: boolean;
  automaticSpamFiltering: boolean;
  syncOnStartup: boolean;
};

const SETTINGS_KEY = "portfolio.app.settings.v1";

export const defaultSettings = (portfolioName = "My Portfolio"): AppSettings => {
  const profile = getCountryTaxProfile("United States");
  return {
    portfolioName,
    valuationCurrency: profile.defaultBaseCurrency,
    baseCurrency: profile.defaultBaseCurrency,
    homeCountry: profile.country,
    timezone: "UTC",
    taxYearStartDay: profile.taxYearStartDay,
    taxYearStartMonth: profile.taxYearStartMonth,
    lockTransactionsBefore: "",
    dustThreshold: 10,
    costBasisMethod: "FIFO",
    walletBasedCostTracking: true,
    realizeCryptoToCrypto: true,
    realizeLiquidityTransactions: false,
    realizeTransferFees: false,
    treatTransferFeesAsDeductible: true,
    treatOtherGainsAsCapitalGains: true,
    treatCashbacksAsZeroCostDeposits: false,
    treatAirdropsAsIncome: false,
    treatForksAsIncome: false,
    treatMiningAsIncome: false,
    treatRewardsAsIncome: false,
    groupTradeFills: true,
    automaticSpamFiltering: true,
    syncOnStartup: true,
  };
};

export function applyCountryDefaults(
  settings: AppSettings,
  country: string
): AppSettings {
  const profile = getCountryTaxProfile(country);
  return {
    ...settings,
    homeCountry: profile.country,
    baseCurrency: profile.defaultBaseCurrency,
    valuationCurrency: profile.defaultBaseCurrency,
    taxYearStartDay: profile.taxYearStartDay,
    taxYearStartMonth: profile.taxYearStartMonth,
  };
}

export function loadSettings(portfolioName = "My Portfolio"): AppSettings {
  if (typeof window === "undefined") return defaultSettings(portfolioName);
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings(portfolioName);
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...defaultSettings(portfolioName),
      ...parsed,
      portfolioName: parsed.portfolioName || portfolioName,
    };
  } catch {
    return defaultSettings(portfolioName);
  }
}

export function saveSettings(settings: AppSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage write failures.
  }
}

