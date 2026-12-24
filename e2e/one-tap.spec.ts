import { expect, test } from "@playwright/test";
import { DEMO_PINS, enterPin, joinLine } from "./helpers";

// The first thing a judge does: open the home page, tap once, see a place in line.
test("home page: one tap shows your place in a sample line within 10 seconds", async ({ page }) => {
  const started = Date.now();
  await page.goto("/");
  await page.getByRole("button", { name: "Join the sample line" }).click();
  // The home page draws a "#1" of its own and stays hidden in the DOM, so look only at the guest's page.
  await page.waitForURL(/\/r\/demo\/status\/.+/, { timeout: 10_000 });
  await expect(page.locator("main:visible").getByText(/^#\d+$/)).toBeVisible({ timeout: 10_000 });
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

// Then one more tap, on the same phone: called to a table.
test("sample line: call yourself to a table, then see November beside now", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Join the sample line" }).click();
  const call = page.getByRole("button", { name: "Call me to a table" });
  await call.click();
  const ready = page.locator("[data-table-ready]");
  await expect(ready).toBeVisible({ timeout: 5_000 });
  await expect(ready.getByText(/^Table \d+$/)).toBeVisible();

  // Still called after a refresh, and it never goes back to waiting.
  await page.reload();
  await expect(ready).toBeVisible();
  await expect(call).toBeHidden();

  await page.getByRole("link", { name: "See what changed since November" }).click();
  await expect(page.getByRole("heading", { name: /In November, one restaurant/ })).toBeVisible();
  await expect(page.getByRole("img", { name: /^November 4:/ })).toHaveCount(3);
  await expect(page.getByRole("img", { name: /^Now:/ })).toHaveCount(3);
});

test("someone who typed their own name can't call themselves", async ({ page }) => {
  await joinLine(page, "demo", "Alex", 3);
  await expect(page.getByText(/^#\d+$/)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "Call me to a table" })).toHaveCount(0);
  // But they aren't left with nothing to do.
  await expect(page.getByRole("link", { name: "Open the host stand" })).toHaveAttribute("href", "/host/demo");
});

// The second thing a judge does: play the host too, and watch their own phone change.
test("sample line: open the host stand, clear a table, call yourself, and the guest page says it's ready", async ({ page }) => {
  await page.goto("/");
  // Nothing covers the link for owners.
  await page.getByRole("link", { name: "Open your restaurant's line" }).click({ trial: true });
  await page.getByRole("button", { name: "Join the sample line" }).click();
  // The home page draws a "#1" of its own and stays hidden in the DOM, so look only at the guest's page.
  await page.waitForURL(/\/r\/demo\/status\/.+/, { timeout: 10_000 });
  await expect(page.locator("main:visible").getByText(/^#\d+$/)).toBeVisible({ timeout: 10_000 });
  const name = (await page.getByText(/^\S+, party of 2$/).textContent())!.split(",")[0];

  const opened = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Or do it from the host stand" }).click();
  const host = await opened;
  await expect(host.getByText(`its PIN is already typed in: ${DEMO_PINS.host}`)).toBeVisible();
  await expect(host.getByLabel("PIN")).toHaveValue(DEMO_PINS.host);
  await enterPin(host, DEMO_PINS.host);

  // The demo opens with every table taken; the host can clear one without the staff screen.
  const clean = host.getByRole("button", { name: /^Table \d+ is clean$/ });
  const party = host.getByRole("button", { name: new RegExp(`^${name}`) }).first();
  await expect(party).toBeVisible();
  if (await clean.isVisible()) {
    // Follow the table that was tapped: the next offer can be another one, for a bigger party that still doesn't fit.
    const tapped = (await clean.textContent())!.trim();
    await clean.click();
    await expect(host.getByRole("button", { name: tapped, exact: true })).toBeHidden();
  }
  await party.click();
  await host.getByRole("button", { name: new RegExp(`^Put ${name} at Table`) }).first().click();
  await host.getByRole("button", { name: /ready and hold it/i }).click();
  await expect(page.getByText(/table is ready/i).first()).toBeVisible({ timeout: 8_000 });
});

test("the demo's host stand says it is a sample", async ({ page }) => {
  await page.goto("/host/demo");
  await enterPin(page, "713206");
  await expect(page.getByText("Sample line at a made-up restaurant.")).toBeVisible({ timeout: 10_000 });
});

test("the menu opens with its dishes in view, and the total comes once something is picked", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Join the sample line" }).click();
  await page.getByRole("button", { name: /^Order while you wait/ }).click();
  const add = page.getByRole("button", { name: /^Add one/ }).first();
  await expect(add).toBeInViewport({ ratio: 1 });
  const send = page.getByRole("button", { name: "Send to kitchen" });
  await expect(send).toBeHidden();
  await add.click();
  await expect(send).toBeInViewport({ ratio: 1 });
});

test("quick taps on a dish low on the screen all count, and don't send the order", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Join the sample line" }).click();
  await page.getByRole("button", { name: /^Order while you wait/ }).click();
  // Put a dish's "+" where the "Send to kitchen" button is about to appear.
  const dish = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: /^Add one/ }) }).nth(3);
  const add = dish.getByRole("button", { name: /^Add one/ });
  await add.evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().bottom - (window.innerHeight - 32), behavior: "instant" }));
  const box = (await add.boundingBox())!;
  const spot = [box.x + box.width / 2, box.y + box.height / 2] as const;
  // Five taps over a second: longer than the bar's own wait, so the wait has to start again on each tap.
  for (let tap = 0; tap < 5; tap++) {
    await page.mouse.click(...spot);
    await page.waitForTimeout(200);
  }
  await expect(dish.getByText("5", { exact: true })).toBeVisible();
  // The taps really did land where the button is, and it works once the tapping stops.
  const send = page.getByRole("button", { name: "Send to kitchen" });
  const bar = (await send.boundingBox())!;
  expect(spot[1]).toBeGreaterThan(bar.y);
  expect(spot[1]).toBeLessThan(bar.y + bar.height);
  expect(spot[0]).toBeGreaterThan(bar.x);
  expect(spot[0]).toBeLessThan(bar.x + bar.width);
  await send.click();
  await expect(send).toBeHidden();
});

test("a wrong address says so and leads home", async ({ page }) => {
  expect((await page.goto("/nope"))?.status()).toBe(404);
  await page.getByRole("link", { name: "Go to the home page" }).click();
  await expect(page.getByRole("button", { name: "Join the sample line" })).toBeVisible();
});
