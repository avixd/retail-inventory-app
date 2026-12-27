# Retail Inventory Control Tower

**The problem.** In a multi-store retailer, the questions that decide margin are simple to ask and slow to answer: *what will run out, what is it worth, and what should I order today?* The answers usually sit across an ERP, a procurement module and spreadsheets, and are out of date by the time someone pulls them together.

**What this does.** One screen answers those three questions for 60 SKUs across 3 DCs and 5 stores, with the reason, the CAD value and the assumptions behind every order line. Behind it: a simulated retailer, demand forecasting, statistical replenishment, and a replay that tests whether following the recommendations actually pays.

![Order today: what will run out, what it is worth, and what to order](docs/img/order-today.png)

**[Open the app](https://avixd.github.io/retail-inventory-app/)** · Status: **Snapshot** (month-end data exported from the read-only API; the API is built and tested but not deployed) · **All data is simulated.**

## Three results, stated honestly

| Result | Number | How it was measured |
|---|---|---|
| **Following the engine pays in the replay** | **+$66k contribution in 6 months (≈ +$133k a year), with $378k (22%) less inventory**; unit fill 95.1% → 97.2% | The same simulated demand replayed under the business's rule of thumb and this engine. Wins in all 12 month-end windows. Reviewing daily it places about twice as many purchase orders; ordering from each supplier one day a week keeps the gain (+$77k) with 1.6× the orders. With supplier minimums, freight per truck, a buying budget and shelf life applied to every policy (assumed values), weekly ordering still wins: +$80k, in 12 of 12 windows. On simulated demand, so not a savings estimate for a real retailer. |
| **Forecasts beat the naive baseline, on simulated and real data** | **42.4% vs 50.9% WAPE** on a 16-week holdout; on **30,230 real Walmart series (M5): 42.4% vs 61.7%** | The forecast averages three simple methods. On the Walmart data a plain 4-week moving average does almost as well (42.4% in the test window, 1.4 points worse in an earlier one), so the gain over the baseline comes from simple methods, not clever modelling; what this project adds is the test itself (a holdout the method never saw, on real data). Picking one model per series was tried first and lost in all four windows compared. The method was chosen using those windows, so the figures carry slight optimism. The baseline still wins on 32 of 300 series. |
| **The economics are realistic** | **GMROI 3.3×**, turns 4.9, gross margin ~40% | Simulator calibrated to public benchmarks (NYU Stern margins; published sector turn ranges). The first version showed ~10×; that was a calibration error and is fixed, not explained away. |

Full method, failure cases and when not to use it: **[model card](docs/backend/model-card.md)**. What changes at 50,000 SKUs: **[scaling](docs/backend/scaling.md)**.

## What's on screen

Five areas, each opening on the view that answers its question:

| Area | Answers | Detail in tabs |
|---|---|---|
| **Order today** | What will run out, what it's worth, what to order; a worked example including what a week's delay costs | Month-end summary · full replenishment plan |
| **Inventory & cash** | Where money is tied up, what's excess or ageing | Health · stock by site · warehouse reserve · site performance |
| **Forecast & service** | Can I trust the forecast? What service level should I buy? Did the policy work? | Holdout accuracy by horizon and class · service-level trade-off with three fill rates reconciled · policy replay |
| **Suppliers** | Which suppliers earn their volume | Scorecards and spend Pareto · purchase orders |
| **Your data** | What should I order, from my own stock file? | Upload a CSV (or try the sample); the engine plans orders in your browser, with optional supplier minimums, truck fill, budget and shelf life; download the order list |

An **As of** selector replays every view at any of the last twelve month-ends.

### Plan from your own file

**Your data** runs the same replenishment engine as the pipeline (a line-for-line port, tested against the Python on 300 cases) on a CSV you choose. The file is read in your browser and never uploaded: there is no server call and no sign-in. Required columns: `sku`, `on_hand`, `unit_cost`, `lead_time_days`, plus demand as either weekly history (`week_1` … `week_n`) or `avg_daily_demand` and `demand_sd`. Optional: `supplier`, `unit_price`, `on_order`, `pack_size`, `abc`, `shelf_life_days` and more (listed on the page). Download the template or try the sample from the page. Limits: 20,000 rows, 10 MB. One row per item at one site. It applies a demand level you give it (or the average of your weekly history); it does not run the pipeline's forecast or detect trend and season.

## How it's built

```mermaid
flowchart LR
    SIM["Simulator<br/>(private repo)"] --> DB[("Postgres<br/>ledger + analytics")]
    DB --> ENG["Forecasts · reorder points<br/>KPIs · policy replay<br/>11 quality gates"] --> DB
    DB --> API["FastAPI, read-only<br/>SELECT on views only"]
    API --> SNAP["JSON snapshots<br/>+ SHA-256 manifest"]
    SNAP --> UI["React app on GitHub Pages<br/>(this repo)"]
    API -.->|"not deployed"| UI
```

Every number traces to one API endpoint and one database view. For example, the order list is `replenishment.json` = `GET /api/v1/replenishment/recommendations` = `analytics.v_replenishment`. Details: [architecture](docs/architecture.md).

| Layer | Choice |
|---|---|
| Front end | React 19, Vite 8, Recharts 3; views lazy-loaded (first screen ~90 KB of gzipped JavaScript; Lighthouse mobile 95, desktop 100) |
| Back end (private) | Python 3.12, FastAPI, Postgres (17 in CI, 16 locally), numpy/pandas |
| Power BI | A PBIP project over the same published snapshots: 25 measures, six report pages, and a **Model checks** page that compares 35 numbers with the app on every refresh ([powerbi/](powerbi/README.md)). Generated by script and structurally validated; not yet refreshed in Desktop |
| Hosting | GitHub Pages; API and database designed for free tiers ([cost](docs/backend/cost.md)), not deployed |
| Quality gates | Lint, unit tests on the maths and on every published month, `npm audit`, secret scanning, WCAG 2.1 AA audit of every view, click-through tests (every view, the As-of selector, phone widths), 6-hourly production monitor |

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173/retail-inventory-app/  (reads the committed snapshots)
npm run build      # static site in dist/, with the Content-Security-Policy injected
npm run test:unit  # decision maths + every published month-end snapshot
```

Running the backend too: [local-dev](docs/backend/local-dev.md). All documentation: [docs/README.md](docs/README.md).

## Report a problem

Open an issue on this repository with the page, what you did and what you expected. For a problem with your own file, attach a few rows with the numbers changed, not the real file.

## Licence

All rights reserved. Published for **viewing and evaluation only**; see [LICENSE](LICENSE).
