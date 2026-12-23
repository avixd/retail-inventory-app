# 0014: True holdout accuracy, benchmark-calibrated economics, and a policy replay

**Date:** 17/12/2026 · **Status:** Accepted · **Supersedes:** the accuracy reporting in [ADR 0003](0003-forecasting-in-numpy.md)

## Context

A review from CIO and CTO viewpoints found three numbers that would not survive scrutiny:

1. **Forecast accuracy (41.4% WAPE vs 52.7% for seasonal naive)** was reported on the same back-test that chose each series' model. The minimum of several noisy scores is biased low (the winner's curse), so the reported accuracy was optimistic by construction.
2. **GMROI of about 10x.** Real retailers report low single digits. The cause was the simulator: every department priced at 2.2-2.8x cost (~58% gross margin), combined with ~7.5 inventory turns.
3. **"Modelled fill" of 99.8% next to a ~5% stock-out rate.** Both were correct, but they measured different things (a formula for the recommended policy vs. the business's actual policy) and the screen did not say so. The observed unit fill rate (sold / demand) was not shown at all.

The review also asked for proof that following the engine pays, rather than a formula claiming it.

## Decision

1. **Holdout.** Model selection uses the history before a 16-week holdout (4 origins x 8 weeks). The chosen model and the seasonal-naive baseline are scored once on the holdout (2 origins x 8 weeks), trained only on data before each origin. Only the holdout is quoted as accuracy, by horizon and by ABC/XYZ class, including where the baseline wins. The selection score is still stored and shown, labelled as optimistic. Migration 0011 stores holdout totals so WAPE pools exactly.
2. **Calibration** (catalogue v4), against cited benchmarks (NYU Stern / Damodaran margins, January 2026; published sector inventory-turn ranges):
   - markups by department (electronics and grocery ~23-31% gross margin, apparel ~49-56%), giving a blended ~40%;
   - a store presentation minimum per product (`merchandising.py`), applied by both the simulated planners and the engine;
   - DC purchases in ~75-day season lots;
   - DC-to-DC rebalancing capped at what the receiving DC needs, counting stock already on order. Without this, a transfer and a season-lot order landed together and overfilled bins; the bin-capacity test caught it.
   Result for the simulated business: gross margin ~40%, turns ~4.9, GMROI ~3.3x.
3. **Policy replay** (`analytics/policy_replay.py`). At every month-end the 182 days before it are replayed twice from the same simulated state, on identical demand (a separate random stream keyed by date): once with the business's rule of thumb, once with the engine's recommendations recomputed daily from trailing data. Both arms are scored on gross margin, lost margin, average inventory, holding cost, ordering cost, unit fill and stock-out days. Published at `/api/v1/analytics/policy-replay` and `policy-replay.json`.

## Consequences

- The quoted forecast accuracy changed (it is the holdout figure on the dashboard and in the model card), and every published month-end was rebuilt.
- GMROI, turns and margins on every screen changed. Old screenshots and the demo video show pre-calibration figures.
- The dashboard shows three fill rates side by side (modelled, replayed, observed) with an explanation.
- The replay makes the engine's value an experiment, not a claim. It is still an experiment on simulated demand: on real demand the effect will differ. The model card says so.
- Each analysis run takes about a minute longer (the replay re-simulates from the seed). This runs offline at release time, so the API is not affected.
