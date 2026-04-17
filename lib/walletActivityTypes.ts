export type WalletActivityItem = {
  id: string;
  kind: "native" | "erc20";
  chain: string;
  chainLabel: string;
  txHash: string;
  blockTime: string | null;
  from: string;
  to: string;
  summary: string;
  wallet: string;
};
