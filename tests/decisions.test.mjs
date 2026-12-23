/**
 * Hand-worked checks for the "Order today" maths (src/data/decisions.js).
 *
 *   npm run test:unit
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { orderToday, workedScenario, replayHeadline, productIndex, WAIT_DAYS } from "../src/data/decisions.js";

const dataset = { products: [{ sku: "A", unitCost: 10, unitPrice: 25, department: "Home" }, { sku: "B", unitCost: 4, unitPrice: 6 }] };
const row = (o) => ({ sku: "A", name: "Alpha", location: "ST-11", abc: "A", serviceLevel: 0.98, avgDailyDemand: 10,
  sdDailyDemand: 3, leadTimeMean: 5, leadTimeSd: 1, safetyStock: 20, reorderPoint: 70, eoq: 60, onHand: 20,
  inventoryPosition: 20, recommendedQty: 120, recommendedValue: 1200, status: "BELOW_ROP", ...o });

test("order list keeps only positions to order, out-of-stock first", () => {
  const r = orderToday({ items: [
    row({ sku: "A", status: "BELOW_ROP" }),
    row({ sku: "B", status: "OUT", onHand: 0, recommendedValue: 400 }),
    row({ sku: "A", location: "ST-12", status: "OK", recommendedQty: 0 }),
    row({ sku: "A", location: "ST-13", status: "LOW" }),
  ] }, dataset);
  assert.deepEqual(r.rows.map((x) => x.sku), ["B", "A"]);
  assert.equal(r.willRunOut, 2);
  assert.equal(r.out, 1);
  assert.equal(r.orderValue, 1600);
  // at risk = max(0, 10 x 5 - on hand) x price: B = 50 x 6 = 300; A = 30 x 25 = 750
  assert.equal(r.atRisk, 1050);
  assert.match(r.rows[1].reason, /covers 2 days; resupply takes 5 days/);
});

test("worked scenario prices a week's delay at lost gross margin", () => {
  const ex = workedScenario(row({ onHand: 20 }), productIndex(dataset).get("A"));
  assert.equal(ex.cover, 2); // 20 units / 10 a day
  assert.equal(ex.shortToday, 30); // (5 - 2) x 10
  assert.equal(ex.shortWait, 30 + WAIT_DAYS * 10); // (5 + 7 - 2) x 10
  assert.equal(ex.costOfWaiting, WAIT_DAYS * 10 * 15); // 70 units x $15 margin
  assert.equal(workedScenario(row({ avgDailyDemand: 0 })), null);
});

test("replay headline is null when the month has no replay", () => {
  assert.equal(replayHeadline({ available: false }), null);
  const h = replayHeadline({ available: true, days: 182, windowStart: "2026-05-03", windowEnd: "2026-10-31",
    business: { unitFill: 0.95, stockoutDayRate: 0.02, gmroi: 3.3 }, engine: { unitFill: 0.97, stockoutDayRate: 0.01, gmroi: 4.4 },
    difference: { contribution: 100, contributionAnnualised: 200, workingCapitalFreed: 50, lostMarginAvoided: 10,
      unitFillPts: 2, stockoutPts: -1, extraOrderingCost: 5, holdingCostSaved: 7 } });
  assert.equal(h.annualised, 200);
  assert.equal(h.fillEngine, 0.97);
});
