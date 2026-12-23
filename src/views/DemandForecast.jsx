/**
 * Demand Forecast: how good are the forecasts, and what do they say?
 * The forecast is a combination (mean of SES, 4-week average and seasonal naive).
 * Headline accuracy is measured on a 16-week HOLDOUT (each method's back-test on
 * earlier weeks is shown too), by
 * horizon and by ABC/XYZ class, including where the naive baseline wins;
 * a per-SKU chart of 26 weeks of actual network demand and the 8-week forecast
 * with its 80% interval, the model mix, and the hardest SKUs to forecast.
 * Files: forecast-accuracy.json, forecast-network.json (per month-end).
 */
import { useMemo, useState } from "react";
import { Target, Gauge, TrendingDown, Layers, Info } from "lucide-react";
import ViewHead from "../components/ViewHead";
import { ForecastViz, LineViz } from "../components/Charts";
import { PALETTE } from "../components/palette";
import { PRODUCTS } from "../data/inventory";
import { useMonthFiles, itemsOf } from "../data/useMonthFiles";

const MODEL_LABEL = {
  ses: "Simple exponential smoothing",
  holt_winters: "Holt-Winters (trend + 52-week season)",
  seasonal_naive: "Seasonal naive (same week last year)",
  croston_sba: "Croston-SBA (intermittent demand)",
  moving_average_4: "4-week moving average",
  combination: "Combination (the forecast)",
};
const ROLE = { combination: "The forecast", ses: "In the combination", moving_average_4: "In the combination",
  seasonal_naive: "In the combination; also the baseline" };
const pct = (v) => (v == null ? "–" : `${(v * 100).toFixed(1)}%`);
const shortWeek = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-CA", { day: "numeric", month: "short", timeZone: "UTC" });

export default function DemandForecast({ viewLabel }) {
  const { loading, files } = useMonthFiles(["forecast-accuracy.json", "forecast-network.json"]);
  const acc = files["forecast-accuracy.json"];
  const network = itemsOf(files["forecast-network.json"]);
  const bySku = useMemo(() => acc?.bySku ?? [], [acc]);
  const defaultSku = useMemo(
    () => [...bySku].sort((a, b) => b.units52w - a.units52w)[0]?.sku ?? "", [bySku]);
  const [picked, setPicked] = useState("");
  const sku = picked || defaultSku;
  const name = (s) => PRODUCTS.find((p) => p.sku === s)?.name ?? s;

  const series = useMemo(() => network.filter((r) => r.sku === sku).map((r) => ({
    week: shortWeek(r.weekStart),
    actual: r.actual ?? undefined,
    forecast: r.forecast ?? undefined,
    band: r.forecast != null ? [r.lower80, r.upper80] : undefined,
  })), [network, sku]);

  if (loading) return <><ViewHead viewLabel={viewLabel} title="Demand Forecast" /><p className="empty-note">Loading forecasts…</p></>;
  if (!acc) return <><ViewHead viewLabel={viewLabel} title="Demand Forecast" /><p className="empty-note">Forecast data isn't published for this month.</p></>;

  const skuAcc = bySku.find((r) => r.sku === sku);
  const ho = acc.holdout;
  const hoGain = ho?.baselineWape && ho?.chosenWape != null ? 1 - ho.chosenWape / ho.baselineWape : null;
  const hardest = [...bySku].sort((a, b) => (b.chosenWape ?? 0) - (a.chosenWape ?? 0)).slice(0, 8);
  const kpis = [
    { icon: Target, label: `Forecast error (WAPE) on a ${ho?.weeks ?? 16}-week holdout`, val: pct(ho?.chosenWape), tone: "#1a6790" },
    { icon: Gauge, label: "Baseline on the same weeks: same week last year", val: pct(ho?.baselineWape), tone: "#8aa0ac" },
    { icon: TrendingDown, label: "Error removed vs baseline (holdout)",
      val: hoGain == null ? "–" : `${hoGain >= 0 ? "" : "−"}${Math.abs(hoGain * 100).toFixed(0)}%`, tone: hoGain != null && hoGain < 0 ? "#d0563f" : "#2e9e6b" },
    { icon: Layers, label: "Series where the baseline did better", val: ho ? `${ho.seriesNaiveBetter} of ${ho.series}` : "–", tone: "#7a5cc4" },
  ];
  const horizon = (ho?.byHorizon ?? []).map((r) => ({
    week: `+${r.horizon}`, chosen: r.chosenWape == null ? null : +(r.chosenWape * 100).toFixed(1),
    baseline: r.baselineWape == null ? null : +(r.baselineWape * 100).toFixed(1),
  }));

  return (
    <>
      <ViewHead
        viewLabel={viewLabel}
        title="Demand Forecast"
        desc="Weekly demand forecasts for every SKU at every store: the average of three simple methods. Accuracy is measured on the last 16 weeks, forecast only from earlier data."
      />

      <div className="kpi-status-row">
        {kpis.map(({ icon: Icon, label, val, tone }) => (
          <div className="kpi-status" key={label} style={{ "--tone": tone }}>
            <div className="kpi-status__icon"><Icon size={20} /></div>
            <div>
              <div className="kpi-status__val">{val}</div>
              <div className="kpi-status__label">{label}</div>
            </div>
          </div>
        ))}
      </div>

      {acc.promotions?.weeksWape != null && (() => {
        const p = acc.promotions;
        const gainPts = (p.weeksWapeNoLift - p.weeksWape) * 100;
        // Say only what the back-test supports: a material gain, a small one, none, or a loss.
        const headline = gainPts >= 2 ? "Modelling promotions cuts promotion-week error"
          : gainPts > 0.2 ? "Promotions are modelled; the gain is small this month"
          : gainPts >= -0.2 ? "Promotions are modelled; no gain this month"
          : "The promotion lift makes promotion weeks worse this month";
        return (
          <div className={`chart-card promo-callout${gainPts < -0.2 ? " promo-callout--warn" : ""}`} style={{ marginBottom: 16 }}>
            <div>
              <h4 className="chart-card__title">{headline}</h4>
              <p className="chart-card__sub">
                In promotion weeks the back-test error is <b>{pct(p.weeksWape)}</b> with the promotion lift, against{" "}
                <b>{pct(p.weeksWapeNoLift)}</b> without it.
                {p.medianLift != null && (
                  <> The lift is estimated per department, pooled across stores and pulled towards the network figure when evidence is thin: typically, a 20% discount raises demand by about{" "}
                  <b>{Math.round(p.medianLift * 20)}%</b>.</>
                )}
                {gainPts < -0.2 ? <> The lift over-corrects this month; treat promotion-week forecasts with caution.</>
                  : gainPts < 2 && <> Week-to-week demand swings, not promotions, account for most of the remaining error.</>}
              </p>
            </div>
          </div>
        );
      })()}

      <div className="chart-card" style={{ marginBottom: 16 }}>
        <div className="chart-card__head">
          <div>
            <h4 className="chart-card__title">{name(sku)} · network demand and 8-week forecast</h4>
            <p className="chart-card__sub">
              Units per week across all stores (sold + lost to stock-outs). Back-test error for this SKU (weeks before the holdout):
              {" "}<b>{pct(skuAcc?.chosenWape)}</b> vs baseline {pct(skuAcc?.baselineWape)}.
            </p>
          </div>
          <label className="as-of">
            <span className="as-of__label">SKU</span>
            <select value={sku} onChange={(e) => setPicked(e.target.value)} aria-label="Choose a SKU">
              {[...bySku].sort((a, b) => b.units52w - a.units52w).map((r) => (
                <option key={r.sku} value={r.sku}>{r.sku} · {name(r.sku)}</option>
              ))}
            </select>
          </label>
        </div>
        <ForecastViz data={series} />
      </div>

      {ho && (
        <div className="chart-grid" style={{ marginBottom: 16 }}>
          <div className="chart-card">
            <div className="chart-card__head">
              <div>
                <h4 className="chart-card__title">Holdout error by weeks ahead</h4>
                <p className="chart-card__sub">WAPE, %. Lower is better. Error is lowest one week out and higher further out.</p>
              </div>
            </div>
            <LineViz data={horizon} xKey="week" height={220} series={[
              { key: "chosen", name: "Forecast (combination)", color: PALETTE.teal },
              { key: "baseline", name: "Same week last year", color: PALETTE.red },
            ]} />
          </div>
          <div className="chart-card">
            <div className="chart-card__head">
              <div>
                <h4 className="chart-card__title">Holdout error by ABC/XYZ class</h4>
                <p className="chart-card__sub">A = top 80% of revenue; X = steady demand, Z = erratic. Rows marked are where the baseline wins.</p>
              </div>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Class</th><th className="num-cell">Series</th><th className="num-cell">Forecast</th><th className="num-cell">Baseline</th><th>Better</th></tr></thead>
                <tbody>
                  {ho.byClass.map((c) => (
                    <tr key={c.abc + c.xyz}>
                      <td style={{ fontWeight: 700 }}>{c.abc}{c.xyz}</td>
                      <td className="num-cell">{c.series}</td>
                      <td className="num-cell">{pct(c.chosenWape)}</td>
                      <td className="num-cell">{pct(c.baselineWape)}</td>
                      <td>{c.naiveWins ? <span className="pill pill--danger">Baseline</span> : <span className="pill pill--success">Forecast</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <div className="chart-grid" style={{ marginBottom: 16 }}>
        <div className="chart-card">
          <div className="chart-card__head"><h4 className="chart-card__title">Every method, back-tested</h4></div>
          <table className="table">
            <thead><tr><th>Method</th><th>Role</th><th className="num-cell">Back-test error</th></tr></thead>
            <tbody>
              {[...acc.byModel].sort((a, b) => (a.wape ?? 9) - (b.wape ?? 9)).map((m) => (
                <tr key={m.model}>
                  <td style={m.model === "combination" ? { fontWeight: 700 } : undefined}>{MODEL_LABEL[m.model] ?? m.model}</td>
                  <td>{ROLE[m.model] ?? "For comparison"}</td>
                  <td className="num-cell">{pct(m.wape)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="chart-card">
          <div className="chart-card__head"><h4 className="chart-card__title">Hardest SKUs to forecast (back-test)</h4></div>
          <table className="table">
            <thead><tr><th>SKU</th><th>Product</th><th className="num-cell">Forecast</th><th className="num-cell">Baseline</th></tr></thead>
            <tbody>
              {hardest.map((r) => (
                <tr key={r.sku} className="row-link" onClick={() => setPicked(r.sku)} style={{ cursor: "pointer" }}>
                  <td style={{ fontWeight: 700 }}>{r.sku}</td>
                  <td>{name(r.sku)}</td>
                  <td className="num-cell" style={{ fontWeight: 700 }}>{pct(r.chosenWape)}</td>
                  <td className="num-cell">{pct(r.baselineWape)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <details className="method-box">
        <summary><Info size={14} style={{ verticalAlign: "-2px" }} /> How the forecasts are made and judged</summary>
        <ul>
          <li><b>Demand, not sales:</b> each store series is units sold <i>plus units lost to stock-outs</i>, so an empty shelf isn't mistaken for low demand.</li>
          <li><b>The forecast:</b> the average of three simple methods (exponential smoothing, the last 4 weeks' average, and the same week last year), with promotion lift applied. Picking one model per series from a short back-test was tried first; on real Walmart data and on this simulation the combination was more accurate in every window tested.</li>
          <li><b>Back-test:</b> every method, including those not in the combination, forecasts 8 weeks from 4 origins on the weeks <i>before</i> the holdout. The table shows each one's error.</li>
          <li><b>Holdout (the headline):</b> the last 16 weeks. The combination and the baseline each forecast them from 2 origins, trained only on earlier data. The combination was chosen using these windows among others, so this figure carries slight optimism; the model card has the full comparison.</li>
          <li><b>Error (WAPE):</b> sum of |forecast − actual| ÷ sum of actual, weighted across series by 52-week demand. Lower is better.</li>
          <li><b>Baseline:</b> "same week last year". A forecast that can't beat it isn't adding value; the table shows where that happens.</li>
          <li><b>Network view:</b> store forecasts are summed; the 80% band combines store uncertainty assuming independent errors.</li>
          <li><b>Promotions:</b> demand is modelled as base × (1 + β × weekly average discount). β is estimated per department from past promotions against nearby non-promotion weeks, pooled across store series and shrunk towards the network figure, removed before fitting, and re-applied to planned promotion weeks. In the back-test, β is re-estimated using only data before each cut.</li>
          <li><b>Not yet modelled:</b> permanent price changes (elasticity) and cannibalisation between products.</li>
        </ul>
      </details>
    </>
  );
}
