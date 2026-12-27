"""Writes the Power BI project (PBIP) for the Retail Inventory Control Tower.

The semantic model reads the same published month-end snapshots as the web app
(GitHub Pages, no credentials), so its numbers can be checked against the app.
Measures follow the KPI catalogue (docs/backend/metrics.md) and the app's own logic
(src/data/decisions.js). All data is simulated.

The model tests itself: the `Model Checks` table compares every measure, row count and
relationship with values computed from the same snapshot files by expected_values.py,
on every refresh. The report's last page shows the result.

    python powerbi/build_model.py        # rewrites powerbi/RetailInventory.*

Lineage tags and report object names are derived from object names, so regenerating
does not churn the diff.
"""

import json
import sys
import uuid
from pathlib import Path
from textwrap import indent

sys.path.insert(0, str(Path(__file__).parent))
from expected_values import compute as expected_checks  # noqa: E402
from expected_values import month_ends  # noqa: E402

ROOT = Path(__file__).parent
NAME = "RetailInventory"
SM = ROOT / f"{NAME}.SemanticModel"
RP = ROOT / f"{NAME}.Report"
NS = uuid.UUID("6f1c2a5e-4b7d-4d6a-9a51-3d2f0c8b7e11")


def tag(*parts: str) -> str:
    return str(uuid.uuid5(NS, "/".join(parts)))


# --------------------------------------------------------------------------- tables
# (name, description, columns [(name, source, type, format, summarize)], M body)
TABLES = [
    ("Product", "One row per SKU: catalogue attributes, cost and price, and its ABC-XYZ class.",
     [("SKU", "sku", "string", None, "none"), ("Product", "name", "string", None, "none"),
      ("Department", "department", "string", None, "none"), ("Category", "category", "string", None, "none"),
      ("Class", "class", "string", None, "none"), ("Supplier ID", "supplierId", "string", None, "none"),
      ("Unit Cost", "unitCost", "double", "\\$#,0.00", "none"), ("Unit Price", "unitPrice", "double", "\\$#,0.00", "none"),
      ("ABC", "abc", "string", None, "none"), ("XYZ", "xyz", "string", None, "none"),
      ("Segment", "segment", "string", None, "none"), ("Revenue 12M", "revenue12M", "double", "\\$#,0", "sum")],
     """let
    Products = Table.FromRecords(Snapshot("dataset.json")[products]),
    Kept = Table.SelectColumns(Products, {"sku", "name", "department", "category", "class", "supplierId", "unitCost", "unitPrice"}),
    Classes = Table.FromRecords(Snapshot("abc-xyz.json")),
    Joined = Table.NestedJoin(Kept, {"sku"}, Classes, {"sku"}, "c", JoinKind.LeftOuter),
    Expanded = Table.ExpandTableColumn(Joined, "c", {"abc", "xyz", "segment", "revenue12M"}),
    Typed = Table.TransformColumnTypes(Expanded, {{"sku", type text}, {"name", type text}, {"department", type text},
        {"category", type text}, {"class", type text}, {"supplierId", type text}, {"unitCost", type number},
        {"unitPrice", type number}, {"abc", type text}, {"xyz", type text}, {"segment", type text}, {"revenue12M", type number}})
in
    Typed"""),
    ("Location", "One row per site: the 3 distribution centres and 5 stores.",
     [("Location ID", "id", "string", None, "none"), ("Location", "name", "string", None, "none"),
      ("Type", "type", "string", None, "none"), ("City", "city", "string", None, "none"),
      ("Region", "region", "string", None, "none")],
     """let
    Sites = Table.FromRecords(Snapshot("dataset.json")[warehouses]),
    Kept = Table.SelectColumns(Sites, {"id", "name", "type", "city", "region"}),
    Typed = Table.TransformColumnTypes(Kept, {{"id", type text}, {"name", type text}, {"type", type text},
        {"city", type text}, {"region", type text}})
in
    Typed"""),
    ("Supplier", "One row per supplier: terms, quoted lead time and the scorecard measured from receipts.",
     [("Supplier ID", "id", "string", None, "none"), ("Supplier", "name", "string", None, "none"),
      ("Terms", "terms", "string", None, "none"), ("Quoted Lead Days", "leadDays", "int64", "0", "none"),
      ("POs Received", "posReceived", "int64", "#,0", "sum"), ("On-time %", "onTimePct", "double", "0.0", "none"),
      ("Defect %", "defectPct", "double", "0.0", "none"), ("Line Fill %", "lineFillPct", "double", "0.0", "none"),
      ("Actual Lead Days", "actualLeadDays", "double", "0.0", "none"), ("Score", "score", "int64", "0", "none"),
      ("Cohort", "cohort", "string", None, "none")],
     """let
    Suppliers = Table.SelectColumns(Table.FromRecords(Snapshot("dataset.json")[suppliers]), {"id", "name", "terms", "leadDays"}),
    Scorecard = Table.FromRecords(Snapshot("scorecard.json")),
    Joined = Table.NestedJoin(Suppliers, {"id"}, Scorecard, {"supplierId"}, "s", JoinKind.LeftOuter),
    Expanded = Table.ExpandTableColumn(Joined, "s", {"posReceived", "onTimePct", "defectPct", "lineFillPct", "actualLeadDays", "score", "cohort"}),
    Typed = Table.TransformColumnTypes(Expanded, {{"id", type text}, {"name", type text}, {"terms", type text},
        {"leadDays", Int64.Type}, {"posReceived", Int64.Type}, {"onTimePct", type number}, {"defectPct", type number},
        {"lineFillPct", type number}, {"actualLeadDays", type number}, {"score", Int64.Type}, {"cohort", type text}})
in
    Typed"""),
    ("Position", "One row per stock position (SKU x site) at the month-end, with the engine's reorder policy and recommendation.",
     [("SKU", "sku", "string", None, "none"), ("Location ID", "location", "string", None, "none"),
      ("Status", "status", "string", None, "none"), ("Service Level", "serviceLevel", "double", "0%", "none"),
      ("Avg Daily Demand", "avgDailyDemand", "double", "#,0.0", "none"),
      ("Lead Time Days", "leadTimeMean", "double", "0.0", "none"),
      ("Safety Stock", "safetyStock", "int64", "#,0", "sum"), ("Reorder Point", "reorderPoint", "int64", "#,0", "sum"),
      ("EOQ", "eoq", "int64", "#,0", "sum"), ("On Hand", "onHand", "int64", "#,0", "sum"),
      ("Inventory Position", "inventoryPosition", "int64", "#,0", "sum"),
      ("Recommended Qty", "recommendedQty", "int64", "#,0", "sum"),
      ("Recommended Value", "recommendedValue", "double", "\\$#,0", "sum")],
     """let
    Items = Table.FromRecords(Snapshot("replenishment.json")[items]),
    Kept = Table.SelectColumns(Items, {"sku", "location", "status", "serviceLevel", "avgDailyDemand", "leadTimeMean",
        "safetyStock", "reorderPoint", "eoq", "onHand", "inventoryPosition", "recommendedQty", "recommendedValue"}),
    Typed = Table.TransformColumnTypes(Kept, {{"sku", type text}, {"location", type text}, {"status", type text},
        {"serviceLevel", type number}, {"avgDailyDemand", type number}, {"leadTimeMean", type number},
        {"safetyStock", Int64.Type}, {"reorderPoint", Int64.Type}, {"eoq", Int64.Type}, {"onHand", Int64.Type},
        {"inventoryPosition", Int64.Type}, {"recommendedQty", Int64.Type}, {"recommendedValue", type number}})
in
    Typed"""),
    ("Site KPI", "Monthly KPIs per site for the 12 months to the month-end (calendar month).",
     [("Month", "month", "dateTime", "mmm yyyy", "none"), ("Location ID", "location", "string", None, "none"),
      ("Turns", "turns", "double", "0.00", "none"), ("Days of Supply", "daysOfSupply", "double", "0.0", "none"),
      ("GMROI", "gmroi", "double", "0.00", "none"), ("Stock-out Rate", "stockoutRate", "double", "0.0%", "none")],
     """let
    Rows = Table.SelectColumns(Table.FromRecords(Snapshot("kpis.json")), {"month", "location", "turns", "daysOfSupply", "gmroi", "stockoutRate"}),
    Typed = Table.TransformColumnTypes(Rows, {{"month", type date}, {"location", type text}, {"turns", type number},
        {"daysOfSupply", type number}, {"gmroi", type number}, {"stockoutRate", type number}})
in
    Typed"""),
    ("Network KPI", "Monthly network KPIs (stores and DCs together) for the 12 months to the month-end.",
     [("Month", "month", "dateTime", "mmm yyyy", "none"), ("GMROI", "gmroi", "double", "0.00", "none"),
      ("Turns", "turns", "double", "0.00", "none"), ("Days of Supply", "daysOfSupply", "double", "0.0", "none"),
      ("Avg Inventory Cost", "avgInventoryCost", "double", "\\$#,0", "none"),
      ("Gross Margin", "grossMargin", "double", "\\$#,0", "sum"), ("Stock-out Rate", "stockoutRate", "double", "0.0%", "none")],
     """let
    Rows = Table.FromRecords(Snapshot("kpis-network.json")),
    Typed = Table.TransformColumnTypes(Rows, {{"month", type date}, {"gmroi", type number}, {"turns", type number},
        {"daysOfSupply", type number}, {"avgInventoryCost", type number}, {"grossMargin", type number}, {"stockoutRate", type number}})
in
    Typed"""),
    ("Forecast by SKU", "Back-test accuracy per SKU (pooled over its store series): the forecast against seasonal naive.",
     [("SKU", "sku", "string", None, "none"), ("Forecast WAPE", "chosenWape", "double", "0.0%", "none"),
      ("Baseline WAPE", "baselineWape", "double", "0.0%", "none"), ("Forecast Bias", "chosenBias", "double", "0.0%", "none"),
      ("Units 52W", "units52W", "int64", "#,0", "sum")],
     """let
    Rows = Table.SelectColumns(Table.FromRecords(Snapshot("forecast-accuracy.json")[bySku]), {"sku", "chosenWape", "baselineWape", "chosenBias", "units52W"}),
    Typed = Table.TransformColumnTypes(Rows, {{"sku", type text}, {"chosenWape", type number}, {"baselineWape", type number},
        {"chosenBias", type number}, {"units52W", Int64.Type}})
in
    Typed"""),
    ("Forecast Holdout", "One row: the forecast and seasonal naive scored once on the 16-week holdout.",
     [("Weeks", "weeks", "int64", "0", "none"), ("Series", "series", "int64", "0", "none"),
      ("Holdout WAPE", "chosenWape", "double", "0.0%", "none"), ("Baseline WAPE", "baselineWape", "double", "0.0%", "none"),
      ("Holdout Bias", "chosenBias", "double", "0.0%", "none"), ("Series Naive Better", "seriesNaiveBetter", "int64", "0", "none")],
     """let
    Holdout = Snapshot("forecast-accuracy.json")[holdout],
    Row = Table.FromRecords({Record.SelectFields(Holdout, {"weeks", "series", "chosenWape", "baselineWape", "chosenBias", "seriesNaiveBetter"})}),
    Typed = Table.TransformColumnTypes(Row, {{"weeks", Int64.Type}, {"series", Int64.Type}, {"chosenWape", type number},
        {"baselineWape", type number}, {"chosenBias", type number}, {"seriesNaiveBetter", Int64.Type}})
in
    Typed"""),
    ("Policy Replay", "The 182 days before the month-end replayed on identical simulated demand under each policy: one row per arm.",
     [("Arm", "arm", "string", None, "none"), ("Arm Order", "armOrder", "int64", "0", "none"),
      ("Gross Margin", "grossMargin", "double", "\\$#,0", "sum"), ("Lost Margin", "lostMargin", "double", "\\$#,0", "sum"),
      ("Avg Inventory Cost", "avgInventoryCost", "double", "\\$#,0", "sum"), ("Holding Cost", "holdingCost", "double", "\\$#,0", "sum"),
      ("Purchase Orders", "purchaseOrders", "double", "#,0", "sum"), ("Ordering Cost", "orderingCost", "double", "\\$#,0", "sum"),
      ("Unit Fill", "unitFill", "double", "0.0%", "none"), ("Contribution", "contribution", "double", "\\$#,0", "sum")],
     """let
    Replay = Snapshot("policy-replay.json"),
    Arms = {{"business", "Business rule of thumb", 1}, {"engine", "Engine, daily review", 2}, {"engineWeekly", "Engine, weekly orders", 3}},
    Present = List.Select(Arms, each Record.HasFields(Replay, _{0}) and Record.Field(Replay, _{0}) <> null),
    Rows = List.Transform(Present, (a) => Record.Combine({
        Record.SelectFields(Record.Field(Replay, a{0}), {"grossMargin", "lostMargin", "avgInventoryCost", "holdingCost",
            "purchaseOrders", "orderingCost", "unitFill", "contribution"}),
        [arm = a{1}, armOrder = a{2}]})),
    Table = Table.FromRecords(Rows),
    Typed = Table.TransformColumnTypes(Table, {{"arm", type text}, {"armOrder", Int64.Type}, {"grossMargin", type number},
        {"lostMargin", type number}, {"avgInventoryCost", type number}, {"holdingCost", type number},
        {"purchaseOrders", type number}, {"orderingCost", type number}, {"unitFill", type number}, {"contribution", type number}})
in
    Typed"""),
]

# --------------------------------------------------------------------------- measures
# (table, name, DAX, format, folder, description)
TO_ORDER = """FILTER ( Position, Position[Status] IN { "OUT", "BELOW_ROP" } && Position[Recommended Qty] > 0 )"""
MEASURES = [
    ("Position", "Positions to Order", f"COUNTROWS ( {TO_ORDER} )", "#,0", "Order today",
     "Positions the policy says to order today: out of stock or below the reorder point, with a recommended quantity (app: What will run out?)."),
    ("Position", "Positions Out of Stock", f"""COUNTROWS ( FILTER ( {TO_ORDER}, Position[Status] = "OUT" ) )""", "#,0", "Order today",
     "Of the positions to order, those with no stock on hand."),
    ("Position", "Order Value", f"SUMX ( {TO_ORDER}, Position[Recommended Value] )", "\\$#,0", "Order today",
     "Cost of today's recommended orders (app: What should I order today?)."),
    ("Position", "Units to Order", f"SUMX ( {TO_ORDER}, Position[Recommended Qty] )", "#,0", "Order today",
     "Units in today's recommended orders."),
    ("Position", "Sales at Risk", f"""SUMX ( {TO_ORDER},
    MAX ( 0, Position[Avg Daily Demand] * Position[Lead Time Days] - Position[On Hand] )
        * RELATED ( Product[Unit Price] ) )""", "\\$#,0", "Order today",
     "Demand over one lead time that current stock cannot cover, at retail price: max(0, d x L - on hand) x price (app: What is it worth?)."),
    ("Position", "Stock on Hand (units)", "SUMX ( Position, MAX ( 0, Position[On Hand] ) )", "#,0", "Stock", "Units on hand across positions."),
    ("Position", "Stock on Hand (cost)", "SUMX ( Position, MAX ( 0, Position[On Hand] ) * RELATED ( Product[Unit Cost] ) )", "\\$#,0", "Stock",
     "Value of units on hand at current unit cost (store and DC shelves; excludes stock in transit)."),
    ("Network KPI", "Latest Month", "MAX ( 'Network KPI'[Month] )", "mmm yyyy", "KPIs", "Last month in the 12-month window."),
    ("Network KPI", "Network GMROI", """VAR m = [Latest Month] RETURN CALCULATE ( SUM ( 'Network KPI'[GMROI] ), 'Network KPI'[Month] = m )""", "0.00\"×\"", "KPIs",
     "Gross margin return on inventory, network, latest month (KPI catalogue: gmroi)."),
    ("Network KPI", "Network Turns", """VAR m = [Latest Month] RETURN CALCULATE ( SUM ( 'Network KPI'[Turns] ), 'Network KPI'[Month] = m )""", "0.00\"×\"", "KPIs",
     "Annualised COGS over average inventory, network, latest month."),
    ("Network KPI", "Network Days of Supply", """VAR m = [Latest Month] RETURN CALCULATE ( SUM ( 'Network KPI'[Days of Supply] ), 'Network KPI'[Month] = m )""", "0.0", "KPIs",
     "Average inventory over daily COGS, network, latest month."),
    ("Network KPI", "Network Stock-out Rate", """VAR m = [Latest Month] RETURN CALCULATE ( SUM ( 'Network KPI'[Stock-out Rate] ), 'Network KPI'[Month] = m )""", "0.0%", "KPIs",
     "Share of store-SKU-days with no stock, latest month."),
    ("Forecast Holdout", "Forecast WAPE (holdout)", "MAX ( 'Forecast Holdout'[Holdout WAPE] )", "0.0%", "Forecast",
     "Weekly WAPE of the forecast on the 16-week holdout, pooled over store series (KPI catalogue: forecast_wape)."),
    ("Forecast Holdout", "Baseline WAPE (holdout)", "MAX ( 'Forecast Holdout'[Baseline WAPE] )", "0.0%", "Forecast",
     "Seasonal naive on the same holdout."),
    ("Forecast Holdout", "Error Removed vs Baseline", "DIVIDE ( [Baseline WAPE (holdout)] - [Forecast WAPE (holdout)], [Baseline WAPE (holdout)] )", "0%", "Forecast",
     "Share of the baseline's error the forecast removes."),
    ("Forecast Holdout", "Forecast Bias (holdout)", "MAX ( 'Forecast Holdout'[Holdout Bias] )", "0.0%", "Forecast",
     "Signed error over actual on the holdout; negative = under-forecasting (target within ±5%)."),
    ("Policy Replay", "Replay Contribution", "SUM ( 'Policy Replay'[Contribution] )", "\\$#,0", "Replay",
     "Gross margin less holding and ordering cost over the replay window, for the arms in context."),
    ("Policy Replay", "Contribution vs Business",
     """VAR business = CALCULATE ( SUM ( 'Policy Replay'[Contribution] ), REMOVEFILTERS ( 'Policy Replay' ), 'Policy Replay'[Arm Order] = 1 )
RETURN IF ( HASONEVALUE ( 'Policy Replay'[Arm] ), [Replay Contribution] - business )""", "+\\$#,0;-\\$#,0;\\$0", "Replay",
     "The arm's contribution minus the business rule of thumb's, on identical demand."),
    ("Policy Replay", "Inventory Freed vs Business",
     """VAR business = CALCULATE ( SUM ( 'Policy Replay'[Avg Inventory Cost] ), REMOVEFILTERS ( 'Policy Replay' ), 'Policy Replay'[Arm Order] = 1 )
RETURN IF ( HASONEVALUE ( 'Policy Replay'[Arm] ), business - SUM ( 'Policy Replay'[Avg Inventory Cost] ) )""", "\\$#,0", "Replay",
     "Average inventory at cost the arm carries less than the business rule of thumb."),
    ("Supplier", "Supplier On-time % (weighted)",
     "DIVIDE ( SUMX ( Supplier, Supplier[On-time %] * Supplier[POs Received] ), SUM ( Supplier[POs Received] ) ) / 100", "0.0%", "Suppliers",
     "On-time receipt rate, weighted by purchase orders received."),
]

MEASURES += [
    ("Supplier", "Avg Supplier Score", "AVERAGE ( Supplier[Score] )", "0", "Suppliers",
     "Scorecard score (0-100) measured from receipts; averaged over the suppliers in context."),
    ("Model Checks", "Checks Total", "COUNTROWS ( 'Model Checks' )", "0", "Model checks",
     "Checks run for the loaded month-end."),
    ("Model Checks", "Checks Passed", """COALESCE ( COUNTROWS ( FILTER ( 'Model Checks', 'Model Checks'[Status] = "PASS" ) ), 0 )""",
     "0", "Model checks", "Checks whose model value matches the app's within tolerance."),
    ("Model Checks", "Checks Failed", """COALESCE ( COUNTROWS ( FILTER ( 'Model Checks', 'Model Checks'[Status] = "FAIL" ) ), 0 )""",
     "0", "Model checks", "Checks whose model value differs from the app's: each one is a bug in the model or an incomplete refresh."),
    ("Model Checks", "Model Check Result", """IF (
    COALESCE ( [Checks Total], 0 ) = 0,
    "No checks ran: the loaded month-end has no expected values",
    IF ( [Checks Failed] = 0,
        "All " & [Checks Total] & " checks pass",
        [Checks Failed] & " of " & [Checks Total] & " checks fail" )
)""", None, "Model checks", "One line for a card: do the model's numbers match the app's?"),
]

RELATIONSHIPS = [("Position", "SKU", "Product", "SKU"), ("Position", "Location ID", "Location", "Location ID"),
                 ("Product", "Supplier ID", "Supplier", "Supplier ID"), ("Site KPI", "Location ID", "Location", "Location ID"),
                 ("Forecast by SKU", "SKU", "Product", "SKU")]


# --------------------------------------------------------------------------- model checks
# How the model computes each check (expected values come from expected_values.py).
# Every branch is converted to DOUBLE so the calculated column has one data type.
ARM = "CALCULATE ( {m}, 'Policy Replay'[Arm] = \"{arm}\" )"
CHECK_ACTUALS = {
    "Positions to Order": "[Positions to Order]",
    "Positions Out of Stock": "[Positions Out of Stock]",
    "Order Value": "[Order Value]",
    "Units to Order": "[Units to Order]",
    "Sales at Risk": "[Sales at Risk]",
    "Stock on Hand (units)": "[Stock on Hand (units)]",
    "Stock on Hand (cost)": "[Stock on Hand (cost)]",
    "Latest Month": "YEAR ( [Latest Month] ) * 100 + MONTH ( [Latest Month] )",
    "Network GMROI": "[Network GMROI]",
    "Network Turns": "[Network Turns]",
    "Network Days of Supply": "[Network Days of Supply]",
    "Network Stock-out Rate": "[Network Stock-out Rate]",
    "Forecast WAPE (holdout)": "[Forecast WAPE (holdout)]",
    "Baseline WAPE (holdout)": "[Baseline WAPE (holdout)]",
    "Error Removed vs Baseline": "[Error Removed vs Baseline]",
    "Forecast Bias (holdout)": "[Forecast Bias (holdout)]",
    "Contribution vs Business · Engine, daily review": ARM.format(m="[Contribution vs Business]", arm="Engine, daily review"),
    "Inventory Freed vs Business · Engine, daily review": ARM.format(m="[Inventory Freed vs Business]", arm="Engine, daily review"),
    "Contribution vs Business · Engine, weekly orders": ARM.format(m="[Contribution vs Business]", arm="Engine, weekly orders"),
    "Inventory Freed vs Business · Engine, weekly orders": ARM.format(m="[Inventory Freed vs Business]", arm="Engine, weekly orders"),
    "Replay Contribution · Business rule of thumb": ARM.format(m="[Replay Contribution]", arm="Business rule of thumb"),
    "Supplier On-time % (weighted)": "[Supplier On-time % (weighted)]",
    "Rows · Product": "COUNTROWS ( Product )",
    "Rows · Location": "COUNTROWS ( Location )",
    "Rows · Supplier": "COUNTROWS ( Supplier )",
    "Rows · Position": "COUNTROWS ( Position )",
    "Rows · Site KPI": "COUNTROWS ( 'Site KPI' )",
    "Rows · Network KPI": "COUNTROWS ( 'Network KPI' )",
    "Rows · Forecast by SKU": "COUNTROWS ( 'Forecast by SKU' )",
    "Rows · Forecast Holdout": "COUNTROWS ( 'Forecast Holdout' )",
    "Rows · Policy Replay": "COUNTROWS ( 'Policy Replay' )",
    "Orphans · Position without Product": "COUNTROWS ( FILTER ( Position, ISBLANK ( RELATED ( Product[SKU] ) ) ) )",
    "Orphans · Position without Location": "COUNTROWS ( FILTER ( Position, ISBLANK ( RELATED ( Location[Location ID] ) ) ) )",
    "Orphans · Product without Supplier": "COUNTROWS ( FILTER ( Product, ISBLANK ( RELATED ( Supplier[Supplier ID] ) ) ) )",
    "Orphans · Site KPI without Location": "COUNTROWS ( FILTER ( 'Site KPI', ISBLANK ( RELATED ( Location[Location ID] ) ) ) )",
}
# Allowed |model - app| by kind: counts and money to the unit, ratios to 0.005 points.
TOLERANCE = {"count": 0.5, "money": 0.5, "month": 0.5, "ratio": 0.00005, "multiple": 0.0005, "days": 0.05}
CHECK_COLUMNS = [("Month End", "dateTime", "yyyy-mm-dd"), ("Check Order", "int64", "0"), ("Check", "string", None),
                 ("Kind", "string", None), ("Expected", "double", "#,0.######"), ("Tolerance", "double", "0.#####"),
                 ("Actual", "double", "#,0.######"), ("Status", "string", None)]


def dax_number(x: float) -> str:
    text = f"{x:.6f}".rstrip("0").rstrip(".")
    return text if text not in ("", "-0") else "0"


def model_checks_tmdl() -> str:
    rows = []
    for month in month_ends():
        for order, (check, value, kind) in enumerate(expected_checks(month), start=1):
            if check not in CHECK_ACTUALS:
                raise KeyError(f"no DAX for check {check!r}")
            rows.append(f'{{ "{month}", {order}, "{check}", "{kind}", {dax_number(value)}, {dax_number(TOLERANCE[kind])} }}')
    branches = []
    for check, expr in CHECK_ACTUALS.items():
        kind = next(k for c, _, k in expected_checks(month_ends()[0]) if c == check)
        value = f"CONVERT ( {expr}, DOUBLE )"
        if kind == "count":
            value = f"COALESCE ( {value}, 0.0 )"  # an empty FILTER counts as blank, not 0
        branches.append(f'"{check}", {value}')
    dax = "\n".join([
        "VAR Expected =",
        "    DATATABLE (",
        '        "Month End", DATETIME, "Check Order", INTEGER, "Check", STRING, "Kind", STRING,',
        '        "Expected", DOUBLE, "Tolerance", DOUBLE,',
        "        {",
        ",\n".join("            " + r for r in rows),
        "        }",
        "    )",
        "VAR LoadedMonth = MAX ( 'Network KPI'[Month] )",
        "VAR Loaded =",
        "    FILTER ( Expected, YEAR ( [Month End] ) = YEAR ( LoadedMonth ) && MONTH ( [Month End] ) = MONTH ( LoadedMonth ) )",
        "VAR WithActual =",
        '    ADDCOLUMNS ( Loaded, "Actual",',
        "        SWITCH ( [Check],",
        ",\n".join("            " + b for b in branches),
        "        ) )",
        "RETURN",
        '    ADDCOLUMNS ( WithActual, "Status",',
        '        IF ( NOT ISBLANK ( [Actual] ) && ABS ( [Actual] - [Expected] ) <= [Tolerance], "PASS", "FAIL" ) )',
    ])
    name = "Model Checks"
    out = ["/// Self-test, recalculated on every refresh: each measure, row count and relationship compared with",
           "/// the app's value for the loaded month-end (generated by powerbi/expected_values.py). Any FAIL is a",
           "/// bug in the model or a refresh that did not load fully.",
           f"table {q(name)}", f"\tlineageTag: {tag('t', name)}", ""]
    out += measure_lines(name)
    for cname, dtype, fmt in CHECK_COLUMNS:
        out += [f"\tcolumn {q(cname)}", f"\t\tdataType: {dtype}"]
        if fmt:
            out.append(f"\t\tformatString: {fmt}")
        out += [f"\t\tlineageTag: {tag('c', name, cname)}", "\t\tsummarizeBy: none", "\t\tisNameInferred",
                f"\t\tsourceColumn: [{cname}]", "", "\t\tannotation SummarizationSetBy = Automatic", ""]
    out += [f"\tpartition {q(name)} = calculated", "\t\tmode: import", "\t\tsource =", indent(dax, "\t\t\t\t"), ""]
    return "\n".join(out)


def q(name: str) -> str:
    return f"'{name}'" if any(c in name for c in " -%()&/") else name


def measure_lines(name: str) -> list[str]:
    out = []
    for _t, mname, dax, fmt, folder, mdesc in [x for x in MEASURES if x[0] == name]:
        out.append(f"\t/// {mdesc}")
        body = dax.strip()
        if "\n" in body:
            out.append(f"\tmeasure {q(mname)} =")
            out.append(indent(body, "\t\t\t"))
        else:
            out.append(f"\tmeasure {q(mname)} = {body}")
        if fmt:
            out.append(f"\t\tformatString: {fmt}")
        out += [f"\t\tdisplayFolder: {folder}", f"\t\tlineageTag: {tag('m', name, mname)}", ""]
    return out


def table_tmdl(name, desc, cols, m) -> str:
    out = [f"/// {desc}", f"table {q(name)}", f"\tlineageTag: {tag('t', name)}", ""]
    out += measure_lines(name)
    for cname, src, dtype, fmt, summ in cols:
        out += [f"\tcolumn {q(cname)}", f"\t\tdataType: {dtype}"]
        if fmt:
            out.append(f"\t\tformatString: {fmt}")
        out += [f"\t\tlineageTag: {tag('c', name, cname)}", f"\t\tsummarizeBy: {summ}", f"\t\tsourceColumn: {src}", "",
                "\t\tannotation SummarizationSetBy = Automatic", ""]
    out += [f"\tpartition {q(name)} = m", "\t\tmode: import", "\t\tsource =", indent(m, "\t\t\t\t"), "",
            "\tannotation PBI_ResultType = Table", ""]
    return "\n".join(out)


def check_report_fields(used: set[tuple[str, str, str]]) -> None:
    """Fail the build if a report visual references a column or measure the model doesn't define."""
    columns = {(t[0], c[0]) for t in TABLES for c in t[2]} | {("Model Checks", c[0]) for c in CHECK_COLUMNS}
    measures = {(m[0], m[1]) for m in MEASURES}
    missing = sorted(f"{kind} {table}[{name}]" for kind, table, name in used
                     if (table, name) not in (columns if kind == "Column" else measures))
    if missing:
        raise SystemExit("Report references fields the model doesn't define:\n  " + "\n  ".join(missing))


def write(path: Path, text: str) -> None:
    """Write only when the content changes, so files a Windows checkout holds with CRLF
    endings aren't rewritten (and shown as modified) when nothing in them changed."""
    if path.exists() and path.read_bytes().replace(b"\r\n", b"\n") == text.encode("utf-8"):
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def main() -> None:
    d = SM / "definition"
    write(d / "database.tmdl", "database\n\tcompatibilityLevel: 1600\n")
    model = ["model Model", "\tculture: en-US", "\tdefaultPowerBIDataSourceVersion: powerBI_V3",
             "\tdiscourageImplicitMeasures", "\tsourceQueryCulture: en-CA", "",
             "\tannotation PBI_QueryOrder = " + json.dumps(["AsOf", "SnapshotBase", "Snapshot", *[t[0] for t in TABLES]]), ""]
    model += [f"ref table {q(t[0])}" for t in TABLES] + [f"ref table {q('Model Checks')}", ""]
    write(d / "model.tmdl", "\n".join(model))
    write(d / "expressions.tmdl", "\n".join([
        "/// Month-end to load, yyyy-mm-dd: one of the 12 published month-ends (2025-11-30 to 2026-10-31).",
        'expression AsOf = "2026-10-31" meta [IsParameterQuery=true, Type="Text", IsParameterQueryRequired=true]',
        f"\tlineageTag: {tag('e', 'AsOf')}", "", "\tannotation PBI_ResultType = Text", "",
        "/// Where the snapshots are published: the web app's GitHub Pages site (public, no credentials).",
        'expression SnapshotBase = "https://avixd.github.io/retail-inventory-app/snapshot/" meta [IsParameterQuery=true, Type="Text", IsParameterQueryRequired=true]',
        f"\tlineageTag: {tag('e', 'SnapshotBase')}", "", "\tannotation PBI_ResultType = Text", "",
        "/// Reads one snapshot JSON file for the selected month-end.",
        "expression Snapshot =",
        "\t\t(file as text) as any =>",
        '\t\t    Json.Document(Web.Contents(SnapshotBase, [RelativePath = AsOf & "/" & file]))',
        f"\tlineageTag: {tag('e', 'Snapshot')}", "", "\tannotation PBI_ResultType = Function", ""]))
    for t in TABLES:
        write(d / "tables" / f"{t[0]}.tmdl", table_tmdl(*t))
    write(d / "tables" / "Model Checks.tmdl", model_checks_tmdl())
    rels = []
    for ft, fc, tt, tc in RELATIONSHIPS:
        rels += [f"relationship {tag('r', ft, fc, tt, tc)}", f"\tfromColumn: {q(ft)}.{q(fc)}", f"\ttoColumn: {q(tt)}.{q(tc)}", ""]
    write(d / "relationships.tmdl", "\n".join(rels))
    write(SM / "definition.pbism", json.dumps({"version": "4.0", "settings": {}}, indent=2) + "\n")
    write(RP / "definition.pbir", json.dumps({"version": "4.0", "datasetReference": {"byPath": {"path": f"../{NAME}.SemanticModel"}}}, indent=2) + "\n")
    from report_pages import FIELDS_USED, build_report  # noqa: PLC0415  (layout lives in its own module)
    report = build_report()
    check_report_fields(FIELDS_USED)
    write(RP / "report.json", json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    write(ROOT / f"{NAME}.pbip", json.dumps({"version": "1.0", "artifacts": [{"report": {"path": f"{NAME}.Report"}}],
                                             "settings": {"enableAutoRecovery": True}}, indent=2) + "\n")
    write(ROOT / ".gitignore", "**/.pbi/localSettings.json\n**/.pbi/cache.abf\n")


if __name__ == "__main__":
    main()
