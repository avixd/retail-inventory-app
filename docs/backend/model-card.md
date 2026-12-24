# Model card: forecasting, replenishment and the policy replay

One page on what the analytics do, on what data, how well, where they fail, and when not to use them. Figures are for the 31 Oct 2026 month-end unless stated. **All data is simulated.**

## What it does

| Engine | Method | Output |
|---|---|---|
| Classification | ABC on trailing 12-month revenue (80/15/5%); XYZ on the coefficient of variation of 26 weeks of demand (X < 0.5 ≤ Y ≤ 1.0 < Z) | Class per SKU; sets the target service level (A 98%, B 95%, C 90%) |
| Forecasting | Per store × SKU, weekly. The forecast is the mean of three methods: simple exponential smoothing, the 4-week moving average and seasonal naive ([ADR 0015](adr/0015-forecast-combination.md)). Holt-Winters and Croston-SBA are back-tested for comparison. Promotions modelled as a lift on base demand, estimated per department ([ADR 0016](adr/0016-promotion-lift-by-department.md)). Trained on demand = sales + lost sales | 8-week forecast with an 80% interval |
| Replenishment | Continuous review. Safety stock = z × √(L·σ<sub>d</sub>² + d̄²·σ<sub>L</sub>²) from 91 days of demand and the supplier's actual lead times; reorder point = d̄·L + safety stock, never below a store's display minimum; order = max(EOQ, back to the reorder point plus a week), rounded to pack size | Order recommendation per position |
| Policy replay | Same simulated demand, two policies: the business's rule of thumb vs this engine, over the 182 days before each month-end | Contribution, inventory, fill and stock-out difference |

## Data

- **Simulated, not real.** A seeded, deterministic simulation of a Canadian specialty retailer: 60 SKUs in 6 departments, 3 DCs, 5 stores, 12 suppliers, 24 months to 31 Oct 2026. Demand has weekday and seasonal patterns, holidays, promotions, trend, product-level weekly shocks (50% steady, 32% variable, 18% erratic SKUs), and gamma-Poisson daily noise. Suppliers have realistic lateness, partial deliveries and defects. Costs rise yearly; prices follow with partial pass-through.
- **Calibrated to public benchmarks** so the economics are plausible ([ADR 0014](adr/0014-holdout-calibration-policy-replay.md)):

| Measure | This simulation | Benchmark |
|---|---|---|
| Gross margin | ~40% blended (electronics, grocery ~23-31%; apparel ~49-56%) | Apparel 56.9%, general electronics 26.8% (NYU Stern / Damodaran, Jan 2026) |
| Inventory turns | 4.9 (75 days of supply) | Specialty apparel ~4.4; apparel 3-6, consumer electronics 5-8 (published sector ranges) |
| GMROI | 3.3× | Rule of thumb ~2-3; sector averages ~1.9 (footwear) to ~3.4 (pet supplies) |

The first version priced every department at 2.2-2.8× cost and turned stock ~7.5 times a year, giving a GMROI near 10×. It is recalibrated, not explained away.

## Accuracy: the holdout

The forecast is **scored** once on a 16-week holdout at the end of the history, forecast from 2 origins trained only on earlier weeks.

| | The forecast (combination) | Seasonal naive (same week last year) |
|---|---|---|
| **WAPE, 16-week holdout, 300 store series** | **42.4%** | 50.9% |
| Bias (positive = over-forecasting) | −6.5% | −6.2% |
| WAPE on the back-test before the holdout | 41.6% | 52.1% |

- The forecast removes about **17% of the baseline's error** on the holdout.
- **Read with care:** the combination was chosen by comparing methods on several windows, including this holdout ([ADR 0015](adr/0015-forecast-combination.md)), and the promotion lift estimator was chosen the same way ([ADR 0016](adr/0016-promotion-lift-by-department.md)), so the figure carries slight optimism. A clean figure needs weeks no comparison has seen.
- **History of this number:** first published as 41.4% vs 52.7%, measured on the back-test that also chose each series' model (optimistic). The true holdout for that per-series selection was 43.5%. The combination improves on it slightly here, and clearly on real Walmart data (below).
- Across the 12 month-ends the holdout gain ranges from **3%** (Nov 2025, with only one season of history) to **23%**.
- **The baseline does better on 32 of 300 series,** and on the BZ class as a whole (5 series: 130.7% vs 81.4%). Error is highest on erratic (Z) demand at every revenue level: 97-131% WAPE, against 28-35% for steady (X) items.
- Error by weeks ahead: 38.4% one week out, 41-49% at 5-8 weeks.
- Both the forecast and the baseline under-forecast by about 6% on the holdout (−6.5% for the forecast), outside the ±5% target in the [KPI catalogue](metrics.md). **Tested and left alone:** in an earlier 16-week window the same forecast is unbiased on both the simulation (+0.4%) and real Walmart data (−0.4%), and the last 16 weeks show −6% on both. Demand rises into those weeks and backward-looking methods lag it, so it is a timing effect of that period rather than a standing bias. Three corrections were tried under a rule fixed in advance; all made the earlier window worse, so none was adopted (experiment and results: `scripts/bias/` in the backend repository).

## Validation on real data (M5, Walmart)

The forecasting code on real demand: the M5 competition data, 30,490 Walmart item-store series (foods, household, hobbies; 10 stores in 3 states). Same protocol as above: weekly, the last 104 weeks per series, models chosen before a 16-week holdout and scored once on it. 30,230 series had enough history to score. Method and reproduction: `scripts/m5/` in the backend repository.

| Method, 16-week holdout, weekly WAPE | Test window (last 16 weeks) | Confirmation window (earlier, separate) |
|---|---|---|
| Per-series model selection (the engine before ADR 0015) | 45.3% | 48.0% |
| Seasonal naive (same week last year) | 61.7% | 63.9% |
| Last week | 46.2% | 50.8% |
| 4-week moving average | 42.4% | 47.3% |
| Per-series selection with the 4-week average added as a candidate | 45.4% | 48.2% |
| Combination: median of SES, 4-week average, last week | 41.2% | 45.7% |
| **Combination: mean of SES, 4-week average, seasonal naive (the engine now)** | **42.4%** | **45.9%** |

What this shows:

- **Plainly: on real data the forecast is barely better than a 4-week moving average:** tied in the test window (42.4% each), 1.4 points better in the confirmation window (45.9% vs 47.3%). The value of this work is the evaluation, a holdout on 30,000 real series, not a clever model. Anyone adopting the forecast should expect roughly moving-average accuracy.

- **Per-series selection beat the seasonal-naive baseline on real data, by 26%,** and was less biased (−3.6% vs −11.4%). It beat the baseline in every category (44-49% WAPE) and every ABC/XYZ class, from 33% WAPE for steady A items to 79% for erratic C items.
- **A plain 4-week moving average beat it.** So did simple combinations of three methods, in both windows: the mean now used has **7% and 4% less error**. Adding the moving average as one more candidate does not help. The weakness is per-series *selection*: four back-test origins are too few to pick a winner reliably, so it picked simple exponential smoothing for 70% of series and sometimes picked wrong. This is the well-known result that combining forecasts usually beats selecting one.
- **The holdout protocol earns its place:** on M5 the selection back-test (42.7%) overstated the holdout error (45.3%) by 2.6 points.
- **Not comparable with the M5 leaderboard.** The competition scored 28 days of daily forecasts with a weighted scaled error across 12 aggregation levels. This is weekly WAPE at item-store level.

**Adopted ([ADR 0015](adr/0015-forecast-combination.md)):** checked on the simulation first. The median above, the best on M5, lost to per-series selection on the simulation's seasonal test window (44.8% vs 43.5%) because it has no seasonal member. The mean of SES, the 4-week average and seasonal naive (42.4% and 45.9% on M5) beat per-series selection in all four windows, so it is now the forecast.

## Does following it pay? The policy replay

Over the 182 days to 31 Oct 2026, on identical demand:

| | Business rule of thumb | This engine | Difference |
|---|---|---|---|
| Contribution (margin − holding − ordering) | $2.65M | $2.72M | **+$66k (≈ +$133k a year)** |
| Average inventory at cost | $1.73M | $1.36M | **$378k less (−22%)** |
| Margin lost to stock-outs | $145k | $101k | $44k kept |
| Unit fill (sold ÷ demand) | 95.1% | 97.2% | +2.1 pts |
| Store-days out of stock | 2.5% | 1.5% | −1.1 pts |
| Purchase orders placed | 296 | 631 | **2.1× as many** (smaller, more frequent orders) |
| Ordering cost | $31k | $56k | $25k more, counted in contribution |

The engine wins in all 12 replay windows: +$52k to +$93k contribution and $236k-$439k less inventory per 182 days.

**The cost a buyer feels, and the fix.** Reviewing daily, the engine roughly doubles the number of purchase orders. Their fixed cost ($75 per purchase order, $10 per store transfer) is in the contribution figure, but the buying team's time is not. So the replay runs a third arm: the same engine, ordering from each supplier on **one fixed day a week**, with safety stock covering the lead time plus the week to the next order day.

| 182 days to 31 Oct 2026 | Business rule of thumb | Engine, daily review | Engine, weekly orders |
|---|---|---|---|
| Contribution vs business | | +$66k | **+$77k** |
| Average inventory at cost | $1.73M | $1.36M | $1.43M (**$305k less** than business) |
| Unit fill | 95.1% | 97.2% | 97.5% |
| Purchase orders placed | 296 | 631 | **447** |

Across the 12 windows, ordering weekly beats the business in all 12 and the daily engine in 10, with **1.6× the business's purchase orders instead of 2.2×**, and gives back about $60k of the inventory saving ($168k-$363k less than the business instead of $236k-$439k). The saving survives a realistic ordering rhythm. Supplier minimum order values and truck fill are still not modelled.

Three fill rates, reconciled: the **modelled** rate (99.75%) is a formula that assumes the policy is followed exactly, demand over the lead time is normal, and orders are the economic quantity. The **replayed** rate (97.2%) runs the same policy day by day with real lead-time variability and partial deliveries. The **observed** rate (95.1%) is the business as it runs today. Only the last two are outcomes.

## Failure cases

- **Erratic demand (Z):** forecasts are poor, and on BZ the baseline wins. Treat Z positions as safety-stock problems, not forecasting problems.
- **New products** with under 24 weeks of history get no holdout score; those with under a season fall back to recent averages.
- **Not modelled:** price elasticity, cannibalisation, supplier minimum order values, truck fill, budget limits, shelf-life, size curves within a style. (A weekly ordering rhythm per supplier is modelled, in the replay.)
- **The promotion lift is only tested on simulated data.** Estimated per department and shrunk towards the network ([ADR 0016](adr/0016-promotion-lift-by-department.md)), it now pays: in promotion weeks the forecast scores 35.7% with the lift and 38.6% without it (back-test, 31 Oct 2026), and it helps at all 12 month-ends. The earlier per-series estimate made promotion weeks worse (40.2%). The simulator gives every product the same true lift, which flatters any pooled estimate, and M5 has no promotion calendar, so the lift is unchecked on real data.
- **Replenishment uses trailing averages, not the forecasts.** Feeding forecasts into the reorder point is the obvious next step and is not done.
- **The DC lost-sale cost is an upper bound.** A DC shortage is valued like a lost store sale.

## When not to use it

- **As a savings estimate for a real retailer.** The replay proves the engine works on demand that behaves like this simulation's. Real demand, real supplier behaviour and planner overrides will change the size of the effect, possibly its sign. Run it on your own history first.
- For fashion or seasonal one-shot buys (no replenishment cycle), perishables, or made-to-order items.
- Anywhere a single SKU-location decision is large enough to deserve a planner's judgement: the engine has no override workflow.
