# Archive: design-era documents

These documents were written while the project was being designed and built. They record the reasoning at the time and are kept for that reason, but **they are not maintained and may not match what was built.** Known differences:

- They describe a daily data load; the data is frozen at a cut-off ([ADR 0007](../../adr/0007-frozen-dataset-cut-off.md)).
- They quote forecast accuracy from the selection back-test and a GMROI near 10x, both superseded ([ADR 0014](../../adr/0014-holdout-calibration-policy-replay.md)).
- The low-level design assumes Postgres 17 for the `MAINTAIN` privilege; the build and CI run Postgres 16, where the pipeline role owns the materialised views instead.
- Some describe endpoints and views that were designed but not built, and a sixteen-view dashboard that is now four decision areas.

For the current system, read the [model card](../../model-card.md), [metrics](../../metrics.md), [cost](../../cost.md) and the [decision records](../../adr/README.md).
