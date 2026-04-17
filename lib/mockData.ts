export type PortfolioTabId = "overview" | "holdings" | "nft" | "token" | "transactions" | "pnl";

export type PortfolioTab = {
  id: PortfolioTabId;
  label: string;
  enabled: boolean;
};

/** Primary portfolio shell tabs (used by `PortfolioNavigation` on the dashboard). */
export const portfolioNavigationTabs: PortfolioTab[] = [
  { id: "overview", label: "Overview", enabled: true },
  { id: "holdings", label: "Holdings", enabled: true },
  { id: "pnl", label: "PnL", enabled: true },
];

export type KpiMetric = {
  label: string;
  value: string;
  delta: string;
  trend: "up" | "down" | "flat";
};

export type TokenHolding = {
  id: string;
  name: string;
  symbol: string;
  logoUrl: string;
  balance: string;
  change24h: number;
  usdValue: number;
};

export type NftAsset = {
  id: string;
  name: string;
  collection: string;
  floor: string;
  estimatedValue: string;
  imageUrl: string;
};

export type ChainAllocation = {
  chain: string;
  valueUsd: number;
  share: number;
  color: string;
};

/** @deprecated Legacy demo tab set — prefer `portfolioNavigationTabs`. */
export const portfolioTabs: PortfolioTab[] = [
  { id: "overview", label: "Overview", enabled: true },
  { id: "token", label: "Token", enabled: false },
  { id: "nft", label: "NFT", enabled: true },
  { id: "transactions", label: "Transactions", enabled: false },
  { id: "pnl", label: "PnL", enabled: false },
];

export const kpiMetrics: KpiMetric[] = [
  { label: "Total Value", value: "$128,742.19", delta: "+4.82%", trend: "up" },
  { label: "Net Worth", value: "$121,558.06", delta: "+$5,041.13", trend: "up" },
  { label: "NFTs", value: "$24,236.77", delta: "-1.20%", trend: "down" },
  { label: "24h Change", value: "+$2,417.39", delta: "Portfolio", trend: "up" },
];

export const tokenHoldings: TokenHolding[] = [
  {
    id: "eth",
    name: "Ethereum",
    symbol: "ETH",
    logoUrl: "https://assets.coingecko.com/coins/images/279/large/ethereum.png",
    balance: "18.42 ETH",
    change24h: 2.76,
    usdValue: 58041.8,
  },
  {
    id: "btc",
    name: "Bitcoin",
    symbol: "BTC",
    logoUrl: "https://assets.coingecko.com/coins/images/1/large/bitcoin.png",
    balance: "0.71 BTC",
    change24h: 1.32,
    usdValue: 48731.12,
  },
  {
    id: "sol",
    name: "Solana",
    symbol: "SOL",
    logoUrl: "https://assets.coingecko.com/coins/images/4128/large/solana.png",
    balance: "522.3 SOL",
    change24h: 5.44,
    usdValue: 10416.56,
  },
  {
    id: "link",
    name: "Chainlink",
    symbol: "LINK",
    logoUrl: "https://assets.coingecko.com/coins/images/877/large/chainlink-new-logo.png",
    balance: "1,108 LINK",
    change24h: -0.65,
    usdValue: 7951.32,
  },
  {
    id: "usdc",
    name: "USD Coin",
    symbol: "USDC",
    logoUrl: "https://assets.coingecko.com/coins/images/6319/large/usdc.png",
    balance: "3,109 USDC",
    change24h: 0.01,
    usdValue: 3109,
  },
];

export const nftAssets: NftAsset[] = [
  {
    id: "azuki",
    name: "Azuki #4091",
    collection: "Azuki",
    floor: "4.98 ETH",
    estimatedValue: "$15,672",
    imageUrl:
      "https://images.unsplash.com/photo-1634973357973-f2ed2657db3c?auto=format&fit=crop&w=500&q=80",
  },
  {
    id: "degods",
    name: "DeGods #1733",
    collection: "DeGods",
    floor: "143 SOL",
    estimatedValue: "$10,904",
    imageUrl:
      "https://images.unsplash.com/photo-1635322966219-b75ed372eb01?auto=format&fit=crop&w=500&q=80",
  },
  {
    id: "milady",
    name: "Milady #7788",
    collection: "Milady Maker",
    floor: "2.25 ETH",
    estimatedValue: "$7,041",
    imageUrl:
      "https://images.unsplash.com/photo-1642427749670-f20e2e76ed8c?auto=format&fit=crop&w=500&q=80",
  },
  {
    id: "pudgy",
    name: "Pudgy #2204",
    collection: "Pudgy Penguins",
    floor: "11.3 ETH",
    estimatedValue: "$35,798",
    imageUrl:
      "https://images.unsplash.com/photo-1643101748789-7d4b0e6b66af?auto=format&fit=crop&w=500&q=80",
  },
];

export const chainAllocations: ChainAllocation[] = [
  { chain: "Ethereum", valueUsd: 68214.3, share: 53.0, color: "#8c8cff" },
  { chain: "Bitcoin", valueUsd: 48731.12, share: 37.8, color: "#f2a44a" },
  { chain: "Solana", valueUsd: 10416.56, share: 8.1, color: "#72e8cd" },
  { chain: "Other", valueUsd: 1380.21, share: 1.1, color: "#6d7f9f" },
];
