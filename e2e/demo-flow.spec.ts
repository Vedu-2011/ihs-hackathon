import { expect, test } from "@playwright/test";
import { DEMO_PINS, enterPin, joinLine } from "./helpers";

// The old Mini Viking Hacks demo flow (ARCHITECTURE.md section 4) must keep working exactly.
test("demo: join → staff frees a table → host notifies → guest sees table ready → insights", async ({ browser }) => {
  const host = await browser.newPage();
  await host.goto("/host/demo");
  await enterPin(host, DEMO_PINS.owner);
  await host.getByRole("button", { name: "Reset demo" }).click();
  await host.getByRole("button", { name: "Yes, reset" }).click();

  const guest = await browser.newPage();
  const name = `Alex${test.info().project.name.slice(0, 1)}`;
  await joinLine(guest, "demo", name, 3);
  await expect(guest.getByText(/#1|You.re next|1st/i).first()).toBeVisible();

  await expect(host.getByLabel("Parties in line").getByText(name)).toBeVisible({ timeout: 10_000 });

  const staff = await browser.newPage();
  await staff.goto("/staff/demo");
  await enterPin(staff, DEMO_PINS.staff);
  await staff.getByLabel(/Table 6, 4 seats, needs cleaning/).click();
  await expect(staff.getByLabel("Table 6, 4 seats, ready")).toBeVisible();

  const notify = host.getByRole("button", { name: `Notify ${name} for Table 6` });
  await expect(notify).toBeVisible({ timeout: 10_000 });
  await notify.click();
  await expect(guest.getByText("Your table is ready!")).toBeVisible({ timeout: 10_000 });

  await host.goto("/insights/demo");
  await expect(host.getByText(/Last 7 days: \d+ walkaways ≈ \$[\d,]+ lost revenue/)).toBeVisible({ timeout: 10_000 });
});
