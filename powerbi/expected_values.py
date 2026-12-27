"""Expected value of every check in the Power BI model, computed straight from the
published snapshot files with the same logic as the DAX.

The same numbers are generated into the model's `Model Checks` table (build_model.py),
so the model compares itself with the app on every refresh. Run this to see them:

    python powerbi/expected_values.py [2026-10-31]      # prints a Markdown table
"""

import json
import sys
from pathlib import Path

SNAPSHOT_ROOT = Path(__file__).resolve().parent.parent / "public" / "snapshot"

# Replay arms as named in the model's Policy Replay table (key in policy-replay.json, label).
ARMS = (("business", "Business rule of thumb"), ("engine", "Engine, daily review"),
        ("engineWeekly", "Engine, weekly orders"))


def month_ends() -> list[str]:
    return json.loads((SNAPSHOT_ROOT / "index.json").read_text(encoding="utf-8"))["months"]


def compute(as_of: str) -> list[tuple[str, float, str]]:
    """Checks for one month-end as (check, expected, kind); kind sets display and tolerance:
    count, money, ratio, multiple, days or month (yyyymm)."""
    snap = SNAPSHOT_ROOT / as_of

    def load(name: str):
        return json.loads((snap / name).read_text(encoding="utf-8"))

    dataset = load("dataset.json")
    products = {p["sku"]: p for p in dataset["products"]}
    positions = load("replenishment.json")["items"]
    to_order = [r for r in positions if r["status"] in ("OUT", "BELOW_ROP") and r["recommendedQty"] > 0]
    network_rows = load("kpis-network.json")
    network = sorted(network_rows, key=lambda r: r["month"])[-1]
    accuracy = load("forecast-accuracy.json")
    holdout = accuracy["holdout"]
    replay = load("policy-replay.json")
    suppliers = load("scorecard.json")
    arms = [(key, label) for key, label in ARMS if replay.get(key)]

    checks: list[tuple[str, float, str]] = [
        ("Positions to Order", len(to_order), "count"),
        ("Positions Out of Stock", sum(r["status"] == "OUT" for r in to_order), "count"),
        ("Order Value", sum(r["recommendedValue"] for r in to_order), "money"),
        ("Units to Order", sum(r["recommendedQty"] for r in to_order), "count"),
        ("Sales at Risk", sum(max(0, r["avgDailyDemand"] * r["leadTimeMean"] - r["onHand"])
                              * products[r["sku"]]["unitPrice"] for r in to_order), "money"),
        ("Stock on Hand (units)", sum(max(0, r["onHand"]) for r in positions), "count"),
        ("Stock on Hand (cost)", sum(max(0, r["onHand"]) * products[r["sku"]]["unitCost"] for r in positions), "money"),
        ("Latest Month", int(network["month"][:4]) * 100 + int(network["month"][5:7]), "month"),
        ("Network GMROI", network["gmroi"], "multiple"),
        ("Network Turns", network["turns"], "multiple"),
        ("Network Days of Supply", network["daysOfSupply"], "days"),
        ("Network Stock-out Rate", network["stockoutRate"], "ratio"),
        ("Forecast WAPE (holdout)", holdout["chosenWape"], "ratio"),
        ("Baseline WAPE (holdout)", holdout["baselineWape"], "ratio"),
        ("Error Removed vs Baseline", (holdout["baselineWape"] - holdout["chosenWape"]) / holdout["baselineWape"], "ratio"),
        ("Forecast Bias (holdout)", holdout["chosenBias"], "ratio"),
    ]
    if replay.get("available"):
        business = replay["business"]
        for key, label in arms[1:]:
            arm = replay[key]
            checks.append((f"Contribution vs Business · {label}", arm["contribution"] - business["contribution"], "money"))
            checks.append((f"Inventory Freed vs Business · {label}", business["avgInventoryCost"] - arm["avgInventoryCost"], "money"))
        checks.append(("Replay Contribution · Business rule of thumb", business["contribution"], "money"))
    weights = sum(s["posReceived"] for s in suppliers)
    checks.append(("Supplier On-time % (weighted)", sum(s["onTimePct"] * s["posReceived"] for s in suppliers) / weights / 100, "ratio"))

    # Did every table load in full, and does every fact row find its dimension rows?
    checks += [
        ("Rows · Product", len(dataset["products"]), "count"),
        ("Rows · Location", len(dataset["warehouses"]), "count"),
        ("Rows · Supplier", len(dataset["suppliers"]), "count"),
        ("Rows · Position", len(positions), "count"),
        ("Rows · Site KPI", len(load("kpis.json")), "count"),
        ("Rows · Network KPI", len(network_rows), "count"),
        ("Rows · Forecast by SKU", len(accuracy["bySku"]), "count"),
        ("Rows · Forecast Holdout", 1, "count"),
        ("Rows · Policy Replay", len(arms), "count"),
        ("Orphans · Position without Product", 0, "count"),
        ("Orphans · Position without Location", 0, "count"),
        ("Orphans · Product without Supplier", 0, "count"),
        ("Orphans · Site KPI without Location", 0, "count"),
    ]
    return checks


def display(value: float, kind: str) -> str:
    if kind == "count":
        return f"{value:,.0f}"
    if kind == "money":
        return f"-${abs(value):,.0f}" if value < 0 else f"${value:,.0f}"
    if kind == "ratio":
        return f"{value:.1%}"
    if kind == "multiple":
        return f"{value:.2f}×"
    if kind == "days":
        return f"{value:.1f}"
    if kind == "month":
        return f"{int(value) // 100}-{int(value) % 100:02d}"
    return str(value)


if __name__ == "__main__":
    as_of = sys.argv[1] if len(sys.argv) > 1 else month_ends()[0]
    print(f"| Check (AsOf = {as_of}) | Expected |\n|---|---|")
    for name, value, kind in compute(as_of):
        print(f"| {name} | {display(value, kind)} |")
