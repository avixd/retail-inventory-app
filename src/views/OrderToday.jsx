/**
 * Order today: the first screen. Answers three questions in ten seconds:
 * what will run out, what is it worth, and what should I order today. Every line
 * carries its reason, its value in CAD and its assumptions; one position is
 * worked through start to finish, including the cost of waiting a week; and the
 * policy replay shows what following these recommendations did on identical
 * simulated demand. Maths: src/data/decisions.js.
 * Files: replenishment.json, dataset.json, policy-replay.json.
 */
import { useMemo, useState } from "react";
import { PackageX, DollarSign, ShoppingCart, FlaskConical, Info, ArrowRight } from "lucide-react";
import ViewHead from "../components/ViewHead";
import { CAD } from "../data/inventory";
import { useMonthFiles } from "../data/useMonthFiles";
import { orderToday, productIndex, replayHeadline, scenarioRow, workedScenario, WAIT_DAYS } from "../data/decisions";

const n0 = (v) => Math.round(v).toLocaleString("en-CA");
const pct = (v, dp = 1) => `${(v * 100).toFixed(dp)}%`;
const signed = (v) => `${v >= 0 ? "+" : "−"}${CAD(Math.abs(v))}`;
const STATUS = { OUT: ["Out of stock", "pill--danger"], BELOW_ROP: ["Below reorder point", "pill--accent"] };
const PAGE = 12;

export default function OrderToday({ viewLabel, onNavigate }) {
  const { loading, files } = useMonthFiles(["replenishment.json", "dataset.json", "policy-replay.json"]);
  const [site, setSite] = useState("all");
  const [showAll, setShowAll] = useState(false);

  const plan = useMemo(() => orderToday(files["replenishment.json"], files["dataset.json"]), [files]);
  const prod = useMemo(() => productIndex(files["dataset.json"]), [files]);
  const proof = replayHeadline(files["policy-replay.json"]);

  const title = "What to order today";
  if (loading) return <><ViewHead viewLabel={viewLabel} title={title} /><p className="empty-note">Loading today's positions…</p></>;
  if (!files["replenishment.json"]) {
    return <><ViewHead viewLabel={viewLabel} title={title} /><p className="empty-note">Replenishment data isn't published for this month.</p></>;
  }

  const sites = [...new Set(plan.rows.map((r) => r.location))].sort();
  const rows = plan.rows.filter((r) => site === "all" || r.location === site);
  const shown = showAll ? rows : rows.slice(0, PAGE);
  const ex = workedScenario(scenarioRow(plan.rows), prod.get(scenarioRow(plan.rows)?.sku));

  const answers = [
    { icon: PackageX, tone: "#d0563f", q: "What will run out?",
      val: `${plan.willRunOut} positions`, sub: `${plan.out} already out of stock; the rest can't cover their resupply time` },
    { icon: DollarSign, tone: "#f4a63b", q: "What is it worth?",
      val: CAD(plan.atRisk), sub: "sales at risk over the resupply time, at retail price" },
    { icon: ShoppingCart, tone: "#2e9e6b", q: "What should I order today?",
      val: CAD(plan.orderValue), sub: `${plan.willRunOut} order lines at cost, listed below with the reason for each` },
  ];

  return (
    <>
      <ViewHead
        viewLabel={viewLabel}
        title={title}
        desc="Positions that run out before a resupply can arrive, what the gap is worth, and the order the policy recommends. All data is simulated."
      />

      <section className="answer-row" aria-label="Today's answers">
        {answers.map(({ icon: Icon, tone, q, val, sub }) => (
          <div className="answer" key={q} style={{ "--tone": tone }}>
            <div className="answer__q"><Icon size={16} aria-hidden="true" /> {q}</div>
            <div className="answer__val">{val}</div>
            <div className="answer__sub">{sub}</div>
          </div>
        ))}
      </section>

      {proof && (
        <section className="proof" aria-label="Evidence from the policy replay">
          <div className="proof__icon"><FlaskConical size={20} aria-hidden="true" /></div>
          <div className="proof__body">
            <div className="proof__eyebrow">Does following these orders pay? Replayed on the last {proof.days} days of simulated demand</div>
            <p className="proof__text">
              Same demand, two policies. This engine against the business's own rule of thumb:{" "}
              <b>{signed(proof.contribution)}</b> contribution ({signed(proof.annualised)} a year),{" "}
              <b>{CAD(Math.abs(proof.workingCapital))}</b> {proof.workingCapital >= 0 ? "less" : "more"} stock carried, and unit fill{" "}
              {pct(proof.fillBusiness)} → <b>{pct(proof.fillEngine)}</b>.
            </p>
          </div>
          <button className="btn btn--ghost btn--sm" onClick={() => onNavigate?.("trust:replay")}>
            How it was tested <ArrowRight size={14} aria-hidden="true" />
          </button>
        </section>
      )}

      <div className="chart-card" style={{ marginBottom: 16 }}>
        <div className="chart-card__head">
          <div>
            <h2 className="chart-card__title">Order list</h2>
            <p className="chart-card__sub">Most urgent first (out of stock, then by sales at risk). Quantities are the policy's recommendation, rounded to pack size.</p>
          </div>
          <label className="select-label">
            Site{" "}
            <select value={site} onChange={(e) => setSite(e.target.value)}>
              <option value="all">All sites</option>
              {sites.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </div>
        {rows.length === 0 ? <p className="empty-note">Nothing to order at this site today.</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th><th>Site</th><th>Status</th><th>Why</th>
                  <th className="num-cell">Order</th><th className="num-cell">Value (cost)</th><th className="num-cell">At risk (retail)</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={`${r.sku}-${r.location}`}>
                    <td><b>{r.name}</b><div className="muted-note">{r.sku} · class {r.abc ?? "–"}</div></td>
                    <td className="nowrap">{r.location}</td>
                    <td><span className={`pill ${STATUS[r.status][1]}`}>{STATUS[r.status][0]}</span></td>
                    <td className="why-cell">
                      {r.reason}
                      <div className="muted-note">Assumes {pct(r.serviceLevel, 0)} service level, lead time {Math.round(r.leadTimeMean)} ± {Math.round(r.leadTimeSd)} days, {r.avgDailyDemand.toFixed(1)} units/day.</div>
                    </td>
                    <td className="num-cell">{n0(r.recommendedQty)}</td>
                    <td className="num-cell">{CAD(r.recommendedValue)}</td>
                    <td className="num-cell">{CAD(r.atRisk)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > PAGE && (
          <button className="btn btn--ghost btn--sm" style={{ marginTop: 10 }} onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show the top 12" : `Show all ${rows.length} lines`}
          </button>
        )}
      </div>

      {ex && (
        <div className="chart-card scenario" style={{ marginBottom: 16 }}>
          <div className="chart-card__head">
            <div>
              <h2 className="chart-card__title">Worked example: {ex.name} at {ex.location}</h2>
              <p className="chart-card__sub">One position, start to finish: the risk, the order, and what a week's delay costs.</p>
            </div>
          </div>
          <ol className="scenario__steps">
            <li><b>The risk.</b> Demand runs at {ex.d.toFixed(1)} units a day. Stock on hand lasts {ex.cover < 1 ? "less than a day" : `${ex.cover.toFixed(1)} days`}; a resupply takes {ex.lead.toFixed(1)} days.</li>
            <li><b>The policy.</b> At a {pct(ex.serviceLevel, 0)} service level it holds {n0(ex.safetyStock)} units of safety stock and reorders at {n0(ex.reorderPoint)}. The position (on hand + on order + in transit) is {n0(ex.position)}, so it is time to order.</li>
            <li><b>The order.</b> {n0(ex.qty)} units, {CAD(ex.value)} at cost: the larger of the economic order quantity ({n0(ex.eoq)}) and what restores the reorder point plus a week's demand, rounded to the pack.</li>
            <li><b>Ordered today,</b> {n0(ex.shortToday)} units of demand still arrive before the stock does{ex.shortToday > 0 ? " (the gap that already exists)" : ""}.</li>
            <li><b>Ordered in {WAIT_DAYS} days,</b> that grows to {n0(ex.shortWait)} units. At {CAD(ex.margin)} gross margin a unit, <b>waiting a week costs {CAD(ex.costOfWaiting)}</b>.</li>
          </ol>
          {ex.isDc && <p className="muted-note">A DC shortage reaches store shelves, so it is costed like a lost sale: an upper bound.</p>}
        </div>
      )}

      <details className="method-box">
        <summary><Info size={14} style={{ verticalAlign: "-2px" }} aria-hidden="true" /> How these numbers are calculated</summary>
        <ul>
          <li><b>Will run out:</b> positions out of stock or with inventory position (on hand + on order + in transit) at or below the reorder point.</li>
          <li><b>Reorder point</b> = average daily demand × lead time + safety stock; safety stock = z × √(L·σ<sub>d</sub>² + d̄²·σ<sub>L</sub>²), from the last 91 days of demand (sales + lost sales) and the supplier's actual lead times. Stores never fall below their display minimum.</li>
          <li><b>At risk</b> = max(0, daily demand × lead time − on hand) × retail price.</li>
          <li><b>Service level</b> by ABC class: A 98%, B 95%, C 90%. Change it on Forecast &amp; service → Service levels.</li>
          <li><b>Not modelled:</b> supplier minimum order values, truck fill, and budget limits on how much can be ordered in one day.</li>
        </ul>
      </details>
    </>
  );
}
