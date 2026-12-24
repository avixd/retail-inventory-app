# Power BI model

A Power BI project (PBIP) over the same published month-end snapshots as the web app,
so a planner can slice the numbers in Power BI and get the app's answers. All data is
simulated.

- **Source:** the app's public snapshot files on GitHub Pages (no credentials). The
  `AsOf` parameter picks the month-end (2025-11-30 to 2026-10-31); `SnapshotBase` points
  at the files, so the model can be repointed at the live API's exports.
- **Model:** a small star. Dimensions: Product (with its ABC-XYZ class), Location,
  Supplier (with its scorecard). Facts: Position (stock and the engine's recommendation),
  Site KPI and Network KPI by month, Forecast by SKU, Forecast Holdout, Policy Replay
  (one row per policy). 19 measures with descriptions, defined as in the
  [KPI catalogue](../docs/backend/metrics.md) and the app's `src/data/decisions.js`.
- **Generated, not hand-edited:** `build_model.py` writes the TMDL; change it and rerun.

## Status: structurally validated, not yet refreshed in Desktop

The model definition loads cleanly in the Analysis Services object model (9 tables,
75 columns, 19 measures, 5 relationships). It has not yet been opened and refreshed in
Power BI Desktop, so the DAX has not run against data. To check it in one pass:

1. Open `RetailInventory.pbip` in Power BI Desktop and refresh (allow anonymous access
   to `avixd.github.io` if asked).
2. Put each measure in a card and compare with the table below, computed from the same
   files by `expected_values.py` with the same logic. Any difference is a bug in the model.

| Measure (AsOf = 2026-10-31) | Expected |
|---|---|
| Positions to Order | 39 |
| Positions Out of Stock | 6 |
| Order Value | $118,178 |
| Sales at Risk | $20,374 |
| Stock on Hand (units) | 54,739 |
| Stock on Hand (cost) | $1,925,801 |
| Latest Month | 2026-10 |
| Network GMROI | 3.28× |
| Network Turns | 4.88× |
| Network Days of Supply | 74.8 |
| Network Stock-out Rate | 3.4% |
| Forecast WAPE (holdout) | 42.4% |
| Baseline WAPE (holdout) | 50.9% |
| Error Removed vs Baseline | 17% |
| Forecast Bias (holdout) | -6.5% |
| Contribution vs Business · Engine, daily review | +$66,169 |
| Inventory Freed vs Business · Engine, daily review | $377,655 |
| Contribution vs Business · Engine, weekly orders | +$77,080 |
| Inventory Freed vs Business · Engine, weekly orders | $304,986 |
| Replay Contribution · Business rule of thumb | $2,653,189 |
| Supplier On-time % (weighted) | 84.0% |

The two replay measures need one policy in context (a slicer or table on `Policy Replay[Arm]`); with none they are blank by design.
