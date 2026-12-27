"""Report pages for the Power BI project, generated like the model (build_model.py calls this).

Six pages mirror the web app: the four decision areas, the policy replay, and the model's
self-test. Visuals use only measures and columns defined in build_model.py; the build fails
if a page references anything the model doesn't have.

The report is written in the PBIR-Legacy layout (report.json) that the project already
uses; Power BI Desktop converts it to PBIR the first time the report is saved.
"""

import json
import uuid

PAGE_W, PAGE_H = 1280, 720
MARGIN, GAP = 24, 16
NS = uuid.UUID("0d6b9e4c-2f1a-4c8e-9b7d-5a3e1f2c4d60")

FIELDS_USED: set[tuple[str, str, str]] = set()  # (kind, table, name), checked by build_model.py


def col(table: str, name: str) -> tuple[str, str, str]:
    return ("Column", table, name)


def mea(table: str, name: str) -> tuple[str, str, str]:
    return ("Measure", table, name)


def object_name(*parts: str) -> str:
    """Stable 20-character report object name (PBIR rule: letters, digits, _ or -)."""
    return uuid.uuid5(NS, "/".join(parts)).hex[:20]


def literal(value: str) -> dict:
    return {"expr": {"Literal": {"Value": value}}}


def text_literal(text: str) -> dict:
    return literal("'" + text.replace("'", "''") + "'")


def textbox(page: str, key: str, x: int, y: int, w: int, h: int, lines: list[tuple[str, str, bool]]) -> dict:
    """A text box; lines are (text, font size, bold)."""
    paragraphs = [{"textRuns": [{"value": text, "textStyle": {"fontSize": size, **({"fontWeight": "bold"} if bold else {})}}]}
                  for text, size, bold in lines]
    config = {"name": object_name(page, key), "layouts": [{"id": 0, "position": pos(x, y, w, h)}],
              "singleVisual": {"visualType": "textbox", "drillFilterOtherVisuals": True,
                               "objects": {"general": [{"properties": {"paragraphs": paragraphs}}]}}}
    return container(config, x, y, w, h)


def pos(x: int, y: int, w: int, h: int, z: int = 0) -> dict:
    return {"x": x, "y": y, "z": z, "width": w, "height": h}


def container(config: dict, x: int, y: int, w: int, h: int) -> dict:
    return {"x": x, "y": y, "z": 0, "width": w, "height": h, "config": json.dumps(config, ensure_ascii=False),
            "filters": "[]"}


def visual(page: str, key: str, vtype: str, x: int, y: int, w: int, h: int, roles: dict[str, list[tuple[str, str, str]]],
           title: str | None = None, order_by: tuple[tuple[str, str, str], int] | None = None) -> dict:
    """A data visual. roles maps a visual role (Values, Category, Y) to fields; order_by is
    (field, direction) with 1 = ascending, 2 = descending."""
    aliases: dict[str, str] = {}

    def alias(table: str) -> str:
        if table not in aliases:
            base = "".join(w[0] for w in table.lower().split())
            aliases[table] = base if base not in aliases.values() else f"{base}{len(aliases)}"
        return aliases[table]

    def ref(field: tuple[str, str, str]) -> dict:
        kind, table, name = field
        FIELDS_USED.add(field)
        return {kind: {"Expression": {"SourceRef": {"Source": alias(table)}}, "Property": name}}

    select, projections, seen = [], {}, set()
    for role, fields in roles.items():
        projections[role] = []
        for field in fields:
            query_ref = f"{field[1]}.{field[2]}"
            if query_ref not in seen:
                select.append({**ref(field), "Name": query_ref, "NativeReferenceName": field[2]})
                seen.add(query_ref)
            projections[role].append({"queryRef": query_ref, **({"active": True} if role == "Category" else {})})
    query = {"Version": 2, "From": [], "Select": select}
    if order_by:
        query["OrderBy"] = [{"Direction": order_by[1], "Expression": ref(order_by[0])}]
    query["From"] = [{"Name": a, "Entity": t, "Type": 0} for t, a in aliases.items()]
    single = {"visualType": vtype, "projections": projections, "prototypeQuery": query, "drillFilterOtherVisuals": True}
    if title:
        single["vcObjects"] = {"title": [{"properties": {"show": literal("true"), "text": text_literal(title)}}]}
    config = {"name": object_name(page, key), "layouts": [{"id": 0, "position": pos(x, y, w, h)}], "singleVisual": single}
    return container(config, x, y, w, h)


def card_row(page: str, measures: list[tuple[str, str, str]], y: int = 84, h: int = 104) -> list[dict]:
    n = len(measures)
    w = (PAGE_W - 2 * MARGIN - (n - 1) * GAP) // n
    return [visual(page, f"card-{i}", "card", MARGIN + i * (w + GAP), y, w, h, {"Values": [m]})
            for i, m in enumerate(measures)]


def heading(page: str, title: str, subtitle: str) -> dict:
    return textbox(page, "heading", MARGIN, 12, PAGE_W - 2 * MARGIN, 64,
                   [(title, "20pt", True), (subtitle, "11pt", False)])


BODY_Y = 84 + 104 + GAP  # below the card row
BODY_H = PAGE_H - BODY_Y - MARGIN
FULL_W = PAGE_W - 2 * MARGIN
HALF_W = (FULL_W - GAP) // 2

PAGES = [
    ("order-today", "Order today", lambda p: [
        heading(p, "Order today", "What will run out, what it is worth and what to order, at the loaded month-end (parameter AsOf)"),
        *card_row(p, [mea("Position", "Positions to Order"), mea("Position", "Positions Out of Stock"),
                      mea("Position", "Order Value"), mea("Position", "Sales at Risk")]),
        visual(p, "order-list", "tableEx", MARGIN, BODY_Y, FULL_W, BODY_H, {"Values": [
            col("Product", "SKU"), col("Product", "Product"), col("Location", "Location"), col("Position", "Status"),
            col("Position", "On Hand"), col("Position", "Reorder Point"),
            mea("Position", "Units to Order"), mea("Position", "Order Value")]},
            title="Recommended orders (positions out of stock or below the reorder point)",
            order_by=(mea("Position", "Order Value"), 2)),
    ]),
    ("inventory-cash", "Inventory & cash", lambda p: [
        heading(p, "Inventory & cash", "Where the money is tied up, and how hard the inventory works"),
        *card_row(p, [mea("Position", "Stock on Hand (cost)"), mea("Network KPI", "Network GMROI"),
                      mea("Network KPI", "Network Turns"), mea("Network KPI", "Network Days of Supply"),
                      mea("Network KPI", "Network Stock-out Rate")]),
        visual(p, "stock-by-site", "clusteredBarChart", MARGIN, BODY_Y, HALF_W, BODY_H,
               {"Category": [col("Location", "Location")], "Y": [mea("Position", "Stock on Hand (cost)")]},
               title="Stock on hand at cost, by site", order_by=(mea("Position", "Stock on Hand (cost)"), 2)),
        visual(p, "gmroi-trend", "lineChart", MARGIN + HALF_W + GAP, BODY_Y, HALF_W, BODY_H,
               {"Category": [col("Network KPI", "Month")],
                "Y": [mea("Network KPI", "Network GMROI"), mea("Network KPI", "Network Turns")]},
               title="Network GMROI and turns, last 12 months", order_by=(col("Network KPI", "Month"), 1)),
    ]),
    ("forecast", "Forecast & service", lambda p: [
        heading(p, "Forecast & service", "Accuracy on a 16-week holdout the method never saw, against seasonal naive"),
        *card_row(p, [mea("Forecast Holdout", "Forecast WAPE (holdout)"), mea("Forecast Holdout", "Baseline WAPE (holdout)"),
                      mea("Forecast Holdout", "Error Removed vs Baseline"), mea("Forecast Holdout", "Forecast Bias (holdout)")]),
        visual(p, "accuracy-by-sku", "tableEx", MARGIN, BODY_Y, FULL_W, BODY_H, {"Values": [
            col("Product", "SKU"), col("Product", "Product"), col("Product", "Segment"),
            col("Forecast by SKU", "Forecast WAPE"), col("Forecast by SKU", "Baseline WAPE"),
            col("Forecast by SKU", "Forecast Bias"), col("Forecast by SKU", "Units 52W")]},
            title="Back-test accuracy by SKU (pooled over its store series)",
            order_by=(col("Forecast by SKU", "Units 52W"), 2)),
    ]),
    ("replay", "Policy replay", lambda p: [
        heading(p, "Policy replay", "The 182 days before the month-end replayed on identical demand under each policy"),
        visual(p, "replay-table", "tableEx", MARGIN, 84, FULL_W, 220, {"Values": [
            col("Policy Replay", "Arm"), mea("Policy Replay", "Replay Contribution"),
            mea("Policy Replay", "Contribution vs Business"), mea("Policy Replay", "Inventory Freed vs Business"),
            col("Policy Replay", "Unit Fill"), col("Policy Replay", "Purchase Orders")]},
            title="Contribution = gross margin less holding and ordering cost",
            order_by=(col("Policy Replay", "Arm"), 1)),
        visual(p, "replay-chart", "clusteredBarChart", MARGIN, 84 + 220 + GAP, FULL_W, PAGE_H - (84 + 220 + GAP) - MARGIN,
               {"Category": [col("Policy Replay", "Arm")], "Y": [mea("Policy Replay", "Replay Contribution")]},
               title="Replay contribution by policy", order_by=(col("Policy Replay", "Arm"), 1)),
    ]),
    ("suppliers", "Suppliers", lambda p: [
        heading(p, "Suppliers", "Which suppliers earn their volume: scorecards measured from receipts"),
        *card_row(p, [mea("Supplier", "Supplier On-time % (weighted)"), mea("Supplier", "Avg Supplier Score")]),
        visual(p, "scorecard", "tableEx", MARGIN, BODY_Y, HALF_W + 140, BODY_H, {"Values": [
            col("Supplier", "Supplier"), col("Supplier", "Cohort"), col("Supplier", "Score"),
            col("Supplier", "On-time %"), col("Supplier", "Defect %"), col("Supplier", "Line Fill %"),
            col("Supplier", "Actual Lead Days"), col("Supplier", "Quoted Lead Days")]},
            title="Supplier scorecard", order_by=(col("Supplier", "Score"), 2)),
        visual(p, "score-chart", "clusteredBarChart", MARGIN + HALF_W + 140 + GAP, BODY_Y, HALF_W - 140, BODY_H,
               {"Category": [col("Supplier", "Supplier")], "Y": [mea("Supplier", "Avg Supplier Score")]},
               title="Score by supplier", order_by=(mea("Supplier", "Avg Supplier Score"), 2)),
    ]),
    ("model-checks", "Model checks", lambda p: [
        heading(p, "Model checks", "Recalculated on every refresh: this model against the app's published numbers for the loaded month-end"),
        *card_row(p, [mea("Model Checks", "Model Check Result"), mea("Model Checks", "Checks Passed"),
                      mea("Model Checks", "Checks Failed")]),
        visual(p, "checks", "tableEx", MARGIN, BODY_Y, FULL_W, BODY_H, {"Values": [
            col("Model Checks", "Check Order"), col("Model Checks", "Check"), col("Model Checks", "Expected"),
            col("Model Checks", "Actual"), col("Model Checks", "Tolerance"), col("Model Checks", "Status")]},
            title="Each check: the app's value (Expected), this model's (Actual), and whether they agree",
            order_by=(col("Model Checks", "Check Order"), 1)),
    ]),
]


def build_report() -> dict:
    FIELDS_USED.clear()
    sections = []
    for i, (key, display, make) in enumerate(PAGES):
        sections.append({"config": "{}", "displayName": display, "displayOption": 1, "filters": "[]",
                         "height": float(PAGE_H), "name": f"ReportSection{object_name('page', key)}",
                         "ordinal": i, "visualContainers": make(key), "width": float(PAGE_W)})
    return {"config": json.dumps({"version": "5.43", "themeCollection": {}, "activeSectionIndex": 0}),
            "layoutOptimization": 0, "resourcePackages": [], "sections": sections}
