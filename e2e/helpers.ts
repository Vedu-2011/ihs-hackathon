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
