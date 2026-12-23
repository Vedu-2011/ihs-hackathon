import { expect, type Page } from "@playwright/test";

export const DEMO_PINS = { staff: "482915", host: "713206", owner: "359148" };

export async function enterPin(page: Page, pin: string) {
  await page.getByPlaceholder("000000").fill(pin);
  await page.getByRole("button", { name: "Unlock" }).click();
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
