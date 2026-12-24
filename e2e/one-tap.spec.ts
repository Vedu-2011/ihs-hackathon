import { expect, test } from "@playwright/test";
import { DEMO_PINS, enterPin } from "./helpers";

// The first thing a judge does: open the home page, tap once, see a place in line.
test("home page: one tap shows your place in a sample line within 10 seconds", async ({ page }) => {
  const started = Date.now();
  await page.goto("/");
  await page.getByRole("button", { name: "Join the sample line" }).click();
  await expect(page.getByText(/^#\d+$/)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/about \d+(–\d+)? min|less than|table is free/i).first()).toBeVisible();
  const seconds = (Date.now() - started) / 1000;
  console.log(`page load to place in line: ${seconds.toFixed(1)} s`);
  expect(seconds).toBeLessThan(10);

  await expect(page.getByText("Sample line at a made-up restaurant.")).toBeVisible();
  const spot = page.url();

  // Going back and tapping again returns the same spot, not a second one.
  await page.goBack();
  await page.getByRole("button", { name: "Join the sample line" }).click();
  await expect(page).toHaveURL(spot);
});

// The second thing a judge does: play the host too, and watch their own phone change.
test("sample line: open the host stand, clear a table, call yourself, and the guest page says it's ready", async ({ page }) => {
  await page.goto("/");
  // Nothing on the first screen covers the link for owners.
  await page.getByRole("link", { name: "Or open a line for your own restaurant" }).click({ trial: true });
  await page.getByRole("button", { name: "Join the sample line" }).click();
  await expect(page.getByText(/^#\d+$/)).toBeVisible({ timeout: 10_000 });
  const name = (await page.getByText(/^\S+, party of 2$/).textContent())!.split(",")[0];

  const opened = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Open the host stand" }).click();
  const host = await opened;
  await expect(host.getByText(`Its PIN is ${DEMO_PINS.host}`)).toBeVisible();
  await enterPin(host, DEMO_PINS.host);

  // The demo opens with every table taken; the host can clear one without the staff screen.
  const clean = host.getByRole("button", { name: /^Table \d+ is clean$/ });
  const party = host.getByRole("button", { name: new RegExp(`^${name}`) }).first();
  await expect(party).toBeVisible();
  if (await clean.isVisible()) {
    await clean.click();
    await expect(clean).toBeHidden();
  }
  await party.click();
  await host.getByRole("button", { name: new RegExp(`^Put ${name} at Table`) }).first().click();
  await host.getByRole("button", { name: /ready and hold it/i }).click();
  await expect(page.getByText(/table is ready/i).first()).toBeVisible({ timeout: 8_000 });
});

test("the demo's host stand says it is a sample and never shows a forgotten line", async ({ page }) => {
  await page.goto("/host/demo");
  await enterPin(page, "713206");
  await expect(page.getByText("Sample line at a made-up restaurant.")).toBeVisible({ timeout: 10_000 });
  const waits = page.getByLabel("Parties in line").getByText(/waited (\d+ min|just now|less)/);
  await expect(waits.first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByLabel("Parties in line").getByText(/waited \d+ hr/)).toHaveCount(0);
});
