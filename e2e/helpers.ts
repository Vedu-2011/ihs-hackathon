import { expect, type Page } from "@playwright/test";

export const DEMO_PINS = { staff: "482915", host: "713206", owner: "359148" };

export async function enterPin(page: Page, pin: string) {
  await page.getByPlaceholder("000000").fill(pin);
  await page.getByRole("button", { name: "Unlock" }).click();
}

// An empty demo with its starting floor. "Reset demo" keeps anyone who joined in the last 10 minutes, so guests
// from the tests before this one are taken out of line first, and the ones at a table leave it. `host`: signed in on /host/demo as the owner.
export async function startDemoOver(host: Page) {
  const headers = { "x-host-pin": DEMO_PINS.owner };
  const { parties } = (await (await host.request.get("/api/r/demo/queue", { headers })).json()) as { parties: { id: string }[] };
  for (const { id } of parties) {
    expect((await host.request.post(`/api/r/demo/parties/${id}/remove`, { headers })).ok()).toBe(true);
  }
  const floor = await host.request.get("/api/r/demo/tables", { headers });
  const { tables } = (await floor.json()) as { tables: { id: string; status: string }[] };
  for (const { id } of tables.filter((t) => t.status === "occupied")) {
    expect((await host.request.post(`/api/r/demo/tables/${id}`, { headers, data: { action: "guests-left" } })).ok()).toBe(true);
  }
  await host.getByRole("button", { name: "Reset demo" }).click();
  await host.getByRole("button", { name: "Yes, reset" }).click();
  await expect(host.getByRole("button", { name: "Yes, reset" })).toBeHidden();
}

// Guest joins a line from their own phone and lands on the status page.
export async function joinLine(page: Page, slug: string, name: string, size: number) {
  await page.goto(`/r/${slug}/join`);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: `Party of ${size}`, exact: true }).click();
  await page.getByRole("button", { name: "Join the line" }).click();
  await expect(page).toHaveURL(new RegExp(`/r/${slug}/status/`));
}

export type NewRestaurant = { slug: string; pins: { staff: string; host: string; owner: string }; seconds: number };

// Runs /start like an owner would: name → tables (defaults) → one menu item → PINs → "saved".
export async function openNewRestaurant(page: Page, name: string): Promise<NewRestaurant> {
  const started = Date.now();
  await page.goto("/start");
  await page.getByLabel("Restaurant name").fill(name);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "Your tables" })).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Add an item" }).click();
  await page.getByLabel("Item 1 name").fill("Lemon Soda");
  await page.getByLabel("Item 1 price").fill("4");
  await page.getByRole("button", { name: "Open my line" }).click();
  await expect(page.getByRole("heading", { name: `${name} has a line` })).toBeVisible({ timeout: 15_000 });
  const pins = {
    staff: (await page.getByTestId("pin-staff").textContent())!.trim(),
    host: (await page.getByTestId("pin-host").textContent())!.trim(),
    owner: (await page.getByTestId("pin-owner").textContent())!.trim(),
  };
  await page.getByLabel("I wrote down my PINs").check();
  const seconds = (Date.now() - started) / 1000;
  const href = await page.getByRole("link", { name: "Try joining" }).getAttribute("href");
  const slug = href!.split("/")[2];
  return { slug, pins, seconds };
}
