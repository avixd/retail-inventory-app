# What changes for a real retailer with 50,000 SKUs

This demo runs 60 SKUs at 8 sites: 480 stock positions. A mid-size retailer with 50,000 SKUs across 3 DCs and 300 stores, each store ranging about a quarter of the catalogue, has roughly **4 million store positions and 150,000 DC positions**: about 8,000 times more. This page says which parts of the design survive that, which don't, and what replaces them. The starting points are measurements from this code, including an end-to-end run of the weekly chain at up to 100,000 series, not estimates.

## Measured on this code (2-core cloud VM)

| Component | Measured | At ~4 million positions | Verdict |
|---|---|---|---|
| Forecasting (back-test of every method + holdout + combination forecast with the promotion lift) | 5.0 ms per series per core, measured end to end on up to 100,000 series (below); all 30,490 M5 series in 33 s on 2 cores without promotions | ~5.6 core-hours: about 10 minutes on 32 cores | **Fine as a weekly batch.** Embarrassingly parallel by store or department |
| Replenishment (safety stock, reorder point, EOQ) | 4.3 µs per position, measured on 100,000 | ~17 seconds on one core | **Not the bottleneck** |
| Postgres history | 394 MB for 480 positions × 730 days, including 12 analysis runs and indexes (~1.1 KB per position-day) | Several terabytes for two years | **Does not survive.** Move history to a lakehouse |
| Policy replay (day-by-day Python simulation) | ~60 s for 480 positions × 2 policies × 182 days | About a week of compute per run | **Does not survive as is.** Replay a stratified sample, then prove it in a store pilot |
| Snapshot export (whole API responses as JSON) | 200 replenishment rows per month | Millions of rows | **Does not survive.** Paged, filtered API over pre-aggregated tables |

## The whole weekly chain, run end to end

`scripts/scale/run.py` runs the production steps in order on a synthetic catalogue (gamma-Poisson weekly demand with shocks, a yearly cycle and promotions, 6 departments): pool the promotion lift by department, forecast every series with back-test and holdout, compute every reorder policy, bulk-load the 8-week forecasts and positions into Postgres with `COPY`, index them, and serve "order today" (the 200 most valuable positions to order). Measured on a 2-core cloud VM:

| Series | Pooled lift | Forecasting (2 cores) | Replenishment | Load into Postgres | "Order today" query | Database | Total |
|---|---|---|---|---|---|---|---|
| 25,000 | 3.6 s | 57.7 s | 0.1 s | 0.4 s | 0.9 ms | 15 MB | 61.8 s |
| 50,000 | 7.2 s | 116.7 s | 0.2 s | 0.8 s | 1.6 ms | 30 MB | 124.8 s |
| 100,000 | 14.4 s | 250.4 s | 0.4 s | 1.5 s | 1.5 ms | 58 MB | 266.7 s |

Every stage grows in a straight line, and the indexed "order today" query stays flat at about 1.5 ms. Projected to 4 million positions from the measured slopes: forecasting 2.9 hours on these 2 cores (about 10 minutes on 32), the pooled lift 10 minutes (it runs on one core, so it is the next thing to parallelise, by department), replenishment 17 seconds, and loading 1 minute for 2.3 GB. The projection is linear because the measurements are; the 4-million run itself has not been done. Not covered by this run: history storage and the policy replay (table above).

## The architecture at that scale

```mermaid
flowchart LR
    POS["POS, ERP, WMS<br/>(daily or intraday)"] --> LAKE[("Lakehouse<br/>Delta/Parquet, partitioned<br/>by date and store")]
    LAKE --> DQ{"Quality gates<br/>per partition"}
    DQ --> FC["Forecast batch<br/>weekly, parallel by store/dept<br/>combination, not selection"]
    DQ --> RP["Replenishment<br/>daily, with order constraints"]
    FC --> RP
    RP --> SRV[("Serving store<br/>exceptions + aggregates")]
    SRV --> API["Read API<br/>paged, filtered, cached"] --> UI["Planner UI<br/>exceptions first,<br/>overrides, approvals"]
    UI -->|"approved orders, overrides"| ERP2["ERP purchase orders"]
```

1. **History moves to a lakehouse.** An append-only ledger is still the right model, but billions of store-SKU-day rows belong in columnar files partitioned by date and store (Delta or Parquet on Fabric, Databricks or similar), processed incrementally: only new partitions each night. Postgres (or the platform's serving layer) keeps what the screens need: current positions, today's exceptions, monthly aggregates.
2. **Forecasting becomes a parallel weekly batch,** partitioned by store or department, and it should **combine methods rather than select one per series**. On real Walmart data a simple combination beat per-series selection in two separate windows, and it is cheaper to compute ([model card](model-card.md#validation-on-real-data-m5-walmart)). Forecast at item-DC level for purchasing and item-store level for allocation, and reconcile the two so DC orders match the sum of store needs.
3. **Replenishment becomes constrained.** The arithmetic is trivial at scale; the business rules are not. Supplier minimums, truck and container fill, joint ordering across a supplier's items, order calendars, shelf capacity and open-to-buy budgets turn independent reorder points into an optimisation per supplier. That needs a solver, not a formula.
4. **Feed forecasts into the reorder point.** Here, replenishment uses trailing 91-day demand. At scale, seasonality and promotions make trailing averages too slow, so safety stock and reorder points should come from the forecast and its error distribution.
5. **The UI is already shaped for scale; the data path is not.** "Order today" shows exceptions ranked by value, which is how planners handle millions of positions. Behind it, the API must page, filter and cache over pre-aggregated tables instead of exporting whole responses.
6. **Planners need a write path.** Accept, change or reject each recommendation, with the reason and an audit trail, then send approved orders to the ERP. Override rates and their accuracy become a KPI in their own right.
7. **Prove value with a pilot, not only a replay.** The replay shows the engine works on simulated demand. A real retailer should run the engine's recommendations in a matched set of stores for a season against control stores, and measure lost sales, inventory and markdowns.
8. **Quality gates run per partition and per feed,** with late or missing data blocking only the affected stores, not the whole run.

## What stays the same

The ledger-first data model, least-privilege read access, tested migrations, the holdout discipline for any accuracy claim, the policy-replay idea (on a sample), exceptions-first screens, and the rule that every number on screen traces to one query.
