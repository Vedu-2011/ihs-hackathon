import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { enterPin } from "./helpers";

// Three things cold readers ran into on December 24.
type Spot = { slug: string; pins: { host: string } };
let visitor = 0;

async function open(request: APIRequestContext, tables: { seats: number; count: number }[], menu: object[]): Promise<Spot> {
  const answer = await request.post("/api/restaurants", {
    data: { name: "Cold Read", avgCheckPerPerson: 30, timeZone: "America/Los_Angeles", tables, menu },
    headers: { "x-forwarded-for": `10.11.${Date.now() % 250}.${++visitor}` },
  });
  expect(answer.ok()).toBe(true);
  return answer.json();
}
const SODA = { name: "Lemon Soda", price: 4, group: "Drinks", description: "" };
const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

async function join(page: Page, slug: string, size: number) {
  await page.goto(`/r/${slug}/join`);
  await page.getByLabel("Your name").fill("Ana");
  await page.getByRole("button", { name: `Party of ${size}`, exact: true }).click();
}

test("a restaurant with no menu never offers to order", async ({ page, request }) => {
  const { slug } = await open(request, [{ seats: 4, count: 2 }], []);
  await join(page, slug, 2);
  await page.getByRole("button", { name: "Join the line" }).click();
  await expect(page.getByText("#1", { exact: true })).toBeVisible();
  await expect(page.getByText("Order while you wait")).toHaveCount(0);
});

test("a party bigger than the biggest table reads who will help, never a time, in both languages", async ({ page, context, request }) => {
  const spot = await open(request, [{ seats: 2, count: 1 }, { seats: 6, count: 1 }], [SODA]);
  await join(page, spot.slug, 8);
  await expect(page.getByText("Our biggest table seats 6. Join and the host will help you.")).toBeVisible();
  await expect(page.getByText(/\d min\b/)).toHaveCount(0);

  await page.getByRole("button", { name: "Join the line" }).click();
  await expect(page.getByText("Our biggest table seats 6. The host will help you.")).toBeVisible();
  await expect(page.getByText(/about .* min|table is free/i)).toHaveCount(0);
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByText("Nuestra mesa más grande es para 6. En la recepción te ayudan.")).toBeVisible();
  await expect(page.getByText(/min aprox|mesa libre/i)).toHaveCount(0);
  await noSideScroll(page);

  const host = await context.newPage();
  await host.goto(`/host/${spot.slug}`);
  await enterPin(host, spot.pins.host);
  const row = host.getByLabel("Parties in line").locator("article").filter({ has: host.getByText("Ana", { exact: true }) });
  await expect(row.getByText(/no table seats 8/)).toBeVisible();
  await expect(row.getByText(/to go/)).toHaveCount(0);
  await noSideScroll(host);
});

test("Seat now is off again each time the walk-in box opens", async ({ page, request }) => {
  const spot = await open(request, [{ seats: 4, count: 3 }], [SODA]);
  await page.goto(`/host/${spot.slug}`);
  await enterPin(page, spot.pins.host);
  const box = page.getByRole("dialog", { name: "Add walk-in" });
  const seatNow = box.getByRole("switch", { name: "Seat now" });
  const openBox = () => page.getByRole("button", { name: "Add walk-in" }).first().click();

  await openBox();
  await seatNow.click();
  await box.getByRole("button", { name: "Cancel" }).click();
  await openBox();
  await expect(seatNow).toHaveAttribute("aria-checked", "false");

  await box.getByLabel("Name").fill("Bo");
  await seatNow.click();
  await box.getByRole("button", { name: "Add and pick a table" }).click();
  await expect(box).toBeHidden();
  await page.keyboard.press("Escape");
  await openBox();
  await expect(seatNow).toHaveAttribute("aria-checked", "false");
});
