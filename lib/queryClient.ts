"use client";

import { QueryClient } from "@tanstack/react-query";

export const PORTFOLIO_STALE_TIME_MS = 5 * 60 * 1000;
export const PORTFOLIO_GC_TIME_MS = 10 * 60 * 1000;

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: PORTFOLIO_STALE_TIME_MS,
        gcTime: PORTFOLIO_GC_TIME_MS,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        refetchOnMount: false,
        retry: 1,
      },
    },
  });
}
