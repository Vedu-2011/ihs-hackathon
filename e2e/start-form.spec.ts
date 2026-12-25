import { expect, test } from "@playwright/test";
import { openNewRestaurant } from "./helpers";

// The server's time zone is never the visitor's, so the page must not disagree with its own HTML.
for (const [timezoneId, label] of [["America/New_York", "Eastern"], ["America/Los_Angeles", "Pacific"], ["UTC", "UTC"]]) {
  test(`/start has no errors in ${timezoneId} and picks that zone`, async ({ browser, baseURL, viewport }) => {
    const context = await browser.newContext({ timezoneId, viewport, baseURL });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto("/start");
    await expect(page.getByLabel("Time zone").locator("option:checked")).toHaveText(label);
    await page.getByLabel("Restaurant name").fill("Copper Kettle");
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByRole("heading", { name: "Your tables" })).toBeVisible();
    expect(errors).toEqual([]);
    await context.close();
  });
}

for (const [locale, tooLong, badSpend] of [
  ["en-US", "Keep the name under 60 characters.", "Average spend per guest should be between $1 and $500."],
  ["es-MX", "El nombre debe tener menos de 60 caracteres.", "El gasto promedio por persona debe estar entre $1 y $500."],
]) {
  test(`/start turns away a very long name and a silly spend (${locale})`, async ({ browser, baseURL, viewport }) => {
    const context = await browser.newContext({ locale, viewport, baseURL });
    const page = await context.newPage();
    await page.goto("/start");
    const name = page.getByLabel("Restaurant name");
    const spend = page.getByLabel("Spend per guest");
    const next = page.getByRole("button", { name: "Next" });
    const problem = page.locator("form").getByRole("alert");

    await name.pressSequentially("Copper Kettle ".repeat(6));
    await next.click();
    await expect(problem).toHaveText(tooLong);
    await name.fill("Copper Kettle");
    for (const typed of ["-30", "-5000000000", "5000000000", "501", "0"]) {
      await spend.fill("");
      await spend.pressSequentially(typed);
      await next.click();
      await expect(problem).toHaveText(badSpend);
      await expect(page.getByRole("heading", { name: "Open your line" })).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await spend.fill("30");
    await next.click();
    await expect(page.getByRole("heading", { name: "Your tables" })).toBeVisible();
    await context.close();
  });
}

test("/start ties each problem to its box and puts the cursor there", async ({ page }) => {
  await page.goto("/start");
  const name = page.getByLabel("Restaurant name");
  const spend = page.getByLabel("Spend per guest");
  const next = page.getByRole("button", { name: "Next" });

  await next.click();
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription("Please enter your restaurant's name.");
  await expect(spend).toHaveAttribute("aria-invalid", "false");

  await name.fill("Copper Kettle");
  await spend.fill("0");
  await next.click();
  await expect(spend).toBeFocused();
  await expect(spend).toHaveAccessibleDescription("Average spend per guest should be between $1 and $500.");
  await expect(name).toHaveAttribute("aria-invalid", "false");
});

test("owner settings tie each problem to its box, and save nothing until it's fixed", async ({ page }) => {
  // Its own visitor: the other tests together open 10 restaurants a run, which is the daily limit.
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.9.1.${Date.now() % 250}` });
  const spot = await openNewRestaurant(page, "Copper Kettle");
  let saves = 0;
  page.on("request", (r) => r.url().includes("/settings") && !["GET", "HEAD"].includes(r.method()) && saves++);
  await page.goto(`/settings/${spot.slug}`);
  const name = page.getByLabel("Restaurant name");
  const spend = page.getByLabel("Spend per guest");
  const save = page.getByRole("button", { name: "Save changes" });
  const was = await spend.inputValue();

  await spend.fill("-30");
  await save.click();
  await expect(spend).toBeFocused();
  await expect(spend).toHaveAttribute("aria-invalid", "true");
  await expect(spend).toHaveAccessibleDescription("Average spend per guest should be between $1 and $500.");
  await expect(name).toHaveAttribute("aria-invalid", "false");

  await spend.fill(was);
  await name.fill("");
  await save.click();
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription("Please enter your restaurant's name.");
  expect(saves).toBe(0);
});

// One Tab from a fresh page, or back from the box (a name or a PIN) that takes the cursor by itself.
for (const [path, keys] of [
  ["/", "Tab"], ["/r/demo/join", "Tab"], ["/sign/demo", "Tab"],
  ["/start", "Shift+Tab Shift+Tab"], // past the LineLess link too
  ["/host/demo", "Shift+Tab"], ["/staff/demo", "Shift+Tab"], ["/insights/demo", "Shift+Tab"], ["/settings/demo", "Shift+Tab"],
]) {
  test(`${keys} on ${path} reaches a way past the top of the page`, async ({ page }) => {
    await page.goto(path);
    const target = page.locator("#content");
    await expect(target).toHaveCount(1);
    if (keys !== "Tab") await expect(page.locator("#content input").first()).toBeFocused();
    const skip = page.getByRole("link", { name: "Skip to the page" });
    for (const press of keys.split(" ")) await page.keyboard.press(press);
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(target).toBeFocused();
  });
}
