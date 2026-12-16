# Retail Inventory Platform: end-to-end overview

A retail inventory "control tower" built as a small production system: a public dashboard on GitHub Pages, a read-only API, a Postgres system of record with an analytics layer, and a pipeline that simulates a multi-site retailer and runs forecasting and replenishment. All data is synthetic. Running cost: **$0** ([cost.md](cost.md)).

This is the **private** backend repository. The dashboard lives in the public [`retail-inventory-app`](https://github.com/avixd/retail-inventory-app) repo and reaches the backend only through the read-only API ([ADR 0006](adr/0006-private-backend-repo.md)).

> **Deployment status:** the database and API below are built and tested in a private repository, but **have not been deployed**. The public site runs entirely on exported JSON snapshots. Neon and Render are the planned hosts, so wording about a live API describes the design.

## How it works

```mermaid
flowchart LR
    subgraph Private["Private repo · GitHub Actions"]
        N["Advance data (manual only)<br/>simulate → load → analytics → DQ checks"]
        CI["CI on every push<br/>lint · unit · end-to-end on Postgres · audits · secret scan"]
        R["API release<br/>migrate, then deploy"]
    end
    subgraph Neon["Neon Postgres (free)"]
        Core[("core: append-only stock ledger,<br/>orders, receipts, transfers")]
        An[("analytics: star schema, forecasts,<br/>replenishment, KPIs")]
    end
    API["FastAPI on Render (free)<br/>GET-only · cached · rate-limited"]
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
3. **The dashboard** opens on an **Executive Summary**: six findings for the month-end (inventory investment, sales at risk, stock-out rate, GMROI, supplier concentration, overdue payables), each compared with the month before and linked to the view that explains it. An **As of** selector in the header shows the business at any of the last twelve month-ends, from snapshots built offline ([ADR 0008](adr/0008-month-end-history-snapshots.md)). The latest month can also come live from the API; a badge shows which ("Snapshot", "History" or "Live").

## Documents

| Document | Answers |
|---|---|
| [panel-review.md](panel-review.md) | **Self-evaluation (CTO · CIO · COO):** rating, the good, bad and ugly, single points of failure, availability, scalability, compliance, data model, holes and next steps |
| [business-review.md](business-review.md) | **Start here (business):** the problem, USP, what the concept implies, real-life applications, honest critique, path to production |
| [option-analysis.md](option-analysis.md) | Which platform, and why |
| [high-level-design.md](high-level-design.md) | Requirements, architecture, data flow |
| [low-level-design.md](low-level-design.md) | Schema, API contract, forecasting and replenishment maths, pipeline, CI/CD (as built) |
| [data-pipeline.md](data-pipeline.md) | **End to end:** generate → ledger → analytics → checks → API/snapshots → screen; trace any number; release new data |
| [metrics.md](metrics.md) | **KPI tree and definitions:** GMROI north star, drivers, guardrails, formulas, owners, data-derived targets (generated from `metrics/metrics.toml`) |
| [data-dictionary.md](data-dictionary.md) | Every table, view and column, generated from the schema's own comments |
| [cost.md](cost.md) | Free-tier limits, usage, guardrails, why it can't bill |
| [adr/](adr/) | Decisions made during the build and why |
| [local-dev.md](local-dev.md) | Running the full stack on one machine, and the test suites |
| [project-plan.md](project-plan.md) | Milestones and status |

## Alignment with good practice

| Area | Practice | Where |
|---|---|---|
| Data modelling | Append-only ledger as the source of truth; stock is derived, never overwritten. Separate star schema for analytics | Migrations 0001-0002 |
| Security | Least-privilege database roles enforced by Postgres, not just code; secrets only in secret stores; defence in depth (GET-only routes + read-only role + read-only transactions) | security.md (internal) |
| Reliability | Transactional, data-quality-gated loads; a fixed cut-off so every visit sees the same, reproducible data; migrations always run before a deploy; static snapshot fallback | `nightly.py`, `api-release.yml` |
| Testing | Unit, integration on real Postgres, end-to-end pipeline in CI, front-end contract tests against a running API | [local-dev.md §6](local-dev.md#6-tests) |
| Supply chain | Lockfiles, locked installs, dependency audits, Dependabot, pinned build image, secret scanning | `ci.yml`, `dependabot.yml` |
| Operability | Structured JSON logs with request IDs, job-run history in the database, runbook and playbooks | `observability.py`, runbook.md (internal) |
| Analytics rigour | Forecasts back-tested against a seasonal-naive baseline and (41.4% vs 52.7% WAPE at 31 Oct 2026). The same back-test chose the models, so this is optimistic; a separate holdout is the next step | [ADR 0003](adr/0003-forecasting-in-numpy.md) |
| Documentation | Decisions recorded as ADRs; designs kept "as built" | [adr/](adr/) |

## Pros, cons and considerations

| | |
|---|---|
| **Pros** | Designed to run on managed infrastructure end to end for $0. Public attack surface is a read-only API over synthetic data. Public site never depends on the backend being awake. Every layer is tested, and the design maps directly to paid tiers. |
| **Cons** | Free-tier cold starts (30-60 s; hidden by the snapshot). Monthly quotas are hard stops, so abuse can pause live data. Data is a fixed historical period, not live operations. Two repositories to keep in step. |
| **Considerations** | Synthetic data means no privacy obligations; real data would need RLS, audit and retention policies. Scaling up means paid tiers (always-on API, longer restore window) rather than redesign. Write paths (raising POs from the UI) exist only as a dev-only admin API and would need authentication before going public. |

## Code map

| Path | What's there |
|---|---|
| `backend/app/` | FastAPI service: config, DB access, response cache, problem+json errors, routes, models |
| `backend/migrations/sql/` | Schema as plain SQL: core, analytics, roles and grants, role limits |
| `pipeline/retail_pipeline/generate/` | Calendar, catalogue and the day-by-day retail simulator |
| `pipeline/retail_pipeline/analytics/` | ABC-XYZ, replenishment (SS/ROP/EOQ) and forecasting engines |
| `pipeline/retail_pipeline/{seed,nightly,dq}.py` | Backfill, manual advance job, data-quality checks |
| `.github/workflows/` | CI, manual data advance, API release, bootstrap (the Pages deploy lives in the public repo) |
