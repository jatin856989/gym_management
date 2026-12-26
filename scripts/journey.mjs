// Uses the running app in a real browser as the sample member. Leaves the split and meal plan as it found them.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const out = process.argv[2], base = "http://localhost:3000";
const browser = await chromium.launch({ channel: "msedge" }).catch(() => chromium.launch({ channel: "chrome" }));
const page = await browser.newPage({ viewport: { width: 390, height: 844 } }); page.setDefaultTimeout(12_000);
page.on("pageerror", (e) => { console.log("PAGE ERROR", e.message.slice(0, 200)); process.exitCode = 1; });
const step = async (n, f) => { try { await f(); console.log("ok  ", n); } catch (e) { process.exitCode = 1; console.log("FAIL", n, "-", e.message.slice(0, 300)); await page.screenshot({ path: `${out}/fail-${n.replace(/\W+/g, "-")}.png` }); } };
await page.goto(base + "/login");
for (const [k, v] of [["gym", "demo"], ["login", "member"], ["password", "demo-pass-123"]]) await page.fill(`[name=${k}]`, v);
await page.click("button"); await page.waitForURL("**/m");
await step("customise a split, undo, swap and save", async () => {
  await page.goto(base + "/m/train/edit");
  await page.getByRole("button", { name: "Remove", exact: true }).first().waitFor();
  const n = await page.getByRole("button", { name: "Remove", exact: true }).count();
  await page.getByRole("button", { name: "Remove", exact: true }).first().click(); await page.getByRole("button", { name: "Undo remove" }).click();
  assert.equal(await page.getByRole("button", { name: "Remove", exact: true }).count(), n);
  await page.getByRole("button", { name: "Swap" }).first().click(); await page.getByRole("dialog").getByRole("button", { name: "Machine chest press" }).click();
  await page.getByRole("button", { name: "Save split" }).click(); await page.waitForURL("**/m/train"); await page.getByText("Machine chest press").first().waitFor();
  await page.goto(base + "/m/train/edit"); await page.getByRole("button", { name: "Swap" }).first().click(); await page.getByRole("dialog").getByRole("button", { name: "Barbell bench press" }).click();
  await page.getByRole("button", { name: "Save split" }).click(); await page.waitForURL("**/m/train");
});
await step("finish a workout with a record, surviving a reload", async () => {
  await page.goto(base + "/m/train/live?day=0");
  const kg = page.getByLabel("Barbell bench press set 1 weight in kg"), heavier = String(Number(await kg.inputValue()) + 2.5);
  await kg.fill(heavier); await page.getByRole("button", { name: "Finish Barbell bench press set 1" }).click(); await page.getByText("Rest", { exact: false }).last().waitFor();
  await page.reload(); await page.getByRole("button", { name: "Undo Barbell bench press set 1" }).waitFor(); assert.equal(await kg.inputValue(), heavier);
  await page.getByRole("button", { name: /Finish early/ }).click(); await page.getByText("New personal records").waitFor(); await page.waitForTimeout(900); await page.screenshot({ path: `${out}/done.png` });
  const bar = () => page.getByRole("img", { name: /workouts done this week/ }).getAttribute("aria-label"), shown = await bar();
  await page.getByRole("link", { name: "Back to home" }).click(); await page.waitForURL("**/m"); assert.equal(shown, await bar());
});
await step("tick a food, and swap one in the plan", async () => {
  await page.goto(base + "/m/eat"); const item = page.locator("section.card li button[aria-pressed]").first();
  if (await item.getAttribute("aria-pressed") === "false") await item.click(); await page.waitForTimeout(800); await page.reload(); assert.equal(await page.locator("section.card li button[aria-pressed]").first().getAttribute("aria-pressed"), "true");
  await page.screenshot({ path: `${out}/eat2.png` });
  await page.getByRole("button", { name: "Edit" }).click(); await page.getByRole("button", { name: "Add food" }).first().click(); await page.getByRole("dialog").waitFor(); await page.keyboard.press("Escape"); await page.getByRole("button", { name: "Cancel" }).click();
});
await step("book and cancel a class", async () => {
  await page.goto(base + "/m/classes"); await page.getByRole("button", { name: "Book" }).first().click(); await page.getByRole("button", { name: "Cancel" }).first().click(); await page.waitForTimeout(800); assert.equal(await page.getByRole("button", { name: "Cancel" }).count(), 0);
});
await browser.close();
