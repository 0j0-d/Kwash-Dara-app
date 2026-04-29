import type { DeFiPosition, IDeFiProvider } from "@/types/defi";

/**
 * Stub adapter for SonarWatch's enterprise DeFi positions API.
 *
 * SonarWatch has the deepest Solana DeFi coverage (Meteora, Kamino, Marinade,
 * Drift, etc.) and is the natural fallback / supplement for `ZerionProvider`.
 * Wiring it through the same `IDeFiProvider` contract means the hub
 * (`services/defiService.ts`) can swap providers — or fan out to multiple —
 * without any changes to consumers.
 */
export class SonarWatchProvider implements IDeFiProvider {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async getPositions(_address: string): Promise<DeFiPosition[]> {
    // TODO: Implement Enterprise SonarWatch API when budget allows.
    return [];
  }
}
