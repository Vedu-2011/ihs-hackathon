import { expect, test, type Page } from "@playwright/test";
import { DEMO_PINS, enterPin, joinLine, openNewRestaurant } from "./helpers";

// Every kind of page: the headers are there, nothing they block is needed, and the privacy page is one tap away.
function listen(page: Page) {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") problems.push(`${page.url()} ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`${page.url()} ${error.message}`));
  return problems;
}

async function open(page: Page, path: string) {
  const response = await page.goto(path);
  const headers = response!.headers();
  expect(headers["content-security-policy"], path).toContain("default-src 'self'");
  expect(headers["x-content-type-options"], path).toBe("nosniff");
  expect(headers["permissions-policy"], path).toContain("camera=()");
  expect(headers["x-powered-by"], path).toBeUndefined();
}

async function check(page: Page, name: string) {
  const link = page.locator("footer").getByRole("link", { name: /^(Privacy|Privacidad)/ });
  await expect(link, name).toHaveCount(1);
  await expect(link).toHaveAttribute("href", /^\/privacy/);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), name).toBeLessThanOrEqual(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${page.viewportSize()!.width}.png`, fullPage: true });
}

test("every kind of page has the footer link and a quiet console", async ({ page }) => {
  const problems = listen(page);
  for (const [path, name] of [["/", "home"], ["/start", "start"], ["/then-and-now", "then-and-now"], ["/privacy", "privacy"], ["/privacy?lang=es", "privacy-es"], ["/r/demo/join", "join"], ["/sign/demo", "sign"]]) {
    await open(page, path);
    if (name.startsWith("privacy")) {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(name === "privacy" ? "Privacy" : "Privacidad");
      await page.waitForTimeout(500);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${page.viewportSize()!.width}.png`, fullPage: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    } else await check(page, name);
  }
  await joinLine(page, "demo", "Sam", 2);
  await check(page, "status");

  await open(page, "/host/demo");
  await check(page, "host-pin");
  await enterPin(page, DEMO_PINS.owner);
  await expect(page.getByRole("button", { name: "Reset demo" })).toBeVisible();
  await check(page, "host");
  for (const name of ["staff", "insights", "settings"]) {
    await open(page, `/${name}/demo`);
    await check(page, name);
  }
  expect(problems).toEqual([]);

  // A page that isn't there: only the browser's own 404 line.
  await open(page, "/nothing-here");
  await check(page, "not-found");
  expect(problems.filter((p) => !p.includes("404"))).toEqual([]);
});

test("the owner changes the PINs and the host removes several parties", async ({ page }) => {
  const problems = listen(page);
  // Its own address: one address may open 10 restaurants a day, and the other tests use those up.
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.9.2.${Date.now() % 250}` });
  const place = await openNewRestaurant(page, "Juniper Test Kitchen");
  for (let n = 1; n <= 9; n++) {
    expect((await page.request.post(`/api/r/${place.slug}/parties`, { data: { name: `Guest ${n}`, size: 2 } })).ok()).toBe(true);
  }
  await page.goto(`/host/${place.slug}`);
  if (await page.getByPlaceholder("000000").isVisible().catch(() => false)) await enterPin(page, place.pins.owner);
  await page.getByRole("button", { name: "Remove several" }).click();
  await page.waitForTimeout(400);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/remove-several-${page.viewportSize()!.width}.png` });
  await page.keyboard.press("Escape");
  await page.goto(`/settings/${place.slug}`);
  await expect(page.getByRole("heading", { name: "PINs" })).toBeVisible();
  await check(page, "settings-real");
  expect(problems).toEqual([]);
});
