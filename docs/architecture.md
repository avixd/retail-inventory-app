# Architecture, as built

Two repositories. This one is the public dashboard. The private backend holds the Postgres schema, the read-only API, and the pipeline that simulates the business and runs the analytics. **The API is built and tested but not deployed:** the public site serves month-end snapshots that the API exported. All data is simulated.

```mermaid
flowchart LR
    subgraph Private["Backend repo (private) · runs at release time"]
        SIM["Simulator<br/>24 months, 60 SKUs, 8 sites<br/>seeded, deterministic"] --> DB[("Postgres<br/>append-only stock ledger<br/>analytics views")]
        DB --> ENG["Analytics engines<br/>ABC/XYZ · forecasts + holdout<br/>reorder points · KPIs<br/>policy replay"]
        ENG --> DB
        DB --> DQ{"11 data-quality gates<br/>any error rolls back"}
        DB --> API["FastAPI, read-only<br/>role can only SELECT<br/>analytics views"]
        API --> EXP["export_snapshot<br/>calls the API in-process<br/>writes JSON + SHA-256 manifest"]
    end
    subgraph Public["This repo (public)"]
        SNAP["public/snapshot/<br/>12 month-ends"] --> SPA["React SPA<br/>4 decision areas<br/>lazy-loaded views"]
        SPA --> GHP["GitHub Pages"]
    end
    EXP -->|"scripts/release-data.sh<br/>reviewed, then committed"| SNAP
    API -.->|"optional live mode<br/>(not deployed)"| SPA
```

## How a number gets to the screen

1. The **simulator** generates the business day by day: sales (demand capped by stock; the shortfall is recorded as lost units), purchase orders, receipts, transfers, invoices. It writes only facts that have already happened into an append-only ledger.
2. The **analytics engines** read the ledger and write their outputs with a run id: classification, weekly forecasts with a 16-week holdout, statistical reorder points, monthly KPIs, and the policy replay ([model card](backend/model-card.md)).
3. **Data-quality gates** run in the same transaction. If any error-level gate fails, the whole load rolls back, so published numbers only exist if every gate passed.
4. The **API** reads only `analytics.v_*` views through a role that can only `SELECT`.
5. **`export_snapshot`** calls every API endpoint in-process and saves the responses with a SHA-256 manifest. A snapshot file is byte-for-byte what the API returned. The front-end tests check every month's files against its manifest.
6. The **dashboard** loads a month's files. Every view states which file it reads, and the header badge says whether the numbers come from a snapshot or a live API.

To trace a number: the "Order today" list comes from `replenishment.json` = `GET /api/v1/replenishment/recommendations` = `analytics.v_replenishment` over `analytics.replenishment_recommendation` for the latest run.

## Front end

- **Four decision areas** (`src/App.jsx`), each opening on the view that answers its question, with supporting detail in tabs: Order today, Inventory & cash, Forecast & service, Suppliers.
- **Lazy loading:** every view is a separate chunk (`React.lazy`). The first screen loads about 230 KB of JavaScript (73 KB gzipped). The charting library (430 KB) loads only with a view that draws a chart.
- **Decision maths lives in pure functions** (`src/data/decisions.js`, `planning.js`, `summary.js`) with hand-worked unit tests, so every figure has one source and the same code runs for every month-end.
- **Snapshot first, always.** The site works with no backend. If a build is given an API URL, the latest month switches to live data when the API answers, and the badge says so.
- **Security:** a Content-Security-Policy meta tag (scripts only from the site itself; network only to the site and the configured API), no secrets in the client, view-only actions on the public build.
- **Quality gates in CI:** lint, unit tests (maths and every published snapshot), `npm audit`, production build, secret scanning (gitleaks), and a WCAG 2.0/2.1 A+AA audit of every view and tab (axe-core). A scheduled monitor checks the live site every six hours and opens an issue on failure.

## Backend (private repo)

- **Postgres 17** in CI and in the data-release workflow; **16** for local development (bundled with `pgserver`). Migrations, the pipeline and the API tests run on both.
- **Least privilege:** `app_reader` can only `SELECT` from analytics views; `etl_runner` can append facts and write model outputs. Roles are created by SQL migrations, never by hand.
- **One command from source to published data:** `scripts/release-data.sh` migrates a local database, rebuilds 24 months of history, analyses and exports 12 month-ends, and runs the front-end tests on the result. Nothing is committed automatically.
- **Frozen data:** the dataset stops at 31 Oct 2026 and nothing advances it on a schedule ([ADR 0007](backend/adr/0007-frozen-dataset-cut-off.md)).

## What is not built

- No deployed API or database. The hosting design ($0 tiers) is in [cost](backend/cost.md).
- No sign-in and no write path. Actions on the public site are disabled.
- No real retailer data. The [model card](backend/model-card.md) says what that means for the results.
