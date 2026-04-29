# Site Build Report

Generated on: 2026-04-22

## Build Command

```bash
npm run build
```

## Build Result

- Status: Success
- Framework: Next.js 16.2.3 (Turbopack)
- TypeScript check: Passed
- Static generation: 10/10 pages generated
- Environment detected: `.env.local`

## Design Update Applied

- Integrated refreshed visual styling inspired by the new copied design components.
- Updated active dashboard UI layers across all sections: sidebar/nav shell, portfolio header/search, KPI cards, holdings/pnl/tax/activity/nft/settings surfaces, and global background/theme tokens.
- Excluded `DEST_PATH` from TypeScript build scope so copied reference files do not break production builds.

## Build Output (Key Excerpt)

```text
▲ Next.js 16.2.3 (Turbopack)
- Environments: .env.local

Creating an optimized production build ...
✓ Compiled successfully in 3.7s
Running TypeScript ...
Finished TypeScript in 5.0s ...
Collecting page data using 7 workers ...
✓ Generating static pages using 7 workers (10/10) in 335ms
Finalizing page optimization ...
```

## Route Summary

```text
Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /api/fx-rate
├ ƒ /api/nft-portfolio
├ ƒ /api/portfolio
├ ƒ /api/portfolio/pnl
├ ƒ /api/tax-report
└ ƒ /api/wallet-activity
```

- `○` Static prerendered routes
- `ƒ` Dynamic server-rendered routes

## Current Design Screenshots

### Desktop View

![Desktop current design](./screenshots/home-desktop.png)

### Mobile View

![Mobile current design](./screenshots/home-mobile.png)
