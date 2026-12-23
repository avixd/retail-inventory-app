/** Top application bar (branding + global chrome). Presentational only. */
import { Boxes, Search, Bell } from "lucide-react";
import DataStatus from "./DataStatus";

export default function Header() {
  return (
    <>
      <div className="brand">
        <div className="brand__logo">
          <Boxes size={19} strokeWidth={2.4} />
        </div>
        <div>
          <div className="brand__title">Retail Inventory</div>
          <div className="brand__sub">Stock &amp; Procurement</div>
        </div>
      </div>

      <header className="topbar">
        <div className="topbar__welcome">
          <span className="topbar__eyebrow">Portfolio project</span>
          <strong>Retail Inventory Control Tower</strong>
        </div>

        <div className="topbar__right">
          <DataStatus />
          <div className="topbar__search">
            <Search size={15} />
            <input placeholder="Search SKUs…" aria-label="Search SKUs" />
          </div>
          <Bell size={18} color="var(--ink-500)" />
          <div className="avatar" title="Signed in user">IC</div>
        </div>
      </header>
    </>
  );
}
