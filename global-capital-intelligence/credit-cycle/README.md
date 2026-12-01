# Global Credit OS

A Vietnamese-first macro credit-cycle dashboard inside Global Capital Intelligence.

## What it monitors
- US Treasury yields: 2Y, 5Y, 10Y, 30Y
- Yield curve: 10Y-2Y and 10Y-3M
- Corporate credit risk: US High Yield OAS and US Corporate OAS
- Bank credit supply/demand: Fed SLOOS tightening standards and stronger loan demand (large/mid-market and small firms)
- Debt repayment: all-loan and business-loan delinquency rates
- Bank credit volume: loans and leases in bank credit
- Risk conditions: VIX and broad USD index
- Money-market/liquidity context: SOFR, Fed assets, ON RRP and reserve balances

## Data pipeline
- Public FRED graph CSV endpoints; no API key is embedded in the browser.
- GitHub Actions refreshes every 6 hours and commits `data/latest.json`.
- Series keep their own observation dates because frequencies and publication lags differ.
- Failed providers preserve the last good series and mark it stale; no synthetic data is generated.

## Important limitations
- Treasury yields are yields, not bond prices.
- FRED macro series are daily/weekly/monthly observations, not tick data.
- SLOOS, default rates, delinquency, private-credit exposures and global cross-border credit are not yet ingested as numeric series; source links and interpretation guidance are provided.
- The regime classifier is a transparent heuristic, not a statistically calibrated recession probability or investment signal. It combines rate/spread stress, SLOOS lending standards/demand and delinquency changes; thresholds are provisional and must be backtested before being used for allocation.
- Liquidity components must not be naively added into one “global liquidity” number.

## Run locally
```bash
node global-capital-intelligence/credit-cycle/scripts/refresh.mjs
```
Then serve the repository over HTTP and open `global-capital-intelligence/credit-cycle/`.

## Next phases
1. Add SLOOS and delinquency/default datasets with provenance and release calendars.
2. Add global sovereign curves and cross-border credit from BIS.
3. Add historical regime backtesting and threshold calibration.
4. Add alert delivery and daily/weekly plain-language reports.
5. Connect risk regime to Capital Allocator as read-only risk context; never place trades automatically.

## Activation
The first data refresh runs automatically when changes land on `main` (push trigger), then every six hours. The workflow is also manually dispatchable from the repository Actions tab. A successful run replaces the empty bootstrap snapshot with provider observations. Check the per-series `status`, `lastUpdated`, and observation dates before treating the dashboard as current.
