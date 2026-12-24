/**
 * Click-through tests of the production build: the things a visitor does, checked the
 * way a visitor would see them. Exits 1 on any failure, so CI blocks a broken release.
 *
 *   npm run build && npm run preview -- --port 4174 &
 *   npm run test:e2e                       # E2E_URL to override, E2E_CHANNEL=msedge to use Edge
 *
 * Checks:
 *  1. Every decision area and every tab renders a heading, with no script errors and no
 *     NaN / undefined / Infinity on screen.
 *  2. "How it was tested" on Order today opens the policy replay.
 *  3. Each month-end summary finding links to a view that renders.
 *  4. The As-of selector: a past month-end switches the badge to History and changes the
 *     numbers; going back to the latest restores Snapshot and the original numbers.
 *  5. Phones: no view is wider than a 360 px screen.
 */
import { chromium } from "playwright";

const URL = process.env.E2E_URL || "http://localhost:4174/retail-inventory-app/";
const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL || undefined });
const failures = [];
let passed = 0;
const check = (ok, what) => (ok ? passed++ : failures.push(what));

async function open(width) {
  const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForSelector(".answer-row", { state: "attached", timeout: 60000 });
  return { page, errors };
}

const settle = (page) => page.waitForTimeout(1200);
const mainText = (page) => page.locator("main").innerText();
const sections = async (page) =>
  (await page.locator("nav.sidebar button").allInnerTexts()).map((t) => t.trim().split("\n")[0]);
async function eachView(page, fn) {
  for (const section of await sections(page)) {
    await page.locator("nav.sidebar button", { hasText: section }).first().click();
    await settle(page);
    const tabs = (await page.locator('[role="tab"]').allInnerTexts()).map((t) => t.trim());
    for (const tab of tabs) {
      await page.locator('[role="tab"]', { hasText: tab }).first().click();
      await settle(page);
      await fn(`${section} > ${tab}`);
    }
  }
}

// 1. Every view renders cleanly.
{
  const { page, errors } = await open(1440);
  let views = 0;
  await eachView(page, async (view) => {
    views++;
    const text = await mainText(page);
    check((await page.locator("main h1.view-title").count()) > 0, `${view}: no heading`);
    check(!/\bNaN\b|\bundefined\b|\bInfinity\b/.test(text), `${view}: NaN/undefined/Infinity on screen`);
    check(!/something went wrong|failed to load/i.test(text), `${view}: error message on screen`);
    const selected = await page.locator('[role="tab"][aria-selected="true"]').innerText();
    check(view.endsWith(selected.trim()), `${view}: tab click did not select the tab`);
  });
  check(views >= 13, `only ${views} views found, expected 13`);

  // 2. Order today -> policy replay.
  await page.locator("nav.sidebar button", { hasText: "Order today" }).first().click();
  await page.locator('[role="tab"]', { hasText: "Order today" }).first().click();
  await settle(page);
  await page.getByRole("button", { name: /How it was tested/ }).click();
  await settle(page);
  const sel = await page.locator('[role="tab"][aria-selected="true"]').innerText();
  check(sel.trim() === "Policy replay", `"How it was tested" opened "${sel.trim()}", not Policy replay`);
  check((await mainText(page)).includes("Each policy, scored"), "policy replay table missing");

  // 3. Month-end summary findings each open a view that renders.
  await page.locator("nav.sidebar button", { hasText: "Order today" }).first().click();
  await page.locator('[role="tab"]', { hasText: "Month-end summary" }).first().click();
  await settle(page);
  const links = page.locator(".findings button, .finding button, .finding a");
  const n = await links.count();
  check(n >= 3, `month-end summary has ${n} finding links, expected at least 3`);
  for (let i = 0; i < n; i++) {
    await page.locator("nav.sidebar button", { hasText: "Order today" }).first().click();
    await page.locator('[role="tab"]', { hasText: "Month-end summary" }).first().click();
    await settle(page);
    const label = (await links.nth(i).innerText()).trim().split("\n")[0];
    await links.nth(i).click();
    await settle(page);
    check((await page.locator("main h1.view-title").count()) > 0, `finding link "${label}" opened an empty view`);
  }

  // 4. As-of selector.
  await page.locator("nav.sidebar button", { hasText: "Order today" }).first().click();
  await page.locator('[role="tab"]', { hasText: "Order today" }).first().click();
  await settle(page);
  const badge = () => page.locator(".data-status .pill").first().innerText();
  const headline = () => page.locator(".answer-row").innerText();
  const latest = await headline();
  check(/snapshot/i.test(await badge()), `badge is "${await badge()}" on the latest month, expected Snapshot`);
  const options = await page.locator(".as-of select option").evaluateAll((o) => o.map((x) => x.value));
  check(options.length === 12, `${options.length} month-ends in the selector, expected 12`);
  await page.selectOption(".as-of select", options[options.length - 1]);
  await page.waitForTimeout(2500);
  check(/history/i.test(await badge()), `badge is "${await badge()}" on a past month, expected History`);
  check((await headline()) !== latest, "Order today numbers did not change for a past month-end");
  await page.selectOption(".as-of select", options[0]);
  await page.waitForTimeout(2500);
  check(/snapshot/i.test(await badge()), "badge did not return to Snapshot");
  check((await headline()) === latest, "numbers did not return to the latest month-end");

  check(errors.length === 0, `script errors: ${errors.slice(0, 3).join(" | ")}`);
}

// 5. Phones.
{
  const { page, errors } = await open(360);
  await eachView(page, async (view) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(over <= 1, `${view}: ${over}px wider than a 360px screen`);
  });
  check(errors.length === 0, `script errors on phone: ${errors.slice(0, 3).join(" | ")}`);
}

await browser.close();
console.log(`Click-through: ${passed} checks passed, ${failures.length} failed`);
for (const f of failures) console.log(`  FAIL ${f}`);
process.exit(failures.length ? 1 : 0);
