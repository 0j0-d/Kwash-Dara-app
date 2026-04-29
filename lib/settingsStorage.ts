export type SettingsPanel = "portfolio" | "preferences";

/**
 * App-wide user preferences persisted to `localStorage`.
 *
 * Pure self-custodial portfolio settings — no tax, cost-basis, or
 * jurisdiction logic. The two currency fields exist because the app
 * separates *display* (`valuationCurrency`) from any future *quote*
 * currency requested at API boundaries (`baseCurrency`); both are
 * driven by the same Settings dropdown today.
 */
export type AppSettings = {
  portfolioName: string;
  /** ISO 4217 code shown in dashboards (USD, NOK, EUR, GBP, …). */
  valuationCurrency: string;
  /** Currency code passed to backend price endpoints. Mirrors `valuationCurrency` by default. */
  baseCurrency: string;
  /** IANA timezone string, e.g. `Europe/Oslo`. */
  timezone: string;
  /** Hide assets whose USD-equivalent value falls below this threshold. */
  dustThreshold: number;
  /** Roll up exchange fills inside a short window in the activity feed. */
  groupTradeFills: boolean;
  /** Hide suspected scam/spam tokens from summary dashboards. */
  automaticSpamFiltering: boolean;
  /** Refresh on-chain data automatically when the app opens. */
  syncOnStartup: boolean;
};

const SETTINGS_KEY = "portfolio.app.settings.v1";

export const defaultSettings = (portfolioName = "My Portfolio"): AppSettings => ({
  portfolioName,
  valuationCurrency: "USD",
  baseCurrency: "USD",
  timezone: "UTC",
  dustThreshold: 10,
  groupTradeFills: true,
  automaticSpamFiltering: true,
  syncOnStartup: true,
});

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
    // Ignore storage write failures (private mode, quota exceeded, etc.).
  }
}
