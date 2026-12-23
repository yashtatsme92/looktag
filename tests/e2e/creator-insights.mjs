#!/usr/bin/env node
// Creator Insights on You → Drafts, plus the /out/piece redirect end to end.
// SHOT_DIR=docs/pr-previews/creator-insights writes desktop/tablet/phone screenshots.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { createServer as createVite } from "vite";
import { chromium } from "playwright";

process.env.DB_PROVIDER = "pglite";
process.env.LOOKTAG_ALLOW_EPHEMERAL_DB = "1";
process.env.MIGRATE_LOOK_PHOTOS = "0";
process.env.VITE_AUTH_ENABLED = "true";
process.env.EMAIL_PROVIDER = "console";
process.env.BETTER_AUTH_SECRET ||= randomBytes(32).toString("hex");

const screenshotDir = process.env.SHOT_DIR || "";
const stamp = randomBytes(4).toString("hex");
const email = `insights-e2e-${stamp}@example.com`;
const password = "looktag-insights-e2e-password";
const vite = await createVite({ server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
let browser;

try {
  const database = await vite.ssrLoadModule("/src/lib/db.ts");
  const sql = await database.getSql();
  const clicksSvc = await vite.ssrLoadModule("/src/server/services/shop-clicks.ts");
  await vite.listen();
  const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  process.env.BETTER_AUTH_URL = base;

  const signup = await fetch(`${base}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ name: "Mira Stone", email, password, username: `mira${stamp}` }),
  });
  assert.equal(signup.ok, true, await signup.clone().text());
  const token = signup.headers.get("set-auth-token");
  const [{ id: userId }] = await sql`select id from "user" where email = ${email}`;

  const unauth = await fetch(`${base}/api/v1/me/insights`);
  assert.equal(unauth.status, 401);

  const looks = [
    { id: `ins-a-${stamp}`, title: "Winter layers", image: "/looks/sunday-coat.webp", pieces: [["Wool trench coat", "COS", "https://www.cos.com/en/trench"], ["Leather ankle boots", "& Other Stories", "https://www.stories.com/boots"], ["Ribbed beanie", "Arket", "https://www.arket.com/beanie"]] },
    { id: `ins-b-${stamp}`, title: "Linen weekend", image: "/looks/sunday-coat.webp", pieces: [["Linen trousers", "Massimo Dutti", "https://www.massimodutti.com/linen"], ["Cotton shirt", "H&M", "https://www2.hm.com/shirt"]] },
  ];
  for (const [index, look] of looks.entries()) {
    const tags = look.pieces.map(([name, brand, url], i) => ({ id: `${look.id}-p${i}`, name, brand, url, retailerId: "", x: 30 + i * 15, y: 30 + i * 15 }));
    await sql`insert into looks (id, user_id, title, creator_name, image_src, tags_json, pin_count, published, created_at, updated_at)
      values (${look.id}, ${userId}, ${look.title}, 'Mira Stone', ${look.image}, ${JSON.stringify(tags)}, ${tags.length}, true, ${Date.now() - index}, ${Date.now()})`;
  }
  const ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15";
  for (let i = 0; i < 128; i += 1) await clicksSvc.recordLookView(sql, { lookId: looks[0].id, sessionId: `sessiona${i}`.padEnd(20, "x"), userAgent: ua });
  for (let i = 0; i < 41; i += 1) await clicksSvc.recordLookView(sql, { lookId: looks[1].id, sessionId: `sessionb${i}`.padEnd(20, "x"), userAgent: ua });

  // Real redirects through the outbound route.
  const out = async (look, piece, surface, times) => {
    for (let i = 0; i < times; i += 1) {
      const res = await fetch(`${base}/out/piece/${look.id}/${look.id}-p${piece}?surface=${surface}&to=https%3A%2F%2Fevil.example`, { redirect: "manual", headers: { "user-agent": ua } });
      assert.equal(res.status, 302);
      assert.equal(res.headers.get("location"), new URL(look.pieces[piece][2]).toString());
      assert.match(res.headers.get("cache-control") ?? "", /no-store/);
    }
  };
  await out(looks[0], 0, "look_page", 9);
  await out(looks[0], 1, "drawer", 5);
  await out(looks[0], 2, "look_page", 2);
  await out(looks[1], 0, "drawer", 3);
  const missing = await fetch(`${base}/out/piece/${looks[0].id}/nope`, { redirect: "manual" });
  assert.equal(missing.status, 404);
  await new Promise((resolve) => setTimeout(resolve, 300));

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-GB" });
  await context.addCookies([
    { name: "lt_consent", value: "granted", url: base },
    { name: "lt_consent_basis", value: "explicit", url: base },
    { name: "lt_consent_v", value: "1", url: base },
  ]);
  await context.addInitScript((value) => sessionStorage.setItem("grok-auth.bearer-token", value), token);
  const page = await context.newPage();
  await page.goto(`${base}/login?pane=drafts`, { waitUntil: "domcontentloaded" });
  const summary = page.getByTestId("you-insights");
  await summary.waitFor({ timeout: 15_000 }).catch(async (error) => {
    const probe = await page.evaluate(async () => {
      const res = await fetch("/api/v1/me/insights", { credentials: "same-origin", headers: { authorization: `Bearer ${sessionStorage.getItem("grok-auth.bearer-token")}` } });
      return `${res.status} ${(await res.text()).slice(0, 300)}`;
    });
    console.error("insights probe:", probe, "\nbody:", (await page.locator("body").innerText()).slice(0, 800));
    throw error;
  });
  await page.getByText("169 views · 19 Shop clicks").waitFor();
  await page.getByText("128 views · 16 Shop clicks").waitFor();
  await page.getByText("Wool trench coat").first().waitFor();
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);

  if (screenshotDir) {
    mkdirSync(screenshotDir, { recursive: true });
    for (const viewport of [
      { name: "desktop-1280x800", width: 1280, height: 800 },
      { name: "tablet-834x1194", width: 834, height: 1194 },
      { name: "phone-390x844", width: 390, height: 844 },
    ]) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.waitForTimeout(300);
      await summary.scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(screenshotDir, `creator-insights-${viewport.name}.png`) });
    }
  }
  console.log("creator-insights e2e ok");
} finally {
  await browser?.close();
  await vite.close();
}
process.exit(0);
