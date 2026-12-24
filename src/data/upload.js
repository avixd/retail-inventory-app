/**
 * Reading a planner's own CSV into engine positions, entirely in the browser.
 *
 * One row per SKU at one site. Demand can be given either as weekly history
 * (columns week_1 ... week_n, oldest first) or as a daily average and standard
 * deviation. Weekly history is converted to daily as mean / 7 and sd / sqrt(7)
 * (weeks treated as independent), the same daily basis the engine uses.
 */

export const COLUMNS = [
  { key: "sku", label: "sku", required: true, help: "Your item code" },
  { key: "name", label: "name", help: "Item name" },
  { key: "supplier", label: "supplier", help: "Who you buy it from; orders are grouped by supplier" },
  { key: "on_hand", label: "on_hand", required: true, help: "Units on hand now" },
  { key: "on_order", label: "on_order", help: "Units already ordered, not yet received (default 0)" },
  { key: "unit_cost", label: "unit_cost", required: true, help: "Cost per unit" },
  { key: "unit_price", label: "unit_price", help: "Selling price per unit (for sales at risk and ABC)" },
  { key: "lead_time_days", label: "lead_time_days", required: true, help: "Average days from order to receipt" },
  { key: "lead_time_sd_days", label: "lead_time_sd_days", help: "Variability of lead time (default 20% of the average)" },
  { key: "pack_size", label: "pack_size", help: "Order multiple (default 1)" },
  { key: "abc", label: "abc", help: "A, B or C; worked out from revenue if blank" },
  { key: "shelf_life_days", label: "shelf_life_days", help: "For short-life items only" },
  { key: "avg_daily_demand", label: "avg_daily_demand", help: "Either this and demand_sd, or weekly history" },
  { key: "demand_sd", label: "demand_sd", help: "Daily standard deviation of demand" },
];

const MAX_ROWS = 20000;
const MAX_BYTES = 10 * 1024 * 1024;

/** Minimal RFC 4180 parser: quoted fields, escaped quotes, commas and newlines inside quotes. */
export function parseCSV(text) {
  const rows = [];
  let row = [], field = "", i = 0, quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  while (i < s.length) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i += 2; continue; }
      if (c === '"') { quoted = false; i++; continue; }
      field += c; i++; continue;
    }
    if (c === '"') { quoted = true; i++; continue; }
    if (c === ",") { row.push(field); field = ""; i++; continue; }
    if (c === "\r") { i++; continue; }
    if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
    field += c; i++;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}

const norm = (h) => h.trim().toLowerCase().replace(/[\s-]+/g, "_");
const num = (v) => (v == null || String(v).trim() === "" ? null : Number(String(v).replace(/[$,]/g, "")));

function stats(values) {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  return { mean, sd };
}

/**
 * Turn CSV text into { positions, errors, warnings }. Rows with errors are left out and
 * reported by line number; nothing is guessed silently.
 */
export function readPositions(text) {
  const errors = [], warnings = [];
  if (text.length > MAX_BYTES) return { positions: [], errors: ["The file is over 10 MB. Split it and upload one part at a time."], warnings };
  const rows = parseCSV(text);
  if (rows.length < 2) return { positions: [], errors: ["The file has no data rows."], warnings };
  const header = rows[0].map(norm);
  const missing = COLUMNS.filter((c) => c.required && !header.includes(c.key)).map((c) => c.key);
  const weekCols = header.map((h, i) => [h, i]).filter(([h]) => /^week_\d+$/.test(h))
    .sort((a, b) => Number(a[0].slice(5)) - Number(b[0].slice(5))).map(([, i]) => i);
  const hasDaily = header.includes("avg_daily_demand");
  if (!weekCols.length && !hasDaily) missing.push("avg_daily_demand (or week_1, week_2, ...)");
  if (missing.length) return { positions: [], errors: [`Missing columns: ${missing.join(", ")}.`], warnings };
  if (weekCols.length && weekCols.length < 8) warnings.push(`Only ${weekCols.length} weeks of history: estimates of variability will be rough.`);
  if (rows.length - 1 > MAX_ROWS) return { positions: [], errors: [`The file has ${rows.length - 1} rows; the limit is ${MAX_ROWS}.`], warnings };

  const col = Object.fromEntries(header.map((h, i) => [h, i]));
  const get = (r, k) => (col[k] == null ? null : r[col[k]]);
  const seen = new Set();
  const positions = [];
  rows.slice(1).forEach((r, idx) => {
    const line = idx + 2;
    const bad = (msg) => errors.push(`Line ${line}: ${msg}`);
    const sku = String(get(r, "sku") ?? "").trim();
    if (!sku) return bad("sku is empty");
    const site = String(get(r, "site") ?? "").trim();
    const key = site ? `${sku}@${site}` : sku;
    if (seen.has(key)) return bad(`${key} appears twice`);
    seen.add(key);
    const onHand = num(get(r, "on_hand")), unitCost = num(get(r, "unit_cost")), lt = num(get(r, "lead_time_days"));
    for (const [k, v] of [["on_hand", onHand], ["unit_cost", unitCost], ["lead_time_days", lt]]) {
      if (v == null || Number.isNaN(v)) return bad(`${k} is not a number`);
    }
    if (unitCost <= 0) return bad("unit_cost must be above 0");
    if (lt <= 0) return bad("lead_time_days must be above 0");
    let dMean, dSd;
    if (weekCols.length) {
      const weeks = weekCols.map((i) => num(r[i]));
      if (weeks.some((w) => w == null || Number.isNaN(w) || w < 0)) return bad("weekly history has a blank, negative or non-numeric value");
      const s = stats(weeks);
      dMean = s.mean / 7;
      dSd = s.sd / Math.sqrt(7);
    } else {
      dMean = num(get(r, "avg_daily_demand"));
      dSd = num(get(r, "demand_sd")) ?? 0;
      if (dMean == null || Number.isNaN(dMean) || dMean < 0) return bad("avg_daily_demand must be 0 or more");
      if (Number.isNaN(dSd) || dSd < 0) return bad("demand_sd must be 0 or more");
    }
    const abc = String(get(r, "abc") ?? "").trim().toUpperCase();
    if (abc && !["A", "B", "C"].includes(abc)) return bad("abc must be A, B or C");
    const pack = num(get(r, "pack_size")) ?? 1;
    if (!Number.isInteger(pack) || pack < 1) return bad("pack_size must be a whole number of 1 or more");
    const ltSd = num(get(r, "lead_time_sd_days")) ?? lt * 0.2;
    const life = num(get(r, "shelf_life_days"));
    positions.push({
      sku: key, name: String(get(r, "name") ?? "").trim() || sku, supplier: String(get(r, "supplier") ?? "").trim() || "Unassigned",
      onHand: Math.round(onHand), onOrder: Math.round(num(get(r, "on_order")) ?? 0), unitCost,
      unitPrice: num(get(r, "unit_price")) ?? null, ltMean: lt, ltSd, packSize: pack, abc: abc || null,
      shelfLifeDays: life && life > 0 ? life : null, dMean, dSd,
    });
  });
  if (positions.length && positions.every((p) => p.unitPrice == null)) warnings.push("No unit_price column: sales at risk is shown as $0 and ABC uses cost.");
  return { positions, errors, warnings };
}

/** A sample file a visitor can download, edit and upload (also used by "Try the sample"). */
export const SAMPLE_CSV = [
  "sku,name,supplier,on_hand,on_order,unit_cost,unit_price,lead_time_days,pack_size,shelf_life_days,week_1,week_2,week_3,week_4,week_5,week_6,week_7,week_8,week_9,week_10,week_11,week_12",
  "BEV-101,Cold-pressed juice 1L,FreshCo,30,0,2.10,4.99,6,12,30,62,58,71,66,60,64,69,73,61,70,75,68",
  "BEV-102,Sparkling water 12pk,FreshCo,140,0,3.40,6.49,6,4,,40,44,39,42,47,41,38,45,43,46,40,44",
  "PAN-201,Basmati rice 2kg,Grains Ltd,22,0,3.80,7.49,21,10,,18,20,17,22,19,21,18,20,23,19,21,22",
  "PAN-202,Durum pasta 1kg,Grains Ltd,95,40,1.20,2.79,21,20,,35,31,38,33,36,34,32,37,35,33,36,34",
  "SNK-301,Dark chocolate bar,Cocoa & Co,0,0,1.60,3.99,14,24,,52,47,55,60,49,53,58,61,50,54,57,59",
  "SNK-302,Roasted almonds 500g,Cocoa & Co,48,0,5.90,11.99,14,12,180,14,12,15,13,16,14,12,15,17,13,14,16",
  "HOM-401,LED desk lamp,BrightHome,12,0,14.50,34.99,28,1,,3,2,4,3,2,5,3,4,2,3,4,3",
  "HOM-402,Ceramic mug set,BrightHome,64,0,6.20,15.99,28,6,,5,6,4,7,5,6,5,4,6,5,7,6",
].join("\n") + "\n";
