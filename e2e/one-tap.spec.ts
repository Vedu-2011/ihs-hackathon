import { expect, test } from "@playwright/test";

// The first thing a judge does: open the home page, tap once, see a place in line.
test("home page: one tap shows your place in a sample line within 10 seconds", async ({ page }) => {
  const started = Date.now();
  await page.goto("/");
  await page.getByRole("button", { name: "Join the sample line" }).click();
  await expect(page.getByText(/^#\d+$/)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/about \d+–\d+ min|less than/i).first()).toBeVisible();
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
