/**
 * Policy replay: the evidence behind "follow these orders". The same simulated
 * demand is replayed under the business's own rule of thumb, this engine's
 * recommendations reviewed daily, and the same engine ordering from each supplier one
 * day a week; each is scored the way finance would. Method: retail-inventory-backend/pipeline/retail_pipeline/analytics/policy_replay.py.
 * File: policy-replay.json (API: /api/v1/analytics/policy-replay).
 */
import { FlaskConical, Info } from "lucide-react";
import ViewHead from "../components/ViewHead";
import { CAD } from "../data/inventory";
import { useMonthFiles } from "../data/useMonthFiles";
import { replayHeadline } from "../data/decisions";

const pct = (v, dp = 1) => (v == null ? "–" : `${(v * 100).toFixed(dp)}%`);
const x2 = (v) => (v == null ? "–" : `${v.toFixed(2)}×`);
const n0 = (v) => (v == null ? "–" : Math.round(v).toLocaleString("en-CA"));
const signed = (v) => `${v >= 0 ? "+" : "−"}${CAD(Math.abs(v))}`;

const ROWS = [
  ["Revenue", "revenue", CAD], ["Gross margin", "grossMargin", CAD],
  ["Margin lost to stock-outs", "lostMargin", CAD, true],
  ["Average inventory at cost", "avgInventoryCost", CAD, true],
  ["· in stores", "avgStoreInventoryCost", CAD], ["· in DCs", "avgDcInventoryCost", CAD],
  ["Holding cost (25% a year)", "holdingCost", CAD, true],
  ["Purchase orders placed", "purchaseOrders", n0], ["Store transfers", "transfers", n0],
  ["Ordering cost", "orderingCost", CAD, true],
  ["Contribution (margin − holding − ordering)", "contribution", CAD],
  ["Unit fill rate (units sold ÷ demand)", "unitFill", pct],
  ["Store-days out of stock", "stockoutDayRate", pct, true],
  ["Inventory turns", "turns", x2], ["GMROI", "gmroi", x2],
];

export default function PolicyReplay({ viewLabel }) {
  const { loading, files } = useMonthFiles(["policy-replay.json"]);
  const r = files["policy-replay.json"];
  const h = replayHeadline(r);
  const title = "Policy replay";

  if (loading) return <><ViewHead viewLabel={viewLabel} title={title} /><p className="empty-note">Loading the replay…</p></>;
  if (!h) return <><ViewHead viewLabel={viewLabel} title={title} /><p className="empty-note">No replay is published for this month-end (not enough history before its window).</p></>;

  const w = r.engineWeekly, dw = r.differenceWeekly;
  // Green / red: better or worse than the business rule of thumb on that line.
  const better = (arm, key, lowerIsBetter) => {
    const b = r.business[key], e = arm?.[key];
    if (b == null || e == null || Math.abs(e - b) < 1e-9) return "";
    return (lowerIsBetter ? e < b : e > b) ? "cell--good" : "cell--bad";
  };

  return (
    <>
      <ViewHead
        viewLabel={viewLabel}
        title={title}
        desc={`Would following the engine have paid? The ${h.days} days to ${h.windowEnd}, replayed under each policy on identical simulated demand.`}
      />

      <section className="proof" aria-label="Headline">
        <div className="proof__icon"><FlaskConical size={20} aria-hidden="true" /></div>
        <div className="proof__body">
          <div className="proof__eyebrow">Engine minus business, {h.windowStart} to {h.windowEnd}</div>
          <p className="proof__text">
            <b>{signed(h.contribution)}</b> contribution ({signed(h.annualised)} a year) ·{" "}
            <b>{CAD(Math.abs(h.workingCapital))}</b> {h.workingCapital >= 0 ? "less" : "more"} average inventory ·{" "}
            {signed(h.lostMarginAvoided)} margin kept from stock-outs ·{" "}
            fill {h.fillPts >= 0 ? "+" : ""}{h.fillPts.toFixed(1)} pts ·{" "}
            {CAD(Math.abs(h.extraOrdering))} {h.extraOrdering >= 0 ? "more" : "less"} spent on placing orders.
          </p>
          {w && dw && (
            <p className="proof__text">
              <b>Ordering weekly instead</b> (each supplier on one fixed day): {signed(dw.contribution)} contribution,{" "}
              {CAD(Math.abs(dw.workingCapitalFreed))} {dw.workingCapitalFreed >= 0 ? "less" : "more"} inventory, with{" "}
              {n0(w.purchaseOrders)} purchase orders against {n0(r.engine.purchaseOrders)} reviewing daily and{" "}
              {n0(r.business.purchaseOrders)} under the rule of thumb.
            </p>
          )}
        </div>
      </section>

      <div className="chart-card" style={{ marginBottom: 16 }}>
        <div className="chart-card__head">
          <div>
            <h2 className="chart-card__title">Each policy, scored</h2>
            <p className="chart-card__sub">Green: better than the rule of thumb on that line. Red: worse. Totals over the window.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Measure</th><th className="num-cell">Business rule of thumb</th><th className="num-cell">Engine, daily review</th>
              {w && <th className="num-cell">Engine, weekly orders</th>}</tr></thead>
            <tbody>
              {ROWS.map(([label, key, fmt, lower]) => (
                <tr key={key}>
                  <td>{label}</td>
                  <td className="num-cell">{fmt(r.business[key])}</td>
                  <td className={`num-cell ${better(r.engine, key, lower)}`}>{fmt(r.engine[key])}</td>
                  {w && <td className={`num-cell ${better(w, key, lower)}`}>{fmt(w[key])}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {r.constrained && <ConstrainedWorld c={r.constrained} />}

      <div className="chart-card" style={{ marginBottom: 16 }}>
        <div className="chart-card__head">
          <div>
            <h2 className="chart-card__title">By ABC class</h2>
            <p className="chart-card__sub">Where the difference comes from. A = top 80% of revenue.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Class</th><th className="num-cell">Fill · business</th><th className="num-cell">Fill · engine</th>
                <th className="num-cell">Lost margin · business</th><th className="num-cell">Lost margin · engine</th>
                <th className="num-cell">Inventory · business</th><th className="num-cell">Inventory · engine</th></tr>
            </thead>
            <tbody>
              {["A", "B", "C"].map((c) => {
                const b = r.byClass.find((x) => x.abc === c && x.arm === "business");
                const e = r.byClass.find((x) => x.abc === c && x.arm === "engine");
                if (!b || !e) return null;
                return (
                  <tr key={c}>
                    <td><b>{c}</b></td>
                    <td className="num-cell">{pct(b.unitFill)}</td><td className="num-cell">{pct(e.unitFill)}</td>
                    <td className="num-cell">{CAD(b.lostMargin)}</td><td className="num-cell">{CAD(e.lostMargin)}</td>
                    <td className="num-cell">{CAD(b.avgInventoryCost)}</td><td className="num-cell">{CAD(e.avgInventoryCost)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <details className="method-box" open>
        <summary><Info size={14} style={{ verticalAlign: "-2px" }} aria-hidden="true" /> How the replay works, and what it does not prove</summary>
        <ul>
          <li><b>Same starting point.</b> The simulation is rebuilt from its seed up to the start of the window, reproducing the published history exactly, then copied once per policy.</li>
          <li><b>Same demand.</b> Every copy draws demand from one random stream keyed by date, so the only difference between them is the replenishment policy. Supplier lead times, partial deliveries and defects follow each policy's own orders.</li>
          <li><b>Business rule of thumb:</b> what generated the history. Stores reorder to a few days' cover; DCs buy about 75 days of demand per order.</li>
          <li><b>Engine, daily review:</b> the recommendations on the Order today screen, recomputed daily from the trailing 91 days of demand and the supplier's actual lead times. No future data is used.</li>
          <li><b>Engine, weekly orders:</b> the same engine, but each supplier is ordered from on one fixed day a week, as a buying team would batch orders. Safety stock covers the lead time plus the week to the next order day.</li>
          <li><b>Scoring:</b> contribution = gross margin − holding cost (25% of average inventory a year) − ordering cost ($75 a purchase order, $10 a store transfer). Lost margin values each unit of unmet demand at its gross margin.</li>
          <li><b>Not proven:</b> demand is simulated, so this shows the engine works on demand that behaves like the simulation's. On real demand the effect will differ. It also assumes every recommendation is followed, with no planner overrides.</li>
        </ul>
      </details>
    </>
  );
}

/** The same replay with every policy facing the ordering constraints (ADR 0017). */
function ConstrainedWorld({ c }) {
  const arms = [["Business rule of thumb", c.business, null], ["Engine, daily review", c.engine, c.difference],
    ["Engine, weekly orders", c.engineWeekly, c.differenceWeekly]].filter(([, a]) => a);
  const rows = [
    ["Contribution", (a) => CAD(a.contribution)],
    ["vs the rule of thumb", (a, d) => (d ? signed(d.contribution) : "–")],
    ["Average inventory at cost", (a) => CAD(a.avgInventoryCost)],
    ["Unit fill", (a) => pct(a.unitFill)],
    ["Purchase orders", (a) => n0(a.purchaseOrders)],
    ["Freight (per truck started)", (a) => CAD(a.freightCost ?? 0)],
    ["Stock expired (at cost)", (a) => CAD(a.spoilageCost ?? 0)],
  ];
  return (
    <div className="chart-card" style={{ marginBottom: 16 }}>
      <h2 className="chart-card__title">In a constrained world</h2>
      <p className="chart-card__sub">
        The same replay, with every policy facing the rules a buying team works under: supplier minimum order values,
        freight for every truck started, a monthly buying budget, and shelf life (short-life stock expires and is written off).
        The values are typical assumptions, not real supplier terms. The engine knows the rules: it caps short-life orders,
        shares freight across a truck, keeps to 120 days of cover and cuts class C first when over budget.
      </p>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Policies in a constrained world">
        <table className="table">
          <thead><tr><th>Measure</th>{arms.map(([n]) => <th key={n} className="num-cell">{n}</th>)}</tr></thead>
          <tbody>
            {rows.map(([label, f]) => (
              <tr key={label}><td>{label}</td>{arms.map(([n, a, d]) => <td key={n} className="num-cell">{f(a, d)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
