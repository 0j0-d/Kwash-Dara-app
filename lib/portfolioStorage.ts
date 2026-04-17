const STORAGE_KEY = "umcp-portfolio-v1";
const DEFAULT_WALLET = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";

export type StoredPortfolio = {
  version: 1;
  name: string;
  wallets: string[];
};

export function defaultStoredPortfolio(): StoredPortfolio {
  return {
    version: 1,
    name: "My Portfolio",
    wallets: [DEFAULT_WALLET],
  };
}

export function loadStoredPortfolio(): StoredPortfolio {
  if (typeof window === "undefined") return defaultStoredPortfolio();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultStoredPortfolio();
    const parsed = JSON.parse(raw) as Partial<StoredPortfolio>;
    if (parsed.version !== 1 || !Array.isArray(parsed.wallets)) {
      return defaultStoredPortfolio();
    }
    const wallets = parsed.wallets
      .map((w) => (typeof w === "string" ? w.trim() : ""))
      .filter(Boolean);
    return {
      version: 1,
      name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : "My Portfolio",
      wallets: wallets.length > 0 ? wallets : defaultStoredPortfolio().wallets,
    };
  } catch {
    return defaultStoredPortfolio();
  }
}

export function saveStoredPortfolio(data: StoredPortfolio): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota / private mode
  }
}
