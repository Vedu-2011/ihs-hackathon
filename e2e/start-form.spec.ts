import { expect, test } from "@playwright/test";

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
