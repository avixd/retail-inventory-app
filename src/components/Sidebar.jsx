/**
 * Primary navigation: four decision areas. Each opens on the view that answers
 * its question; the supporting detail sits in tabs inside it (App.jsx SECTIONS).
 */
import { ShoppingCart, Banknote, LineChart, Gauge, Truck } from "lucide-react";

export const NAV_ITEMS = [
  { id: "today", label: "Order today", icon: ShoppingCart, question: "What will run out, and what should I order?" },
  { id: "cash", label: "Inventory & cash", icon: Banknote, question: "Where is my money tied up?" },
  { id: "trust", label: "Forecast & service", icon: LineChart, question: "Can I trust the numbers, and what service do I buy?" },
  { id: "suppliers", label: "Suppliers", icon: Gauge, question: "Which suppliers earn their volume?" },
];

export default function Sidebar({ active, onSelect }) {
  return (
    <nav className="sidebar" aria-label="Primary">
      <span className="sidebar__label">Decisions</span>
      {NAV_ITEMS.map(({ id, label, icon: Icon, question }) => {
        const isActive = active === id;
        return (
          <button
            key={id}
            className={`nav-item${isActive ? " is-active" : ""}`}
            aria-current={isActive ? "page" : undefined}
            title={question}
            onClick={() => onSelect(id)}
          >
            <Icon className="nav-item__icon" size={18} strokeWidth={2.1} aria-hidden="true" />
            <span className="nav-item__text">{label}</span>
            {isActive && <span className="nav-item__dot" />}
          </button>
        );
      })}

      <div className="sidebar__spacer" />
      <div className="sidebar__foot">
        <Truck size={12} style={{ verticalAlign: "-2px", marginRight: 6 }} aria-hidden="true" />
        Simulated data · demo
      </div>
    </nav>
  );
}
