import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCSV, readPositions, SAMPLE_CSV } from "../src/data/upload.js";
import { planOrders } from "../src/data/engine.js";

test("parseCSV handles quotes, commas, newlines and a BOM", () => {
  assert.deepEqual(parseCSV('\uFEFFa,b\n"x, y","say ""hi"""\n"multi\nline",2\n'), [["a", "b"], ["x, y", 'say "hi"'], ["multi\nline", "2"]]);
});

test("the sample file reads cleanly and produces an order list", () => {
  const { positions, errors, warnings } = readPositions(SAMPLE_CSV);
  assert.deepEqual(errors, []);
  assert.equal(positions.length, 8);
  assert.deepEqual(warnings, []);
  const juice = positions.find((p) => p.sku === "BEV-101");
  assert.ok(Math.abs(juice.dMean - 797 / 12 / 7) < 1e-9, "weekly history converts to a daily mean");
  const plan = planOrders(positions, { constraints: { shelfLife: true, minOrder: true, truck: true } });
  assert.ok(plan.totals.toOrder >= 3 && plan.totals.out === 1);
  assert.ok(plan.lines.find((l) => l.sku === "SNK-301").qty > 0, "the out-of-stock chocolate is ordered");
});

test("bad rows are reported by line, not guessed", () => {
  const csv = "sku,on_hand,unit_cost,lead_time_days,avg_daily_demand\nA,10,2,5,3\nB,ten,2,5,3\nA,1,2,5,3\nC,5,0,5,1\n";
  const { positions, errors } = readPositions(csv);
  assert.equal(positions.length, 1);
  assert.deepEqual(errors, ["Line 3: on_hand is not a number", "Line 4: A appears twice", "Line 5: unit_cost must be above 0"]);
});

test("missing required columns stop the upload with a clear message", () => {
  const { positions, errors } = readPositions("sku,on_hand\nA,1\n");
  assert.equal(positions.length, 0);
  assert.match(errors[0], /Missing columns: unit_cost, lead_time_days, avg_daily_demand/);
});
