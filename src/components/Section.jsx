/**
 * One decision area with its supporting views as tabs. Each tab's view is
 * lazy-loaded (React.lazy in App.jsx), so opening a section downloads only the
 * code for the tab on screen.
 */
import { Suspense } from "react";

export default function Section({ tabs, tab, onTab, viewLabel, onNavigate, idPrefix }) {
  const current = tabs.find((t) => t.id === tab) ?? tabs[0];
  const View = current.component;
  return (
    <>
      {tabs.length > 1 && (
        <div className="section-tabs" role="tablist" aria-label={`${viewLabel} views`}>
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              id={`${idPrefix}-tab-${t.id}`}
              aria-selected={t.id === current.id}
              aria-controls={`${idPrefix}-panel`}
              className="section-tabs__tab"
              onClick={() => onTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      <div role={tabs.length > 1 ? "tabpanel" : undefined} id={`${idPrefix}-panel`}
        aria-labelledby={tabs.length > 1 ? `${idPrefix}-tab-${current.id}` : undefined}>
        <Suspense fallback={<p className="empty-note">Loading…</p>}>
          <View viewLabel={current.label === viewLabel ? viewLabel : `${viewLabel} · ${current.label}`} navLabel={viewLabel} onNavigate={onNavigate} />
        </Suspense>
      </div>
    </>
  );
}
