export type CountryTaxProfile = {
  country: string;
  defaultBaseCurrency: string;
  taxYearStartDay: number;
  taxYearStartMonth: string;
  capitalGainsRate: number;
};

const COUNTRY_PROFILES: CountryTaxProfile[] = [
  {
    country: "United States",
    defaultBaseCurrency: "USD",
    taxYearStartDay: 1,
    taxYearStartMonth: "January",
    capitalGainsRate: 0.2,
  },
  {
    country: "United Kingdom",
    defaultBaseCurrency: "GBP",
    taxYearStartDay: 6,
    taxYearStartMonth: "April",
    capitalGainsRate: 0.2,
  },
  {
    country: "Norway",
    defaultBaseCurrency: "NOK",
    taxYearStartDay: 1,
    taxYearStartMonth: "January",
    capitalGainsRate: 0.22,
  },
  {
    country: "Germany",
    defaultBaseCurrency: "EUR",
    taxYearStartDay: 1,
    taxYearStartMonth: "January",
    capitalGainsRate: 0.26375,
  },
  {
    country: "France",
    defaultBaseCurrency: "EUR",
    taxYearStartDay: 1,
    taxYearStartMonth: "January",
    capitalGainsRate: 0.3,
  },
  {
    country: "Canada",
    defaultBaseCurrency: "CAD",
    taxYearStartDay: 1,
    taxYearStartMonth: "January",
    capitalGainsRate: 0.25,
  },
  {
    country: "Singapore",
    defaultBaseCurrency: "SGD",
    taxYearStartDay: 1,
    taxYearStartMonth: "January",
    capitalGainsRate: 0,
  },
];

const DEFAULT_PROFILE: CountryTaxProfile = COUNTRY_PROFILES[0];

const MONTHS = [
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
] as const;

export function getCountryTaxProfile(country: string): CountryTaxProfile {
  const normalized = country.trim().toLowerCase();
  return (
    COUNTRY_PROFILES.find((p) => p.country.toLowerCase() === normalized) ?? DEFAULT_PROFILE
  );
}

export function monthNameToIndex(month: string): number {
  const i = MONTHS.findIndex((m) => m.toLowerCase() === month.trim().toLowerCase());
  return i >= 0 ? i : 0;
}

export function getTaxYearWindow(
  now: Date,
  startDay: number,
  startMonthName: string
): {
  taxYear: number;
  startMs: number;
  endMs: number;
  ytdDays: number;
} {
  const monthIndex = monthNameToIndex(startMonthName);
  const safeDay = Math.max(1, Math.min(31, Math.trunc(startDay)));

  const currentStart = new Date(now.getFullYear(), monthIndex, safeDay, 0, 0, 0, 0);
  const startYear = now >= currentStart ? now.getFullYear() : now.getFullYear() - 1;
  const start = new Date(startYear, monthIndex, safeDay, 0, 0, 0, 0);
  const end = new Date(startYear + 1, monthIndex, safeDay, 0, 0, 0, 0);

  const startMs = start.getTime();
  const endMs = end.getTime() - 1;
  const ytdDays = Math.max(1, Math.ceil((now.getTime() - startMs) / 86_400_000));
  return {
    taxYear: startYear,
    startMs,
    endMs,
    ytdDays,
  };
}

