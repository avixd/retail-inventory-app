/**
 * Application shell + client-side router.
 *
 * Four decision areas (Sidebar NAV_ITEMS), each with its supporting views as
 * tabs (SECTIONS). Navigation state is { section, tab }; views may call
 * onNavigate("section:tab") or a section id to link elsewhere. Every view is
 * lazy-loaded, so the first screen downloads only its own code.
 */
import { lazy, useState } from "react";
import Header from "./components/Header";
import Sidebar from "./components/Sidebar";
import { NAV_ITEMS } from "./data/nav";
import Section from "./components/Section";
import { useDataStatus } from "./data/useDataStatus";
import "./App.css";

const v = (load) => lazy(load);
const SECTIONS = {
  today: [
    { id: "order", label: "Order today", component: v(() => import("./views/OrderToday")) },
    { id: "summary", label: "Month-end summary", component: v(() => import("./views/ExecutiveSummary")) },
    { id: "plan", label: "Full replenishment plan", component: v(() => import("./views/ReplenishmentPlan")) },
  ],
  cash: [
    { id: "capital", label: "Working capital", component: v(() => import("./views/WorkingCapital")) },
    { id: "health", label: "Inventory health", component: v(() => import("./views/InventoryHealth")) },
    { id: "overview", label: "Stock by site", component: v(() => import("./views/InventoryOverview")) },
    { id: "offshelf", label: "Warehouse reserve", component: v(() => import("./views/OffShelf")) },
    { id: "sites", label: "Site performance", component: v(() => import("./views/SitePerformance")) },
  ],
  trust: [
    { id: "forecast", label: "Forecast accuracy", component: v(() => import("./views/DemandForecast")) },
    { id: "service", label: "Service levels", component: v(() => import("./views/ServiceLevels")) },
    { id: "replay", label: "Policy replay", component: v(() => import("./views/PolicyReplay")) },
  ],
  suppliers: [
    { id: "perf", label: "Supplier performance", component: v(() => import("./views/SupplierPerformance")) },
    { id: "orders", label: "Purchase orders", component: v(() => import("./views/Orders")) },
  ],
  yours: [
    { id: "upload", label: "Plan from your file", component: v(() => import("./views/YourData")) },
  ],
};

// Links written for the earlier sixteen-view layout keep working.
const LEGACY = {
  summary: "today:summary", reorder: "today:order", replenishment: "today:plan",
  overview: "cash:overview", offshelf: "cash:offshelf", health: "cash:health", sites: "cash:sites", capital: "cash:capital",
  forecast: "trust:forecast", service: "trust:service",
  "supplier-perf": "suppliers:perf", orders: "suppliers:orders",
};

function resolve(target) {
  const [section, tab] = (LEGACY[target] ?? target).split(":");
  return SECTIONS[section] ? { section, tab: tab ?? SECTIONS[section][0].id } : null;
}

function App() {
  const [nav, setNav] = useState({ section: "today", tab: "order" });
  // Bumps when snapshot or live data replaces the shared arrays; keying the view
  // on it remounts the screen so every derived number is recomputed.
  const { version } = useDataStatus();
  const go = (target) => { const next = resolve(target); if (next) setNav(next); };
  const label = NAV_ITEMS.find((n) => n.id === nav.section)?.label ?? "";

  return (
    <div className="app-shell">
      <Header />
      <Sidebar active={nav.section} onSelect={go} />
      <main className="main">
        <Section
          key={`${nav.section}-${nav.tab}-${version}`}
          idPrefix={nav.section}
          tabs={SECTIONS[nav.section]}
          tab={nav.tab}
          onTab={(tab) => setNav({ section: nav.section, tab })}
          viewLabel={label}
          onNavigate={go}
        />
      </main>
    </div>
  );
}

export default App;
