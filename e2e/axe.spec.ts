import { expect, test, type Page } from "@playwright/test";
import { DEMO_PINS, enterPin, joinLine, openNewRestaurant } from "./helpers";

// Its own visitor, so the restaurants it opens don't use up the other tests' daily limit.
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.9.0.${Date.now() % 250}` } });

// Every screen, checked by axe: nothing at all, however small.
async function check(page: Page, screen: string) {
  await page.waitForTimeout(900); // entrance motion over, so colors are the real ones
  if (!(await page.evaluate(() => "axe" in window))) await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
  const problems = await page.evaluate(async () => {
    const { axe } = window as unknown as {
      axe: { run: () => Promise<{ violations: { id: string; impact: string; nodes: { target: string[]; failureSummary: string }[] }[] }> };
    };
    return (await axe.run()).violations
      .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => `${n.target} ${n.failureSummary.split("\n")[1] ?? ""}`).join(" | ")}`);
  });
  expect.soft(problems, screen).toEqual([]);
}

test("guest screens have no axe problems", async ({ page }) => {
  await page.goto("/");
  await page.waitForTimeout(2600); // the table turns free and the phone turns green in the first 2.3 s
  await check(page, "home");
  await page.goto("/then-and-now");
  await check(page, "November and now");
  await page.goto("/privacy");
  await check(page, "privacy");
  await page.goto("/privacy?lang=es");
  await check(page, "privacy in Spanish");
  await page.goto("/nothing-here");
  await check(page, "missing page");
  await page.goto("/r/nowhere/join");
  await check(page, "line not found");
  await page.goto("/r/demo/join");
  await check(page, "join");
  await page.getByRole("button", { name: "Español" }).click();
  await check(page, "join in Spanish");
  await page.getByRole("button", { name: "English" }).click();
  await joinLine(page, "demo", "Alex", 3);
  await check(page, "status");
  await page.getByText("Order while you wait").first().click();
  await check(page, "status with menu");
  await page.getByRole("button", { name: "Español" }).click();
  await check(page, "status in Spanish");
});

test("restaurant screens have no axe problems", async ({ page }) => {
  await page.goto("/start");
  await check(page, "start");
  const { slug } = await openNewRestaurant(page, "Birch Table");
  await check(page, "start: PINs");
  for (const path of [`/host/${slug}`, `/insights/${slug}`, `/settings/${slug}`, `/sign/${slug}`]) {
    await page.goto(path);
    await check(page, path);
  }
  await page.goto("/sign/nowhere");
  await check(page, "sign not found");
  await page.goto("/host/demo");
  await check(page, "PIN screen");
  await enterPin(page, DEMO_PINS.owner);
  await expect(page.getByRole("button", { name: "Add walk-in" })).toBeVisible();
  await check(page, "host stand");
  await page.getByRole("button", { name: "Add walk-in" }).click();
  await check(page, "walk-in dialog");
  for (const path of ["/staff/demo", "/insights/demo", "/settings/demo"]) {
    await page.goto(path);
    await check(page, path);
  }
});
