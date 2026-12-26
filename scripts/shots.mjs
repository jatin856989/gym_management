// Saves phone and desktop screenshots of the running app, and reports page errors and sideways scrolling.
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
const out = process.argv[2]; await mkdir(out, { recursive: true });
const base = "http://localhost:3000", browser = await chromium.launch({ channel: "msedge" }).catch(() => chromium.launch({ channel: "chrome" }));
async function visit(who, size, pages, extra) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1 }), page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR", page.url(), e.message.slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && console.log("console", page.url(), m.text().slice(0, 250)));
  await page.goto(base + "/login");
  if (who) { for (const [k, v] of [["gym", "demo"], ["login", who], ["password", "demo-pass-123"]]) await page.fill(`[name=${k}]`, v); await page.click("button"); await page.waitForURL((u) => !u.pathname.startsWith("/login")); }
  for (const [name, path] of pages) { await page.goto(base + path, { waitUntil: "networkidle" }).catch((e) => console.log("LOAD", path, e.message.slice(0, 100))); await page.waitForTimeout(700);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) console.log("SIDEWAYS SCROLL", path, over);
    await page.screenshot({ path: `${out}/${name}.png` }); }
  await extra?.(page); await ctx.close();
}
const phone = { width: 390, height: 844 };
await Promise.all([
  visit(null, phone, [["login", "/login"], ["enquire", "/g/demo"]]),
  visit("member", phone, [["home", "/m"], ["train", "/m/train"], ["library", "/m/train/library"], ["edit", "/m/train/edit"], ["eat", "/m/eat"], ["classes", "/m/classes"], ["me", "/m/me"], ["progress", "/m/progress"], ["live", "/m/train/live?day=0"]], async (p) => {
    await p.locator("button[aria-label*='set 1']").first().click(); await p.waitForTimeout(600); await p.screenshot({ path: `${out}/live-rest.png` }); await p.evaluate(() => localStorage.clear()); }),
  visit("owner", { width: 1280, height: 860 }, [["owner", "/today"], ["leads", "/leads"], ["members", "/members"], ["trials", "/trials"], ["reports", "/reports"], ["classes-admin", "/manage/classes"], ["connect", "/manage/connect"]]),
]);
await browser.close(); console.log("done");
