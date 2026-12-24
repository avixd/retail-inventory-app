/**
 * Decision maths for the "Order today" screen and the policy replay.
 * Pure functions over one month's published files, so every figure is testable
 * (tests/decisions.test.mjs) and the same code runs for every month-end.
 */

const items = (x) => (Array.isArray(x) ? x : x?.items ?? []);
const STATUS_RANK = { OUT: 0, BELOW_ROP: 1, LOW: 2, OK: 3 };
export const WAIT_DAYS = 7; // the "cost of waiting" scenario: ordering a week later

/** Product master by SKU: cost, price and unit margin. */
export function productIndex(dataset) {
  return new Map(items(dataset?.products).map((p) => [p.sku, {
    ...p, margin: Math.max((p.unitPrice ?? 0) - (p.unitCost ?? 0), 0),
  }]));
}

/**
 * Why a position needs an order, in plain words, from the published policy fields.
 * Days of cover = on hand / average daily demand; the order is due when the
 * inventory position (on hand + on order + in transit) is at or below the
 * reorder point, which covers demand over the lead time plus safety stock.
 */
export function reasonFor(r) {
  const cover = r.avgDailyDemand > 0 ? r.onHand / r.avgDailyDemand : Infinity;
  const coverText = r.onHand <= 0 ? "No stock on hand"
    : `${r.onHand.toLocaleString("en-CA")} on hand covers ${cover < 1 ? "under a day" : Math.floor(cover) === 1 ? "1 day" : `${Math.floor(cover)} days`}`;
  return `${coverText}; resupply takes ${Math.round(r.leadTimeMean)} days. `
    + `Position ${r.inventoryPosition.toLocaleString("en-CA")} is at or below the reorder point of ${r.reorderPoint.toLocaleString("en-CA")}.`;
}

/**
 * The order list: every position the policy says to order today (status OUT or
 * BELOW_ROP with a recommended quantity), most urgent first, then by value.
 * "At risk" = demand over one lead time that current stock can't cover, at retail
 * price: max(0, d x L - on hand) x price (the month-end summary's sales at risk).
 */
export function orderToday(replenishment, dataset) {
  const prod = productIndex(dataset);
  const rows = items(replenishment)
    .filter((r) => (r.status === "OUT" || r.status === "BELOW_ROP") && r.recommendedQty > 0)
    .map((r) => {
      const p = prod.get(r.sku);
      const atRiskUnits = Math.max(0, r.avgDailyDemand * r.leadTimeMean - r.onHand);
      return {
        ...r,
        department: p?.department ?? "",
        atRisk: atRiskUnits * (p?.unitPrice ?? 0),
        reason: reasonFor(r),
      };
    })
    .sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.atRisk - a.atRisk);
  return {
    rows,
    willRunOut: rows.length,
    out: rows.filter((r) => r.status === "OUT").length,
    atRisk: rows.reduce((s, r) => s + r.atRisk, 0),
    orderValue: rows.reduce((s, r) => s + (r.recommendedValue || 0), 0),
  };
}

/**
 * One position worked start to finish: how long current stock lasts, how much
 * demand goes unmet if the order is placed today versus a week later, and what
 * that week costs in lost gross margin.
 *   cover          = on hand / d                         (days)
 *   short(today)   = max(0, L - cover) x d               units the order can't arrive in time for
 *   short(wait)    = max(0, L + 7 - cover) x d
 *   cost of waiting = (short(wait) - short(today)) x unit margin
 * A DC shortage reaches store shelves, so it is costed like a lost sale: an upper bound.
 */
export function workedScenario(row, product) {
  if (!row || !(row.avgDailyDemand > 0)) return null;
  const d = row.avgDailyDemand;
  const cover = Math.max(row.onHand, 0) / d;
  const shortToday = Math.max(0, row.leadTimeMean - cover) * d;
  const shortWait = Math.max(0, row.leadTimeMean + WAIT_DAYS - cover) * d;
  const margin = product?.margin ?? 0;
  return {
    sku: row.sku, name: row.name, location: row.location, isDc: row.location.startsWith("WH"),
    d, cover, lead: row.leadTimeMean, serviceLevel: row.serviceLevel, safetyStock: row.safetyStock,
    reorderPoint: row.reorderPoint, position: row.inventoryPosition, qty: row.recommendedQty,
    value: row.recommendedValue, eoq: row.eoq, margin,
    shortToday, shortWait, costOfWaiting: (shortWait - shortToday) * margin,
  };
}

/** The position to work through: the most valuable at-risk line with demand. */
export function scenarioRow(rows) {
  return [...rows].filter((r) => r.avgDailyDemand > 0)
    .sort((a, b) => b.avgDailyDemand * (b.recommendedValue || 0) - a.avgDailyDemand * (a.recommendedValue || 0))[0] ?? null;
}

/** Headline of the policy replay, or null when the month has none. */
export function replayHeadline(replay) {
  if (!replay?.available || !replay.difference) return null;
  const { business: b, engine: e, difference: diff, days } = replay;
  return {
    days, windowStart: replay.windowStart, windowEnd: replay.windowEnd,
    contribution: diff.contribution, annualised: diff.contributionAnnualised,
    workingCapital: diff.workingCapitalFreed, lostMarginAvoided: diff.lostMarginAvoided,
    fillPts: diff.unitFillPts, stockoutPts: diff.stockoutPts, extraOrdering: diff.extraOrderingCost,
    holdingSaved: diff.holdingCostSaved,
    fillBusiness: b.unitFill, fillEngine: e.unitFill,
    stockoutBusiness: b.stockoutDayRate, stockoutEngine: e.stockoutDayRate,
    gmroiBusiness: b.gmroi, gmroiEngine: e.gmroi,
  };
}
