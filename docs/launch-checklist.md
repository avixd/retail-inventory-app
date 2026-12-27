# Launch checklist

What must be true before the app is shared as a usable product, and how each item is checked. Run it before every public announcement and after any change to the site. "Pass" means checked on the public URL, not locally.

Public URL: https://avixd.github.io/retail-inventory-app/

## 1. The site works for a stranger

| Check | How | Pass when |
|---|---|---|
| Loads with no backend | Open the URL in a private window | Every area shows data; the status says **Snapshot** |
| Every area and tab opens | `E2E_URL=<public URL> npm run test:e2e` | All checks pass |
| As-of selector | Pick the oldest and newest month-end | Figures change; nothing blank |
| Your data, sample | Your data → Try the sample data | Answers row, supplier table and order list appear; order list downloads |
| Your data, own file | Download the template, fill two rows, upload | Plans those two rows; a bad row gives a line-numbered error, not a crash |
| Your data, privacy | Browser network tab while uploading | No request leaves the page |
| Phone | 390 px wide | No sideways scrolling outside tables; tables scroll on their own |
| Accessibility | `A11Y_URL=<public URL> npm run test:a11y` (axe, WCAG A/AA) | 0 violations on every view |
| Speed | Lighthouse, mobile | Performance ≥ 80; first view under 3 s on 4G |

## 2. Every claim is true and labelled

| Check | Pass when |
|---|---|
| Simulated data | Every screen, the README and the portfolio card say the data is simulated |
| No overclaiming | No "live", "deployed", "real-time" or "monitored" for anything not tested on its public URL. The API is described as built and tested, not deployed |
| Headline numbers match the data | README, model card, portfolio card and the app show the same figures as the shipped snapshot (`npm test` checks the snapshot side) |
| Constraint values | Wherever constrained results appear, the values are called assumptions, not real supplier terms |
| Real-data claim | The M5 result says a 4-week moving average does almost as well |

## 3. Links and sharing

| Check | How | Pass when |
|---|---|---|
| No broken links | `npx lychee README.md docs/**/*.md` (or the link check in CI) | 0 broken |
| Social preview | Paste the URL into a LinkedIn post draft (don't post) | Title, description and image show |
| Portfolio card | Open avixd.github.io | Card links to the app and the repo; video plays |
| Repository About box | GitHub repo page | Description and website link set (owner task) |

## 4. Safety and cost

| Check | Pass when |
|---|---|
| No secrets | Secret scanning on; no keys, passwords or connection strings in the repo or its history |
| $0 | No paid service, trial or payment card anywhere in the stack |
| Fallback | Site works with the API unreachable (it ships snapshots) |
| Dependencies | `npm audit --omit=dev` shows no high or critical issues |

## 5. After launch

- Re-run section 1 the day after any merge to `master`.
- Watch GitHub issues for bug reports; the README says where to report one.
- Re-run `scripts/release-data.sh` in the backend repo when the pipeline changes, then commit the new snapshots.
