// Walks through the running local app as an owner, front desk and member. Uses the sample gym.
import assert from "node:assert/strict";
const base = process.argv[2] ?? "http://localhost:3000";
const until = Date.now() + 40_000;
for (;;) {
  const r = await fetch(base + "/api/health", { signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (r?.ok) break;
  if (Date.now() > until) throw new Error(`app not healthy: ${r?.status ?? "no answer"}`);
  await new Promise((s) => setTimeout(s, 500));
}
const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
function client() {
  let cookie = "";
  const get = async (p, init = {}) => {
    const r = await fetch(base + p, { redirect: "manual", signal: AbortSignal.timeout(30_000), ...init, headers: { cookie, ...init.headers } });
    for (const c of r.headers.getSetCookie()) cookie = c.split(";")[0];
    return { status: r.status, to: r.headers.get("location"), setCookie: r.headers.getSetCookie()[0], html: await r.text() };
  };
  // Submits the form that has this button, the way a browser without JavaScript does.
  const submit = async (page, button, values = {}) => {
    const { html } = await get(page);
    const form = html.match(/<form[\s\S]*?<\/form>/g)?.find((f) => f.includes(`>${button}</button>`));
    assert(form, `form "${button}" not found on ${page}`);
    const body = new FormData();
    for (const [tag] of form.matchAll(/<input[^>]*>/g)) {
      const at = (n) => unescape(tag.match(new RegExp(`\\s${n}="([^"]*)"`))?.[1] ?? "");
      if (at("name") && at("type") !== "checkbox") body.set(at("name"), at("value"));
    }
    for (const [, name, first] of form.matchAll(/<select[^>]*name="([^"]+)"[^>]*>\s*<option value="([^"]*)"/g)) body.set(name, first);
    for (const [k, v] of Object.entries(values)) body.set(k, v);
    return get(page, { method: "POST", body, headers: { origin: base } });
  };
  const login = (login, password = "demo-pass-123") => submit("/login", "Log in", { gym: "demo", login, password });
  return { get, submit, login };
}
const step = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { console.log("FAIL", name, "-", e.message.slice(0, 400)); process.exitCode = 1; } };
const [owner, desk, member, guest] = [client(), client(), client(), client()];

await step("guest is sent to login", async () => assert.equal((await guest.get("/today")).to, "/login"));
await step("wrong password shows a message", async () => assert.match((await guest.login("owner", "wrong")).html, /Wrong login or password/));
await step("empty login shows field errors", async () => assert.match((await guest.submit("/login", "Log in", { gym: "" })).html, /Enter your gym code/));
await step("three roles log in with a protected cookie", async () => {
  for (const [c, n] of [[owner, "owner"], [desk, "desk"], [member, "member"]]) {
    const r = await c.login(n);
    assert.equal(r.status, 303, r.html.slice(0, 200));
    assert.match(r.setCookie, /HttpOnly/i); assert.match(r.setCookie, /SameSite=lax/i);
  }
});
await step("each role lands on its own page", async () => {
  assert.equal((await owner.get("/")).to, "/today"); assert.equal((await desk.get("/")).to, "/members"); assert.equal((await member.get("/")).to, "/m");
});
await step("Today shows totals and lists", async () => { const r = await owner.get("/today"); assert.equal(r.status, 200); assert.match(r.html, /Dues to collect/); assert.match(r.html, /₹/); });
let id;
await step("search and paging work", async () => {
  const r = await owner.get("/members?q=Pooja"); id = r.html.match(/\/members\/([0-9a-f-]{36})/)?.[1]; assert(id);
  assert.match((await owner.get("/members")).html, />Next</); assert.match((await owner.get("/members?q=zzz")).html, /No members match/);
});
await step("bad and unknown member ids give not found", async () => { for (const x of ["junk", "00000000-0000-4000-8000-000000000000"]) assert.match((await owner.get("/members/" + x)).html, /404/); });
const phone = "8" + String(Date.now()).slice(-9);
await step("add member, sell plan, overpay refused, pay", async () => {
  assert.match((await desk.submit("/members/new", "Add member", { name: "Smoke Test", phone: "123" })).html, /10-digit/);
  const r = await desk.submit("/members/new", "Add member", { name: "Smoke Test", phone });
  assert.equal(r.status, 303); const page = r.to;
  assert.match((await desk.submit("/members/new", "Add member", { name: "Smoke Test", phone })).html, /already has this number/);
  assert.match((await desk.submit(page, "Check in now")).html, /No active plan/);
  assert.match((await desk.submit(page, "Create invoice")).html, /INV\/\d\d-\d\d\/\d{4}/);
  assert.match((await desk.submit(page, "Record payment", { amountPaise: "999999" })).html, /more than what is due/);
  assert.match((await desk.submit(page, "Record payment")).html, />Paid</);
  assert.match((await desk.submit(page, "Check in now")).html, /Checked in/);
});
await step("QR check-in works for a member", async () => {
  const j = JSON.parse((await desk.get("/api/checkin-code")).html); assert(j.msLeft > 0 && j.msLeft <= 30000);
  assert.match((await member.submit("/c?code=1.aaaaaaaaaaaaaaaaaaaaaa", "Check in")).html, /expired/);
});
await step("roles are blocked from other areas", async () => {
  assert.equal((await member.get("/api/checkin-code")).status, 403); assert.equal((await guest.get("/api/checkin-code")).status, 401);
  assert.equal((await member.get("/members")).to, "/");
  const r = await desk.get("/today"); assert(!/Dues to collect/.test(r.html), "front desk can see totals"); assert(r.to === "/" || /url=\/"/.test(r.html), "front desk is not sent home");
});
await step("app install files are served", async () => { for (const p of ["/manifest.webmanifest", "/sw.js", "/icon-192.png", "/offline.html"]) assert.equal((await guest.get(p)).status, 200, p); });
await step("logout ends the session", async () => { await member.submit("/m/me", "Log out"); assert.equal((await member.get("/m")).to, "/login"); });
