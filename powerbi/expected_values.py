"""Expected value of every measure in the Power BI model, computed straight from the
published snapshot files with the same logic as the DAX. Open the model, refresh, and
compare: any difference is a bug in the model.

    python powerbi/expected_values.py [2026-10-31]      # prints a Markdown table
"""

import json
import sys
from pathlib import Path

AS_OF = sys.argv[1] if len(sys.argv) > 1 else "2026-10-31"
SNAP = Path(__file__).resolve().parent.parent / "public" / "snapshot" / AS_OF


def load(name: str):
    return json.loads((SNAP / name).read_text(encoding="utf-8"))


products = {p["sku"]: p for p in load("dataset.json")["products"]}
positions = load("replenishment.json")["items"]
to_order = [r for r in positions if r["status"] in ("OUT", "BELOW_ROP") and r["recommendedQty"] > 0]
network = sorted(load("kpis-network.json"), key=lambda r: r["month"])[-1]
holdout = load("forecast-accuracy.json")["holdout"]
replay = load("policy-replay.json")
suppliers = load("scorecard.json")

rows = [
    ("Positions to Order", f"{len(to_order):,}"),
    ("Positions Out of Stock", f"{sum(r['status'] == 'OUT' for r in to_order):,}"),
    ("Order Value", f"${sum(r['recommendedValue'] for r in to_order):,.0f}"),
    ("Sales at Risk", f"${sum(max(0, r['avgDailyDemand'] * r['leadTimeMean'] - r['onHand']) * products[r['sku']]['unitPrice'] for r in to_order):,.0f}"),
    ("Stock on Hand (units)", f"{sum(max(0, r['onHand']) for r in positions):,}"),
    ("Stock on Hand (cost)", f"${sum(max(0, r['onHand']) * products[r['sku']]['unitCost'] for r in positions):,.0f}"),
    ("Latest Month", network["month"][:7]),
    ("Network GMROI", f"{network['gmroi']:.2f}×"),
    ("Network Turns", f"{network['turns']:.2f}×"),
    ("Network Days of Supply", f"{network['daysOfSupply']:.1f}"),
    ("Network Stock-out Rate", f"{network['stockoutRate']:.1%}"),
    ("Forecast WAPE (holdout)", f"{holdout['chosenWape']:.1%}"),
    ("Baseline WAPE (holdout)", f"{holdout['baselineWape']:.1%}"),
    ("Error Removed vs Baseline", f"{(holdout['baselineWape'] - holdout['chosenWape']) / holdout['baselineWape']:.0%}"),
    ("Forecast Bias (holdout)", f"{holdout['chosenBias']:.1%}"),
]
if replay.get("available"):
    b = replay["business"]
    for key, label in (("engine", "Engine, daily review"), ("engineWeekly", "Engine, weekly orders")):
        if replay.get(key):
            a = replay[key]
            rows.append((f"Contribution vs Business · {label}", f"+${a['contribution'] - b['contribution']:,.0f}"))
            rows.append((f"Inventory Freed vs Business · {label}", f"${b['avgInventoryCost'] - a['avgInventoryCost']:,.0f}"))
    rows.append(("Replay Contribution · Business rule of thumb", f"${b['contribution']:,.0f}"))
weights = sum(s["posReceived"] for s in suppliers)
rows.append(("Supplier On-time % (weighted)", f"{sum(s['onTimePct'] * s['posReceived'] for s in suppliers) / weights / 100:.1%}"))

print(f"| Measure (AsOf = {AS_OF}) | Expected |\n|---|---|")
for name, value in rows:
    print(f"| {name} | {value} |")
