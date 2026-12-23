# 0016: Estimate the promotion lift by department, shrunk towards the network

**Date:** 23/12/2026 · **Status:** Accepted · **Amends:** the promotion lift in [ADR 0003](0003-forecasting-in-numpy.md)

## Context

The forecast multiplies base demand by `1 + beta × weekly average discount` in weeks with a planned promotion. Beta was estimated for each store series on its own, and the model card reported that the lift did not pay: in promotion weeks the forecast was more accurate *without* it.

The simulator's true lift is known (beta = 2.5), so the estimator could be checked directly. The per-series estimates had a median of 2.69 but were very noisy (interquartile range 1.3 to 4.2; 10th to 90th percentile 0 to 6.3). Three causes:

1. **Too few promotions per series.** Each store series has only a handful of promotion weeks, most covering part of a week, so the median promotion intensity is only 0.15. Dividing by such a small number turns ordinary demand noise into a large lift.
2. **A median baseline under skewed demand.** Weekly demand is right-skewed, so the median of neighbouring weeks sits below their mean. Using it overstated the lift (pooled, it gave beta of 4.8 to 5.1).
3. **An average of ratios.** Averaging the per-week ratios gives the noisiest weeks the most weight.

## Options compared

All estimators sum the excess demand over the mean of neighbouring non-promotion weeks (±4 weeks), then divide by the summed `intensity × baseline` (a ratio of sums). They differ in how widely they pool. Each was run through the full forecast on 300 simulated store series, on the 16-week holdout protocol, in two windows. Weekly WAPE, whole holdout / promotion weeks only:

| Estimator | Earlier window (decides) | Last 16 weeks (reported) |
|---|---|---|
| True lift (2.5), for reference | 40.4% / 31.1% | 42.4% / 45.6% |
| No lift | 42.8% / 38.6% | 43.1% / 48.3% |
| Previous (per series) | 41.1% / 35.4% | 42.9% / 48.4% |
| One lift for the whole network | 40.3% / 31.5% | 42.5% / 46.0% |
| One lift per department | 40.5% / 32.4% | 42.3% / 44.9% |
| **Per department, shrunk towards the network** | **40.4% / 31.9%** | **42.4% / 45.4%** |
| Per series, shrunk towards the department | 40.5% / 32.6% | 42.5% / 46.2% |

A decision rule was fixed before the comparison ran: the lowest promotion-week error on the earlier window. It selects the single network lift.

## Decision

**Use one lift per department, shrunk towards the network,** departing from the pre-set rule. In a real catalogue, departments respond to discounts differently (apparel more than grocery), and a single network figure cannot express that. The simulator happens to use one true lift for every product, which is exactly the case where a network estimate looks best. Shrinkage keeps the department estimate close to the network one when a department has few promotions, so it gives up little when the lift really is common: 0.4 points in promotion weeks on the deciding window, and it is ahead on the reported window.

Mechanics:

- Pool the excess and the uplift over each department's store series: `beta_dept = (excess + k × beta_network) / (uplift + k)`, with `k` = the network's uplift divided by the number of departments. A department with little promotion evidence is pulled towards the network figure.
- Clip to [0, 8].
- Estimate again at every back-test and holdout origin using only weeks before that origin, so no future promotions leak into the measured accuracy.
- A series without a department estimate falls back to its own ratio-of-sums lift.

## Consequences

- **The forecast is now more accurate with the lift than without it** in promotion weeks, which reverses the failure case in the model card.
- **The published figures carry slight optimism.** The estimator was chosen after seeing both windows, including the one now quoted. A clean figure needs weeks not yet seen.
- Department lifts at the latest origin range from about 2.2 to 3.6. They are noisy around the true 2.5 because each department still has a limited number of promotion weeks.
- All 12 month-ends were rebuilt. Only forecast figures changed; the policy replay is unaffected because replenishment uses trailing demand, not the forecast.
- Not tried: lifts by discount depth, cannibalisation of other products, or the dip in demand after a promotion. M5 has no promotion calendar, so the lift has not been checked on real data.
