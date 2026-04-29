/**
 * Provider-agnostic representation of a single locked DeFi position
 * (Yield, LP, Staking, Lending, Borrow, Vault, etc.).
 *
 * All providers (Zerion, SonarWatch, Debank, etc.) MUST normalise their
 * raw responses into this shape before returning data to the hub
 * (`services/defiService.ts`). This is the contract the UI relies on.
 */
export interface DeFiPositionAsset {
  /** Token ticker, e.g. "USDC", "WETH". Falls back to "UNKNOWN" if missing. */
  symbol: string;
  /** Token amount as a number. Use 0 if the provider only exposes USD value. */
  amount: number;
  /** USD value of this underlying leg. */
  usdValue: number;
}

export interface DeFiPosition {
  /** Protocol display name, e.g. "Aave V3", "Meteora", "Lido". */
  protocolName: string;
  /** Human-friendly position class, e.g. "Liquidity Pool", "Staked", "Lending", "Reward". */
  positionType: string;
  /** Total USD value of the position (sum of all underlying legs). */
  totalValueUsd: number;
  /** Underlying tokens that compose the position. */
  underlyingAssets: DeFiPositionAsset[];
  /** Chain identifier (e.g. "ethereum", "solana"). Optional metadata for UI grouping. */
  chain?: string;
}

/**
 * Adapter contract. Any data source that wants to feed the DeFi hub
 * (`services/defiService.ts`) must implement this single method.
 *
 * Implementations are responsible for:
 *   - authentication with the upstream provider,
 *   - normalising the raw response to `DeFiPosition[]`,
 *   - swallowing transient errors (rate limits, 5xx) and returning [].
 */
export interface IDeFiProvider {
  getPositions(address: string): Promise<DeFiPosition[]>;
}
