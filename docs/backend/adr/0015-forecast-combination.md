# 0015: Forecast with a combination of three methods, not per-series selection

**Date:** 23/12/2026 · **Status:** Accepted · **Supersedes:** model selection in [ADR 0003](0003-forecasting-in-numpy.md)

## Context

The engine chose one model per series (seasonal naive, SES, Holt-Winters or Croston-SBA) by the lowest error on a 4-origin back-test. Run unchanged on real Walmart data (M5, 30,230 series), it beat seasonal naive by 26%, but a plain 4-week moving average beat it, and adding that average as one more candidate did not help. Four back-test origins are too few to identify the best model for each series reliably.

## Options compared

Four candidates on the same 16-week holdout protocol, in four windows. Weekly WAPE:

| Candidate | M5 test | M5 earlier | Simulation test | Simulation earlier |
|---|---|---|---|---|
| Per-series selection (the engine) | 45.3% | 48.0% | 43.5% | 44.3% |
| Median of SES, 4-week average, last week | 41.2% | 45.7% | 44.8% | 40.3% |
| **Mean of SES, 4-week average, seasonal naive** | **42.4%** | **45.9%** | **43.0%** | **41.0%** |
| Mean of the above plus Holt-Winters | 44.0% | 46.8% | 44.5% | 43.1% |

A decision rule was fixed before the comparison ran: the lowest average error relative to the engine over the two *earlier* windows. It selects the median (score 0.931 vs 0.942 for the mean of three).

## Decision

**Use the mean of SES, the 4-week moving average and seasonal naive,** departing from the pre-set rule, because the median lost to the existing engine on the simulation's test window (44.8% vs 43.5%). The median has no seasonal component, and seasonal demand is the case this engine serves. The mean of three is the only candidate that beats the engine in all four windows.

Every method is still back-tested and its error published, so the combination can be compared with each member.

## Consequences

- **The published holdout figures carry slight optimism.** The method was chosen using all four windows, including the windows now quoted. The model card says so and shows the full table. A clean figure needs weeks not yet seen: the next month-end advance, or another dataset.
- All 12 month-ends were rebuilt. Forecast accuracy figures on the dashboard changed. The policy replay is unaffected: replenishment uses trailing demand, not the forecast.
- The forecast is simpler and cheaper: no Holt-Winters fit is needed for the forecast itself (it is still back-tested for comparison).
- Not tried: weighted combinations, combinations chosen per ABC/XYZ class, or any learned model. Each would need its own untouched window to judge.
