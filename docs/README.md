# Documentation

Six documents, in reading order. **All data is simulated.** The API and database are built and tested but not deployed; the public site serves month-end snapshots exported from the API.

| # | Document | Answers | Time |
|---|---|---|---|
| 1 | [Project README](../README.md) | The problem, what it does, three honest results | 3 min |
| 2 | [Model card](backend/model-card.md) | What the analytics do, how accurate they are on a holdout and on real Walmart data, what the policy replay shows, where they fail, when not to use them | 6 min |
| 3 | [Metrics](backend/metrics.md) | Every KPI on screen: definition, formula, owner, target | 5 min |
| 4 | [Architecture, as built](architecture.md) | One diagram; how a number gets from the database to the screen | 4 min |
| 5 | [Cost](backend/cost.md) | Free-tier limits and why it can't bill | 3 min |
| 6 | [At 50,000 SKUs](backend/scaling.md) | What survives at real-retailer scale, measured, and what replaces the rest | 4 min |

**Reference:** [decision records](backend/adr/README.md) (14 ADRs) · [data pipeline](backend/data-pipeline.md) · [data dictionary](backend/data-dictionary.md) · [running it locally](backend/local-dev.md)

**Archive:** design-era documents are kept for their reasoning in [archive/](archive/) and [backend/archive/](backend/archive/README.md). They are not maintained and differ from the build in ways listed there.

The backend code is in a private repository (available on request). Security controls and operating procedures are documented internally.
