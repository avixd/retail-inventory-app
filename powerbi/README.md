# Power BI project

A Power BI project (PBIP) over the same published month-end snapshots as the web app, so a
planner can slice the numbers in Power BI and get the app's answers. All data is simulated.

## What's in it

- **Source:** the app's public snapshot files on GitHub Pages (no credentials). The `AsOf`
  parameter picks the month-end (2025-11-30 to 2026-10-31); `SnapshotBase` points at the
  files, so the model can be repointed at the live API's exports.
- **Semantic model:** a small star. Dimensions: Product (with its ABC-XYZ class), Location,
  Supplier (with its scorecard). Facts: Position (stock and the engine's recommendation),
  Site KPI and Network KPI by month, Forecast by SKU, Forecast Holdout, Policy Replay (one row
  per policy). 25 measures with descriptions, defined as in the
  [KPI catalogue](../docs/backend/metrics.md) and the app's `src/data/decisions.js`.
- **Self-test:** the `Model Checks` table is recalculated on every refresh. For the loaded
  month-end it compares 35 things with the app: every headline measure, every table's row
  count, and four relationship checks (no fact row without its dimension row). Each row says
  PASS or FAIL against a stated tolerance.
- **Report:** six pages that mirror the app: Order today, Inventory & cash, Forecast &
  service, Policy replay, Suppliers, and Model checks (the self-test).

## Generated, not hand-edited

| File | Writes |
|---|---|
| `build_model.py` | The TMDL semantic model, the report, the `.pbip`. Fails the build if a report visual uses a field the model doesn't define |
| `report_pages.py` | The six report pages (called by `build_model.py`) |
| `expected_values.py` | The app's value for every check, from the snapshot files; embedded in `Model Checks` for all 12 month-ends |

Change a script and run `python powerbi/build_model.py`. Lineage tags and report object
names are derived from object names, so regenerating doesn't churn the diff.

## Status: generated and structurally validated, not yet refreshed in Desktop

Checked so far:

- The model definition loads in the Analysis Services object model: 10 tables, 83 columns,
  25 measures, 5 relationships.
- Every field the source queries read exists in all 12 published month-ends, with
  consistent record shapes, and every fact row joins to its dimensions.
- The published files are identical to the ones the expected values come from (same build,
  same SHA-256 per file).
- The report: 33 visuals, every field reference resolves to the model, no visual outside
  its page or overlapping another.

Not checked yet: the DAX has never run against data, and the report has never been opened.
Both happen in one step:

1. Open `RetailInventory.pbip` in Power BI Desktop and refresh. If asked for credentials for
   `https://avixd.github.io/`, choose **Anonymous**.
2. Go to the **Model checks** page. It should read **All 35 checks pass**. Any FAIL row shows
   the app's value, the model's value and the tolerance, so the bug is named for you.

The report is written in the PBIR-Legacy layout the project already used; Desktop converts it
to PBIR the first time you save. If Desktop reports a problem opening a page, the message names
the visual; fix it in `report_pages.py` and regenerate.

## Expected values

The checks for the default month-end, from `python powerbi/expected_values.py 2026-10-31`:

| Check (AsOf = 2026-10-31) | Expected |
|---|---|
| Positions to Order | 39 |
| Positions Out of Stock | 6 |
| Order Value | $118,178 |
| Units to Order | 3,715 |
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
| Error Removed vs Baseline | 16.8% |
| Forecast Bias (holdout) | -6.5% |
| Contribution vs Business · Engine, daily review | $66,169 |
| Inventory Freed vs Business · Engine, daily review | $377,655 |
| Contribution vs Business · Engine, weekly orders | $77,080 |
| Inventory Freed vs Business · Engine, weekly orders | $304,986 |
| Replay Contribution · Business rule of thumb | $2,653,189 |
| Supplier On-time % (weighted) | 84.0% |
| Rows · Product | 60 |
| Rows · Location | 8 |
| Rows · Supplier | 12 |
| Rows · Position | 480 |
| Rows · Site KPI | 96 |
| Rows · Network KPI | 12 |
| Rows · Forecast by SKU | 60 |
| Rows · Forecast Holdout | 1 |
| Rows · Policy Replay | 3 |
| Orphans · Position without Product | 0 |
| Orphans · Position without Location | 0 |
| Orphans · Product without Supplier | 0 |
| Orphans · Site KPI without Location | 0 |

The replay checks set one policy explicitly, because the replay measures are blank by design
when no single policy is in context.
