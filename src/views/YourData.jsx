/**
 * Your data: run the engine on your own stock file. The CSV is read and planned in the
 * browser (src/data/upload.js, src/data/engine.js); nothing is uploaded anywhere.
 * The engine is the same as the backend's, checked case by case (tests/engine.test.mjs).
 */
import { useMemo, useRef, useState } from "react";
import { Upload, Download, FileSpreadsheet, ShieldCheck, ShoppingCart, DollarSign, PackageX, Truck } from "lucide-react";
import ViewHead from "../components/ViewHead";
import { CAD } from "../data/inventory";
import { COLUMNS, readPositions, SAMPLE_CSV } from "../data/upload";
import { CONFIG, CONSTRAINTS, planOrders } from "../data/engine";

const n0 = (v) => Math.round(v).toLocaleString("en-CA");
const STATUS = { OUT: ["Out of stock", "pill--danger"], BELOW_ROP: ["Below reorder point", "pill--accent"],
  LOW: ["Low", "pill--muted"], OK: ["OK", "pill--success"] };

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

function orderCsv(plan) {
  const head = ["sku", "name", "supplier", "status", "abc", "on_hand", "reorder_point", "safety_stock", "order_qty", "order_value", "notes"];
  const rows = plan.lines.filter((l) => l.qty > 0).map((l) => [l.sku, l.name, l.supplier, l.status, l.abc, l.onHand,
    l.reorderPoint, l.safetyStock, l.qty, l.orderValue.toFixed(2), l.notes.join("; ")]);
  return [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

function NumberField({ label, value, onChange, step = 1, min = 0, suffix }) {
  return (
    <label className="field">
      <span>{label}</span>
      <span className="field__input">
        <input type="number" value={value} step={step} min={min} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} />
        {suffix && <span className="muted-note">{suffix}</span>}
      </span>
    </label>
  );
}

export default function YourData({ viewLabel }) {
  const fileRef = useRef(null);
  const [source, setSource] = useState(null); // { name, text }
  const [rules, setRules] = useState({ shelfLife: true, minOrder: true, truck: true, budget: false });
  const [s, setS] = useState({ holdingRate: CONFIG.holdingRate * 100, orderingCost: CONFIG.orderingCost, reviewDays: CONFIG.reviewDays,
    minOrderValue: "", truckUnits: CONSTRAINTS.truckUnits, freightPerTruck: CONSTRAINTS.freightPerTruck, budget: 10000,
    slA: 98, slB: 95, slC: 90 });
  const set = (k) => (v) => setS((x) => ({ ...x, [k]: v }));

  const parsed = useMemo(() => (source ? readPositions(source.text) : null), [source]);
  const valid = (v, fallback) => (v === "" || v == null || Number.isNaN(v) ? fallback : v);
  const plan = useMemo(() => {
    if (!parsed?.positions.length) return null;
    return planOrders(parsed.positions, {
      holdingRate: valid(s.holdingRate, 25) / 100, orderingCost: valid(s.orderingCost, 75), reviewDays: valid(s.reviewDays, 7),
      serviceLevel: { A: Math.min(valid(s.slA, 98), 99.9) / 100, B: Math.min(valid(s.slB, 95), 99.9) / 100, C: Math.min(valid(s.slC, 90), 99.9) / 100 },
      constraints: rules, minOrderValue: s.minOrderValue === "" ? null : s.minOrderValue,
      truckUnits: Math.max(1, valid(s.truckUnits, 4000)), freightPerTruck: valid(s.freightPerTruck, 350), budget: valid(s.budget, null),
    });
  }, [parsed, rules, s]);

  async function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setSource({ name: f.name, text: await f.text() });
  }

  const lines = plan ? [...plan.lines].sort((a, b) => (b.qty > 0) - (a.qty > 0) || (a.status === "OUT" ? -1 : 0) - (b.status === "OUT" ? -1 : 0)
    || b.salesAtRisk - a.salesAtRisk || b.orderValue - a.orderValue) : [];

  return (
    <>
      <ViewHead viewLabel={viewLabel} title="Plan from your own file"
        desc="Upload a CSV of your stock and get today's order list from the same engine, with your ordering rules applied." />

      <section className="proof proof--info" aria-label="Privacy">
        <div className="proof__icon"><ShieldCheck size={20} aria-hidden="true" /></div>
        <div className="proof__body">
          <div className="proof__eyebrow">Your file stays on this device</div>
          <p className="proof__text">The file is read and planned inside your browser. Nothing is uploaded, stored or sent anywhere; closing the tab forgets it.</p>
        </div>
      </section>

      <div className="chart-card" style={{ marginBottom: 16 }}>
        <div className="chart-card__head">
          <div>
            <h2 className="chart-card__title">1 · Your file</h2>
            <p className="chart-card__sub">One row per item. Give demand as weekly history (week_1, week_2, … oldest first) or as avg_daily_demand and demand_sd.</p>
          </div>
        </div>
        <div className="upload-actions">
          <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={15} aria-hidden="true" /> Choose a CSV file</button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={onFile} hidden aria-label="Choose a CSV file" />
          <button className="btn btn--ghost" onClick={() => setSource({ name: "sample.csv", text: SAMPLE_CSV })}>
            <FileSpreadsheet size={15} aria-hidden="true" /> Try the sample data
          </button>
          <button className="btn btn--ghost" onClick={() => download("control-tower-template.csv", SAMPLE_CSV)}>
            <Download size={15} aria-hidden="true" /> Download the template
          </button>
          {source && <span className="muted-note">Loaded: <b>{source.name}</b>{parsed ? ` · ${parsed.positions.length} items read` : ""}</span>}
        </div>
        <details className="columns-help">
          <summary>Columns the file can have</summary>
          <table className="table">
            <thead><tr><th>Column</th><th>Required</th><th>Meaning</th></tr></thead>
            <tbody>
              {COLUMNS.map((c) => <tr key={c.key}><td><code>{c.label}</code></td><td>{c.required ? "Yes" : ""}</td><td>{c.help}</td></tr>)}
              <tr><td><code>week_1 … week_n</code></td><td>Or daily</td><td>Units sold each week, oldest first (8 or more weeks recommended)</td></tr>
            </tbody>
          </table>
        </details>
        {parsed?.errors.length > 0 && (
          <div className="notice notice--danger" role="alert">
            <b>{parsed.positions.length ? `${parsed.errors.length} row(s) were left out:` : "The file could not be used:"}</b>
            <ul>{parsed.errors.slice(0, 8).map((e) => <li key={e}>{e}</li>)}</ul>
            {parsed.errors.length > 8 && <p>…and {parsed.errors.length - 8} more.</p>}
          </div>
        )}
        {parsed?.warnings.length > 0 && <div className="notice">{parsed.warnings.map((w) => <p key={w}>{w}</p>)}</div>}
      </div>

      <div className="chart-card" style={{ marginBottom: 16 }}>
        <h2 className="chart-card__title">2 · Your rules</h2>
        <p className="chart-card__sub">Defaults are typical values, not your suppliers' terms: change them to match your business.</p>
        <div className="rules-grid">
          <fieldset>
            <legend>Ordering constraints</legend>
            {[["shelfLife", "Shelf life: never order more short-life stock than sells in time"],
              ["minOrder", "Supplier minimum order value: top up small orders"],
              ["truck", "Freight per truck: count trucks and size orders to fill them"],
              ["budget", "Budget: cap today's order, cutting class C before B before A"]].map(([k, label]) => (
              <label className="check" key={k}>
                <input type="checkbox" checked={rules[k]} onChange={(e) => setRules((r) => ({ ...r, [k]: e.target.checked }))} /> {label}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Values</legend>
            <NumberField label="Minimum order value (blank: $1,000, or $2,500 if lead time ≥ 21 days)" value={s.minOrderValue} onChange={set("minOrderValue")} step={100} suffix="$" />
            <NumberField label="Units per truck" value={s.truckUnits} onChange={set("truckUnits")} step={100} min={1} />
            <NumberField label="Freight per truck" value={s.freightPerTruck} onChange={set("freightPerTruck")} step={10} suffix="$" />
            <NumberField label="Today's order budget" value={s.budget} onChange={set("budget")} step={500} suffix="$" />
          </fieldset>
          <fieldset>
            <legend>Policy</legend>
            <NumberField label="Service level, class A" value={s.slA} onChange={set("slA")} step={0.5} min={50} suffix="%" />
            <NumberField label="Service level, class B" value={s.slB} onChange={set("slB")} step={0.5} min={50} suffix="%" />
            <NumberField label="Service level, class C" value={s.slC} onChange={set("slC")} step={0.5} min={50} suffix="%" />
            <NumberField label="Holding cost per year" value={s.holdingRate} onChange={set("holdingRate")} step={1} suffix="%" />
            <NumberField label="Cost of placing an order" value={s.orderingCost} onChange={set("orderingCost")} step={5} suffix="$" />
            <NumberField label="Days between reviews" value={s.reviewDays} onChange={set("reviewDays")} step={1} />
          </fieldset>
        </div>
      </div>

      {plan && (
        <>
          <section className="answer-row" aria-label="Your answers">
            {[
              { icon: PackageX, tone: "#c2412d", q: "What will run out?", val: n0(plan.totals.toOrder), sub: `items to order, ${plan.totals.out} already out of stock` },
              { icon: DollarSign, tone: "var(--accent)", q: "What is it worth?", val: CAD(plan.totals.salesAtRisk), sub: "sales at risk over one lead time (retail)" },
              { icon: ShoppingCart, tone: "var(--teal-700)", q: "What should I order today?", val: CAD(plan.totals.orderValue), sub: `across ${plan.suppliers.length} supplier order(s)` },
              { icon: Truck, tone: "var(--ink-700)", q: "Freight", val: rules.truck ? CAD(plan.totals.freight) : "–", sub: rules.truck ? `${plan.totals.trucks} truck(s)` : "freight rule off" },
            ].map(({ icon: Icon, tone, q, val, sub }) => (
              <div className="answer" key={q} style={{ "--tone": tone }}>
                <div className="answer__q"><Icon size={16} aria-hidden="true" /> {q}</div>
                <div className="answer__val">{val}</div>
                <div className="answer__sub">{sub}</div>
              </div>
            ))}
          </section>

          {plan.suppliers.length > 0 && (
            <div className="chart-card" style={{ marginBottom: 16 }}>
              <h2 className="chart-card__title">Orders by supplier</h2>
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Orders by supplier">
                <table className="table">
                  <thead><tr><th>Supplier</th><th className="num-cell">Lines</th><th className="num-cell">Units</th><th className="num-cell">Value</th>
                    <th className="num-cell">Minimum</th><th className="num-cell">Trucks</th><th className="num-cell">Freight</th></tr></thead>
                  <tbody>
                    {plan.suppliers.map((x) => (
                      <tr key={x.supplier}><td><b>{x.supplier}</b></td><td className="num-cell">{x.lines}</td><td className="num-cell">{n0(x.units)}</td>
                        <td className="num-cell">{CAD(x.value)}</td><td className="num-cell">{x.minOrderValue ? CAD(x.minOrderValue) : "–"}</td>
                        <td className="num-cell">{rules.truck ? x.trucks : "–"}</td><td className="num-cell">{rules.truck ? CAD(x.freight) : "–"}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="chart-card" style={{ marginBottom: 16 }}>
            <div className="chart-card__head">
              <div>
                <h2 className="chart-card__title">Order list</h2>
                <p className="chart-card__sub">Items to order first, most urgent at the top. Every quantity shows the policy behind it.</p>
              </div>
              <button className="btn btn--ghost btn--sm" onClick={() => download("order-list.csv", orderCsv(plan))} disabled={!plan.totals.toOrder}>
                <Download size={14} aria-hidden="true" /> Download the order list
              </button>
            </div>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Order list">
              <table className="table">
                <thead><tr><th>Item</th><th>Status</th><th>Why</th><th className="num-cell">Order</th><th className="num-cell">Value</th></tr></thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.sku}>
                      <td><b>{l.name}</b><div className="muted-note">{l.sku} · {l.supplier} · class {l.abc}</div></td>
                      <td><span className={`pill ${STATUS[l.status][1]}`}>{STATUS[l.status][0]}</span></td>
                      <td className="why-cell">
                        On hand {n0(l.onHand)}{l.onOrder ? ` + ${n0(l.onOrder)} on order` : ""}; reorder point {n0(l.reorderPoint)} (safety stock {n0(l.safetyStock)}).
                        <div className="muted-note">{Math.round(l.serviceLevel * 1000) / 10}% service, lead time {l.ltMean} ± {Math.round(l.ltSd * 10) / 10} days, {l.dMean.toFixed(1)} units/day.{l.notes.length ? ` ${l.notes.join("; ")}.` : ""}</div>
                      </td>
                      <td className="num-cell">{l.qty ? n0(l.qty) : "–"}</td>
                      <td className="num-cell">{l.qty ? CAD(l.orderValue) : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="method-box">
            <b>How the numbers are made.</b> Safety stock = z × √(L·σd² + d²·σL²), reorder point = d·L + safety stock, order quantity = the larger of EOQ and enough to last
            until the next review, in whole packs; z comes from the class's service level. Weekly history becomes daily demand as mean ÷ 7 and σ ÷ √7.
            It is the engine behind the rest of this site, ported line for line and checked against it on 300 generated cases. It is a planning aid:
            check the quantities against what you know about your suppliers and your season.
          </div>
        </>
      )}
    </>
  );
}
