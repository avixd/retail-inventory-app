/**
 * Primary navigation: four decision areas. Each opens on the view that answers
 * its question; the supporting detail sits in tabs inside it (App.jsx SECTIONS).
 */
import { Truck } from "lucide-react";
import { NAV_ITEMS } from "../data/nav";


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
