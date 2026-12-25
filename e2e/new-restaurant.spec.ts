import { expect, test } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { enterPin, joinLine, openNewRestaurant } from "./helpers";

// A brand-new restaurant: /start → PINs → host stand → first guest joins → notified → seated.
test("new restaurant: /start to first guest seated", async ({ browser }, info) => {
  const owner = await browser.newPage();
  const name = `Copper Kettle ${info.project.name} ${Date.now() % 100000}`;
  const spot = await openNewRestaurant(owner, name);
  writeFileSync(info.outputPath("setup-seconds.txt"), `${spot.seconds.toFixed(1)}\n`);
  info.annotations.push({ type: "setup-seconds", description: spot.seconds.toFixed(1) });
  expect(spot.seconds).toBeLessThan(60);

  // "I wrote down my PINs" signed this tab in as the owner: the host stand opens straight away.
  await owner.getByRole("link", { name: "Open the host stand" }).click();
  await expect(owner.getByLabel("Parties in line")).toBeVisible({ timeout: 10_000 });
  await expect(owner.getByRole("button", { name: "Reset demo" })).toHaveCount(0);
  await expect(owner.getByRole("button", { name: "Add sample guests" })).toHaveCount(0);

  const guest = await browser.newPage();
  await joinLine(guest, spot.slug, "Priya", 2);

  const notify = owner.getByRole("button", { name: /^Notify Priya for Table \d+$/ });
  await expect(notify).toBeVisible({ timeout: 10_000 });
  await notify.click();
  await expect(guest.getByText("Your table is ready!")).toBeVisible({ timeout: 10_000 });

  const card = owner.getByLabel("Parties in line").locator("article", { hasText: "Priya" });
  await card.getByRole("button", { name: "Seated" }).click();
  await expect(owner.getByLabel("Parties in line").getByText("Priya")).toHaveCount(0, { timeout: 10_000 });

  // Staff PIN opens staff, and the owner PIN of this place doesn't open the demo.
  const staff = await browser.newPage();
  await staff.goto(`/staff/${spot.slug}`);
  await enterPin(staff, spot.pins.staff);
  await expect(staff.getByText(/needs cleaning|ready|occupied/i).first()).toBeVisible({ timeout: 10_000 });
  await staff.goto("/host/demo");
  await enterPin(staff, spot.pins.owner);
  await expect(staff.getByText("That PIN didn't work. Please try again.")).toBeVisible();

  // The printable sign has the name and a QR code. (Same restaurant: new ones per IP are limited.)
  await owner.goto(`/sign/${spot.slug}`);
  await expect(owner.getByRole("heading", { name })).toBeVisible();
  await expect(owner.locator("svg", { has: owner.locator("title", { hasText: `QR code to join the line at ${name}` }) })).toBeVisible();
  await expect(owner.getByText("Scan to join the line")).toBeVisible();
});

// Two more restaurants side by side: guests and PINs never cross over.
test("second and third restaurants run side by side with no mixing", async ({ browser }, info) => {
  const tag = `${info.project.name.slice(0, 5)} ${Date.now() % 100000}`;
  const pageA = await browser.newPage();
  const pageB = await browser.newPage();
  const a = await openNewRestaurant(pageA, `Blue Fern ${tag}`);
  const b = await openNewRestaurant(pageB, `Red Lantern ${tag}`);
  expect(a.slug).not.toBe(b.slug);

  const guestA = await browser.newPage();
  const guestB = await browser.newPage();
  await joinLine(guestA, a.slug, "Marco", 4);
  await joinLine(guestB, b.slug, "Yuki", 2);

  await pageA.goto(`/host/${a.slug}`);
  await pageB.goto(`/host/${b.slug}`);
  const lineA = pageA.getByLabel("Parties in line");
  const lineB = pageB.getByLabel("Parties in line");
  await expect(lineA.getByText("Marco")).toBeVisible({ timeout: 10_000 });
  await expect(lineB.getByText("Yuki")).toBeVisible({ timeout: 10_000 });
  await expect(lineA.getByText("Yuki")).toHaveCount(0);
  await expect(lineB.getByText("Marco")).toHaveCount(0);

  // A's host PIN can't open B.
  const other = await browser.newPage();
  await other.goto(`/host/${b.slug}`);
  await enterPin(other, a.pins.host);
  await expect(other.getByText("That PIN didn't work. Please try again.")).toBeVisible();

  // Owner settings: rename A and add a table; B and the guest's page follow only for A.
  await pageA.goto(`/settings/${a.slug}`);
  const nameField = pageA.getByLabel("Restaurant name");
  await expect(nameField).toHaveValue(`Blue Fern ${tag}`, { timeout: 10_000 });
  await nameField.fill(`Blue Fern Cafe ${tag}`);
  await pageA.getByRole("button", { name: "One more table for 8" }).click();
  await pageA.getByRole("button", { name: "Save changes" }).click();
  await expect(pageA.getByText("Saved.")).toBeVisible();
  await guestA.goto(`/r/${a.slug}/join`);
  await expect(guestA.getByText(`Blue Fern Cafe ${tag}`).first()).toBeVisible();
  await guestB.goto(`/r/${b.slug}/join`);
  await expect(guestB.getByText(`Red Lantern ${tag}`).first()).toBeVisible();
});

test("home page leads to /start first, the demo second", async ({ page }) => {
  await page.goto("/");
  const start = page.getByRole("link", { name: "Open your restaurant's line" });
  await expect(start).toBeVisible();
  await expect(page.getByRole("link", { name: "Join under your own name" })).toHaveAttribute("href", "/r/demo/join");
  await start.click();
  await expect(page.getByRole("heading", { name: "Open your line" })).toBeVisible();
});
