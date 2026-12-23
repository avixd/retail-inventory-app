# Retail Inventory Platform: end-to-end overview

A retail inventory "control tower" built as a small production system: a public dashboard on GitHub Pages, a read-only API, a Postgres system of record with an analytics layer, and a pipeline that simulates a multi-site retailer and runs forecasting and replenishment. All data is synthetic. Running cost: **$0** ([cost.md](cost.md)).

**Status (23 Dec 2026, project closed):** the API and database are built and tested locally and in CI, **not deployed**, by choice: the public dashboard serves month-end snapshots exported from the API, which keeps it at $0 with nothing to keep awake. The diagram below is the hosting design, ready if a live API is ever wanted.

This is the **private** backend repository. The dashboard lives in the public [`retail-inventory-app`](https://github.com/avixd/retail-inventory-app) repo and reaches the backend only through the read-only API ([ADR 0006](adr/0006-private-backend-repo.md)).

## How it works

```mermaid
flowchart LR
    subgraph Private["Private repo · GitHub Actions"]
        N["Advance data (manual only)<br/>simulate → load → analytics → DQ checks"]
        CI["CI on every push<br/>lint · unit · end-to-end on Postgres · audits · secret scan"]
        R["API release (manual only)<br/>migrate, then deploy"]
    end
    subgraph Neon["Neon Postgres (free) · planned"]
        Core[("core: append-only stock ledger,<br/>orders, receipts, transfers")]
        An[("analytics: star schema, forecasts,<br/>replenishment, KPIs")]
    end
    API["FastAPI on Render (free) · planned<br/>GET-only · cached · rate-limited"]
    subgraph Public["Public repo · GitHub Pages"]
        Site["React dashboard<br/>snapshot first, then live"]
    end
    N -- "etl_runner role" --> Core --> An
    R -- "owner role (migrations)" --> Neon
    API -- "app_reader role (SELECT on views)" --> An
    Site -- "HTTPS GET" --> API
    N -- "dispatch deploy" --> Site
```

1. **The data is frozen at a cut-off date (31 Oct 2026).** Twenty-four months of history were simulated day by day (sales, purchase orders, receipts, transfers) into an append-only stock ledger, then the analytics layer, 300 SKU-location forecasts and reorder points were computed. Eleven data-quality checks gate every load; any failure rolls it back. Nothing changes the database on a timer or on deploy; moving the cut-off is a deliberate, manual step ([ADR 0007](adr/0007-frozen-dataset-cut-off.md)).
2. **The API** serves the analytics layer, read-only, with ETags, a 15-minute response cache and gzip.
3. **The dashboard** has four decision areas. It opens on **Order today**: what will run out, what it is worth and what to order, with a worked example. The other areas are **Inventory & cash** (working capital, health, stock by site, warehouse reserve, site performance), **Forecast & service** (holdout accuracy, the service-level trade-off and the policy replay) and **Suppliers** (scorecards, spend and purchase orders). The month-end summary (six findings, each compared with the month before) is a tab under Order today. An **As of** selector in the header shows the business at any of the last twelve month-ends, from snapshots built offline ([ADR 0008](adr/0008-month-end-history-snapshots.md)). A badge shows where the numbers come from: "Snapshot", "History" (a past month-end) or "Live" (only if a build is given an API URL).

## Documents

Read these, in this order:

| # | Document | Answers |
|---|---|---|
| 1 | [model-card.md](model-card.md) | What the analytics do, on what data, how accurate (16-week holdout, and on real Walmart data), what following the engine pays in the policy replay, where it fails, when not to use it |
| 2 | [metrics.md](metrics.md) | KPI tree and definitions: GMROI north star, drivers, guardrails (generated from `metrics/metrics.toml`) |
| 3 | [data-pipeline.md](data-pipeline.md) | Generate → ledger → analytics → checks → API → snapshots → screen; how to trace any number |
| 4 | [cost.md](cost.md) | Free-tier limits and why it can't bill |
| 5 | [scaling.md](scaling.md) | What changes at 50,000 SKUs: measured throughput, what survives, what replaces the rest |
| 6 | [adr/](adr/README.md) | Decisions made during the build and why |

Reference, not reading: [data-dictionary.md](data-dictionary.md) (every table and column, generated) · [local-dev.md](local-dev.md) (run the stack and the tests).


Design-era documents (business review, option analysis, high- and low-level design, project plan, self-review) are in [archive/](archive/README.md). They are kept for their reasoning, are not maintained, and differ from the build in ways listed there.

## Alignment with good practice

| Area | Practice | Where |
|---|---|---|
| Data modelling | Append-only ledger as the source of truth; stock is derived, never overwritten. Separate star schema for analytics | Migrations 0001-0002 |
| Security | Least-privilege database roles enforced by Postgres, not just code; secrets only in secret stores; defence in depth (GET-only routes + read-only role + read-only transactions) | security.md (internal) |
| Reliability | Transactional, data-quality-gated loads; a fixed cut-off so every visit sees the same, reproducible data; migrations always run before a deploy (the release is started by hand); static snapshot fallback | `nightly.py`, `api-release.yml` |
| Testing | Unit, integration on real Postgres, end-to-end pipeline in CI, front-end contract tests against a running API (local; none is deployed) | [local-dev.md §6](local-dev.md#6-tests) |
| Supply chain | Lockfiles, locked installs, dependency audits, Dependabot, pinned build image, secret scanning | `ci.yml`, `dependabot.yml` |
| Operability | Structured JSON logs with request IDs, job-run history in the database, runbook and playbooks | `observability.py`, runbook.md (internal) |
| Analytics rigour | Forecast scored once on a 16-week holdout: 42.4% vs 50.9% WAPE for seasonal naive; promotion lift pooled by department. Economics calibrated to public benchmarks. Engine value tested by a policy replay | [model-card.md](model-card.md), [ADR 0014](adr/0014-holdout-calibration-policy-replay.md) |
| Documentation | Decisions recorded as ADRs; designs kept "as built" | [adr/](adr) |

## Pros, cons and considerations

| | |
|---|---|
| **Pros** | Designed for real, managed free-tier infrastructure at $0 (not yet deployed). Public attack surface is a read-only API over synthetic data. Public site never depends on the backend being awake. Every layer is tested, and the design maps directly to paid tiers. |
| **Cons** | Free-tier cold starts (30-60 s; hidden by the snapshot). Monthly quotas are hard stops, so abuse can pause live data. Data is a fixed historical period, not live operations. Two repositories to keep in step. |
| **Considerations** | Synthetic data means no privacy obligations; real data would need RLS, audit and retention policies. Scaling up means paid tiers (always-on API, longer restore window) rather than redesign. Write paths (raising POs from the UI) exist only as a dev-only admin API and would need authentication before going public. |

## Close-out

The project closed on 23 Dec 2026 with the data frozen at 31 Oct 2026. Known gaps, left open on purpose:

| Gap | Why it stays open | Where |
|---|---|---|
| The API is not deployed | The snapshot site needs no backend and costs $0; the hosting design is ready | [cost.md](cost.md) |
| Holdout forecast bias is −6.5%, outside the ±5% target | Found at close-out; the back-test shows −0.9% | [model card](model-card.md) |
| The promotion lift is checked only on simulated data | M5 has no promotion calendar | [ADR 0016](adr/0016-promotion-lift-by-department.md) |
| The engine places about twice as many purchase orders | Fixed order cost is counted; buyer time is not | [model card](model-card.md) |
| The site monitor pauses after 60 days without repository activity | GitHub's rule for scheduled workflows in public repositories; re-enable it from the Actions tab | [ADR 0012](adr/0012-monitoring-and-accessibility.md) |

## Code map

| Path | What's there |
|---|---|
| `backend/app/` | FastAPI service: config, DB access, response cache, problem+json errors, routes, models |
| `backend/migrations/sql/` | Schema as plain SQL: core, analytics, roles and grants, role limits |
| `pipeline/retail_pipeline/generate/` | Calendar, catalogue and the day-by-day retail simulator |
| `pipeline/retail_pipeline/analytics/` | ABC-XYZ, replenishment (SS/ROP/EOQ), forecasting with a holdout, and the policy replay |
| `pipeline/retail_pipeline/{seed,nightly,dq}.py` | Backfill, manual advance job, data-quality checks |
| `.github/workflows/` | CI, manual data advance, API release, bootstrap (the Pages deploy lives in the public repo) |
