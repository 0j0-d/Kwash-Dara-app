import type { YieldHoldingInput, YieldOpportunity, YieldRiskColor } from "@/types/yield";

type DefiLlamaPool = {
  project?: string;
  symbol?: string;
  chain?: string;
  category?: string;
  poolMeta?: string;
  apy?: number;
  tvlUsd?: number;
};

type DefiLlamaPoolsResponse = {
  data?: DefiLlamaPool[];
};

type TrustedProjectConfig = {
  aliases: string[];
  deepLink: string;
  auditScore: number;
};

const MIN_TRUSTED_TVL_USD = 20_000_000;

const TRUSTED_PROJECTS: Record<string, TrustedProjectConfig> = {
  jito: {
    aliases: ["jito"],
    deepLink: "https://www.jito.network/stake/",
    auditScore: 0.9,
  },
  marinade: {
    aliases: ["marinade"],
    deepLink: "https://marinade.finance/app/stake",
    auditScore: 0.9,
  },
  kamino: {
    aliases: ["kamino", "kamino-lend", "kamino-borrow", "kamino-finance"],
    deepLink: "https://app.kamino.finance/",
    auditScore: 0.88,
  },
  meteora: {
    aliases: ["meteora", "meteora-dlmm", "meteora-ag"],
    deepLink: "https://app.meteora.ag/",
    auditScore: 0.84,
  },
  lido: {
    aliases: ["lido"],
    deepLink: "https://stake.lido.fi/",
    auditScore: 0.95,
  },
  "ether.fi": {
    aliases: ["ether.fi", "etherfi", "ether-fi"],
    deepLink: "https://www.ether.fi/",
    auditScore: 0.86,
  },
  aave: {
    aliases: ["aave-v3", "aave", "aave-v2"],
    deepLink: "https://app.aave.com/",
    auditScore: 0.95,
  },
  marginfi: {
    aliases: ["marginfi", "marginfi-v2"],
    deepLink: "https://app.marginfi.com/",
    auditScore: 0.86,
  },
  solend: {
    aliases: ["solend"],
    deepLink: "https://solend.fi/dashboard",
    auditScore: 0.82,
  },
  drift: {
    aliases: ["drift-protocol"],
    deepLink: "https://app.drift.trade/",
    auditScore: 0.85,
  },
  orca: {
    aliases: ["orca"],
    deepLink: "https://www.orca.so/pools",
    auditScore: 0.86,
  },
  raydium: {
    aliases: ["raydium"],
    deepLink: "https://raydium.io/liquidity-pools/",
    auditScore: 0.84,
  },
};

const SYMBOL_EQUIVALENTS: Record<string, string[]> = {
  SOL: ["SOL", "WSOL", "MSOL", "JITOSOL", "BSOL", "STSOL"],
  ETH: ["ETH", "WETH", "STETH", "RETH", "WEETH", "EETH"],
  BTC: ["BTC", "WBTC", "CBBTC", "TBTC", "BTCB"],
  USDC: ["USDC", "USDC.E", "USDCET", "USDCN", "USDC"],
  USDT: ["USDT", "USDT0", "USDT.E", "USDTSOL"],
  JUP: ["JUP", "JUPSOL"],
  JTO: ["JTO"],
  BONK: ["BONK"],
  PYUSD: ["PYUSD"],
};

function normalizeProject(project: string): string {
  return project.trim().toLowerCase();
}

function normalizeSymbol(symbol: string): string {
  return symbol.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

function resolveTrustedProject(project: string): TrustedProjectConfig | null {
  const normalized = normalizeProject(project);
  for (const config of Object.values(TRUSTED_PROJECTS)) {
    if (
      config.aliases.some((alias) => {
        const a = normalizeProject(alias);
        return normalized === a || normalized.includes(a) || a.includes(normalized);
      })
    ) {
      return config;
    }
  }
  return null;
}

function extractPoolSymbolTokens(symbol: string): string[] {
  const raw = symbol.trim();
  if (!raw) return [];
  const split = raw
    .split(/[^a-zA-Z0-9.]+/)
    .map((part) => normalizeSymbol(part))
    .filter(Boolean);
  const full = normalizeSymbol(raw);
  const out = new Set<string>(split);
  if (full) out.add(full);
  return Array.from(out);
}

function resolveSymbolCandidates(symbol: string): string[] {
  const normalized = normalizeSymbol(symbol);
  for (const [base, aliases] of Object.entries(SYMBOL_EQUIVALENTS)) {
    if (aliases.map(normalizeSymbol).includes(normalized)) {
      return aliases.map(normalizeSymbol);
    }
    if (normalizeSymbol(base) === normalized) {
      return aliases.map(normalizeSymbol);
    }
  }
  return [normalized];
}

function classifyRiskColor(score: number): YieldRiskColor {
  if (score >= 70) return "green";
  if (score >= 45) return "yellow";
  return "red";
}

function normalizeCategory(raw: string): string {
  const c = raw.trim().toLowerCase();
  if (c.includes("stake")) return "Staking";
  if (c.includes("lend") || c.includes("borrow")) return "Lending";
  if (c.includes("lp") || c.includes("liquidity")) return "Liquidity";
  if (c.includes("dlmm")) return "DLMM";
  if (c.includes("farm")) return "Farming";
  return "Yield";
}

function computeRiskScore(tvlUsd: number, auditScore: number): number {
  const tvlFactor = Math.max(0, Math.min(1, tvlUsd / 1_000_000_000));
  const liquidityFactor = Math.max(0, Math.min(1, tvlUsd / 250_000_000));
  const raw = tvlFactor * 40 + auditScore * 30 + liquidityFactor * 30;
  return Math.max(0, Math.min(100, raw));
}

export async function fetchTrustedYieldPools(): Promise<DefiLlamaPool[]> {
  const res = await fetch("https://yields.llama.fi/pools", {
    next: { revalidate: 300 },
  });
  const json = (await res.json().catch(() => ({}))) as DefiLlamaPoolsResponse;
  const pools = Array.isArray(json.data) ? json.data : [];

  return pools.filter((pool) => {
    const project = typeof pool.project === "string" ? pool.project : "";
    const tvlUsd = typeof pool.tvlUsd === "number" ? pool.tvlUsd : 0;
    return Boolean(resolveTrustedProject(project)) && tvlUsd >= MIN_TRUSTED_TVL_USD;
  });
}

export async function getYieldRecommendations(holdings: YieldHoldingInput[]): Promise<YieldOpportunity[]> {
  const cleaned = holdings
    .map((h) => ({
      symbol: normalizeSymbol(h.symbol || ""),
      usdValue: Number.isFinite(h.usdValue) ? Math.max(0, h.usdValue) : 0,
      chain: normalizeProject(h.chain || ""),
    }))
    .filter((h) => h.symbol.length > 0 && h.usdValue > 5);
  if (cleaned.length === 0) return [];

  const pools = await fetchTrustedYieldPools();
  const opportunities: YieldOpportunity[] = [];

  for (const holding of cleaned) {
    const candidates = resolveSymbolCandidates(holding.symbol);
    const candidateSet = new Set(candidates.map(normalizeSymbol));
    const wantsSolana = holding.chain.includes("sol") || holding.chain === "solana";

    const matching = pools
      .filter((pool) => {
        const poolTokens = extractPoolSymbolTokens(pool.symbol ?? "");
        if (poolTokens.length === 0) return false;
        return poolTokens.some((token) => candidateSet.has(token));
      })
      .sort((a, b) => {
        const aSol = normalizeProject(a.chain || "").includes("solana") ? 1 : 0;
        const bSol = normalizeProject(b.chain || "").includes("solana") ? 1 : 0;
        if (wantsSolana && aSol !== bSol) return bSol - aSol;
        return (b.apy ?? 0) - (a.apy ?? 0);
      });

    if (matching.length === 0) continue;

    for (const pool of matching.slice(0, 4)) {
      if (!pool.project || !pool.symbol) continue;
      const trusted = resolveTrustedProject(pool.project);
      if (!trusted) continue;

      const apy = Number.isFinite(pool.apy) ? Math.max(0, pool.apy ?? 0) : 0;
      const tvlUsd = Number.isFinite(pool.tvlUsd) ? Math.max(0, pool.tvlUsd ?? 0) : 0;
      const projectedDailyUsd = (holding.usdValue * (apy / 100)) / 365;
      const projectedWeeklyUsd = projectedDailyUsd * 7;
      const riskScore = computeRiskScore(tvlUsd, trusted.auditScore);
      const deepLink = `${trusted.deepLink}${trusted.deepLink.includes("?") ? "&" : "?"}ref=kwash-dara`;

      opportunities.push({
        project: pool.project,
        symbol: holding.symbol,
        chain: pool.chain || "Multi-chain",
        category: normalizeCategory(pool.category || pool.poolMeta || ""),
        apy,
        tvlUsd,
        userExposureUsd: holding.usdValue,
        projectedDailyUsd,
        projectedWeeklyUsd,
        riskScore,
        riskColor: classifyRiskColor(riskScore),
        deepLink,
      });
    }
  }

  const deduped = new Map<string, YieldOpportunity>();
  for (const item of opportunities) {
    const key = `${item.project.toLowerCase()}::${item.symbol.toUpperCase()}::${item.category.toLowerCase()}`;
    const existing = deduped.get(key);
    if (!existing || item.apy > existing.apy) deduped.set(key, item);
  }

  return Array.from(deduped.values())
    .sort((a, b) => b.projectedWeeklyUsd - a.projectedWeeklyUsd)
    .slice(0, 18);
}
