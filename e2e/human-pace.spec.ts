import { expect, test } from "@playwright/test";
import { writeFileSync } from "node:fs";

// /start at a person's pace, to estimate setup time: typing at 5 keys a second, 3 seconds to
// read each screen, 1 second per extra tap, 15 seconds to write down three PINs.
// An estimate, not a stopwatch on a real owner. Run with: HUMAN_PACE=1 npx playwright test human-pace
const KEY_DELAY_MS = 200;
const READ_MS = 3_000;
const TAP_MS = 1_000;
const WRITE_PINS_MS = 15_000;

test.skip(!process.env.HUMAN_PACE, "Only when HUMAN_PACE=1");
test.setTimeout(120_000);

test("open a restaurant at a person's pace", async ({ page }, info) => {
  const name = `Copper Kettle Diner ${info.project.name.slice(0, 5)}`;
  const started = Date.now();
  await page.goto("/start");
  await page.waitForTimeout(READ_MS);
  await page.getByLabel("Restaurant name").pressSequentially(name, { delay: KEY_DELAY_MS });
  await page.getByRole("button", { name: "Next" }).click();

  // Tables: read, then change two sizes (3 taps).
  await page.waitForTimeout(READ_MS);
  for (const label of ["One more table for 2", "One more table for 2", "One fewer table for 6"]) {
    await page.waitForTimeout(TAP_MS);
    await page.getByRole("button", { name: label }).click();
  }
  await page.getByRole("button", { name: "Next" }).click();

  // Menu: two items.
  await page.waitForTimeout(READ_MS);
  for (const [i, [item, price]] of [["Lemon Soda", "4"], ["Garlic Knots", "6"]].entries()) {
    await page.getByRole("button", { name: "Add an item" }).click();
    await page.getByLabel(`Item ${i + 1} name`).pressSequentially(item, { delay: KEY_DELAY_MS });
    await page.getByLabel(`Item ${i + 1} price`).pressSequentially(price, { delay: KEY_DELAY_MS });
  }
  await page.getByRole("button", { name: "Open my line" }).click();
  await expect(page.getByRole("heading", { name: `${name} has a line` })).toBeVisible({ timeout: 15_000 });

  await page.waitForTimeout(WRITE_PINS_MS);
  await page.getByLabel("I wrote down my PINs").check();
  const seconds = (Date.now() - started) / 1000;
  writeFileSync(info.outputPath("human-pace-seconds.txt"), `${seconds.toFixed(1)}\n`);
  info.annotations.push({ type: "human-pace-seconds", description: seconds.toFixed(1) });
  expect(seconds).toBeLessThan(60);
});
