import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { DEMO_PINS, enterPin, joinLine, openNewRestaurant } from "./helpers";

const center = async (target: Locator) => {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

async function drag(page: Page, from: Locator, to: { x: number; y: number }, drop = true) {
  const start = await center(from);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move((start.x + to.x) / 2, (start.y + to.y) / 2, { steps: 5 });
  await page.mouse.move(to.x, to.y, { steps: 5 });
  if (drop) await page.mouse.up();
}

// The join page sends a phone that is already in line back to its own spot, so every guest gets a fresh one.
async function joinFromOwnPhone(browser: Browser, slug: string, name: string, size: number) {
  const phone = await browser.newPage();
  await joinLine(phone, slug, name, size);
  await phone.close();
}

const partyChip = (page: Page, name: string) => page.getByLabel("Parties to seat").getByRole("button", { name });
const liveTable = (page: Page, n: number) => page.getByLabel("Room", { exact: true }).locator(`[data-table-id="T${n}"]`);
const editTable = (page: Page, n: number) => page.getByLabel("Room, editing").getByRole("button", { name: new RegExp(`^Table ${n},`) });
const place = async (page: Page, n: number) => (await editTable(page, n).getAttribute("aria-label"))!.match(/column \d+, row \d+/)![0];

// The page never gets wider than the screen.
const noSidewaysScroll = (page: Page) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test("a host seats guests by drag, by tap and by keyboard, and shapes the room", async ({ browser }, info) => {
  const host = await browser.newPage();
  const spot = await openNewRestaurant(host, `Paper Lantern ${info.project.name} ${Date.now() % 100000}`);
  await host.getByRole("link", { name: "Open the host stand" }).click();
  await expect(liveTable(host, 1)).toContainText("Free", { timeout: 10_000 });
  await noSidewaysScroll(host);

  for (const name of ["Dana", "Theo", "Rosa", "Lena"]) await joinFromOwnPhone(browser, spot.slug, name, 2);
  await expect(partyChip(host, "Lena")).toBeVisible({ timeout: 10_000 });

  // Drag.
  await partyChip(host, "Dana").scrollIntoViewIfNeeded();
  await drag(host, partyChip(host, "Dana"), await center(liveTable(host, 1)));
  await expect(host.getByRole("dialog", { name: "Dana at Table 1" })).toBeVisible();
  await host.getByRole("button", { name: "Seat them now" }).click();
  await expect(liveTable(host, 1)).toContainText("Seated");
  await expect(partyChip(host, "Dana")).toHaveCount(0);

  // A drop on a taken table explains itself and changes nothing.
  await drag(host, partyChip(host, "Theo"), await center(liveTable(host, 1)));
  await expect(host.getByText("Table 1 is taken.")).toBeVisible();
  await expect(partyChip(host, "Theo")).toBeVisible();

  // Escape in the middle of a drag drops nothing.
  await drag(host, partyChip(host, "Theo"), await center(liveTable(host, 2)), false);
  await host.keyboard.press("Escape");
  await host.mouse.up();
  await expect(host.getByRole("dialog")).toHaveCount(0);

  // Tap the party, tap the table: tell them it's ready. Then tap again when they arrive.
  await partyChip(host, "Theo").click();
  await liveTable(host, 2).getByRole("button").click();
  await host.getByRole("button", { name: "Tell them it's ready and hold it" }).click();
  await expect(liveTable(host, 2)).toContainText("Held: Theo");
  await partyChip(host, "Theo").click();
  await liveTable(host, 2).getByRole("button").click();
  await expect(liveTable(host, 2)).toContainText("Seated");

  // Keyboard only: Enter on the party jumps to the best free table, Enter puts them there.
  await partyChip(host, "Rosa").focus();
  await host.keyboard.press("Enter");
  await expect(host.getByRole("button", { name: /^Put Rosa at Table 3,/ })).toBeFocused();
  await host.keyboard.press("Escape");
  await expect(partyChip(host, "Rosa")).toBeFocused();
  await host.keyboard.press("Enter");
  await expect(host.getByRole("button", { name: /^Put Rosa at Table 3,/ })).toBeFocused();
  await host.keyboard.press("Enter");
  await expect(host.getByRole("button", { name: "Seat them now" })).toBeFocused();
  await host.keyboard.press("Shift+Tab"); // Tab stays inside the dialog
  await expect(host.getByRole("dialog").getByRole("button", { name: "Cancel" })).toBeFocused();
  await host.keyboard.press("Tab");
  await expect(host.getByRole("button", { name: "Seat them now" })).toBeFocused();
  await host.keyboard.press("Enter");
  await expect(liveTable(host, 3)).toContainText("Seated");
  await expect(host.getByRole("heading", { name: "Your room" })).toBeFocused();

  // Edit the room: keyboard, tap (arrow button, then an empty spot), drag.
  await host.getByRole("button", { name: "Edit room" }).click();
  const start = await place(host, 1);
  await editTable(host, 1).focus();
  await host.keyboard.press("ArrowRight");
  await expect.poll(() => place(host, 1)).not.toBe(start);
  await host.keyboard.press("ArrowLeft");
  await expect.poll(() => place(host, 1)).toBe(start);
  await editTable(host, 1).click();
  await host.getByRole("button", { name: "Move Table 1 right" }).click();
  await expect.poll(() => place(host, 1)).not.toBe(start);

  const floor = host.getByLabel("Room, editing");
  await floor.scrollIntoViewIfNeeded();
  const box = (await floor.boundingBox())!;
  await floor.click({ position: { x: 10, y: box.height - 10 } });
  await expect.poll(() => place(host, 1)).toMatch(/^column 1, /);
  const tapped = await place(host, 1);

  const byHand = await place(host, 2);
  await editTable(host, 2).scrollIntoViewIfNeeded();
  const now = (await floor.boundingBox())!;
  await drag(host, editTable(host, 2), { x: now.x + now.width * 0.6, y: now.y + now.height - 40 });
  await expect.poll(() => place(host, 2)).not.toBe(byHand);
  const dragged = await place(host, 2);

  // Dropping on another table puts it back.
  await drag(host, editTable(host, 2), await center(editTable(host, 1)));
  expect(await place(host, 2)).toBe(dragged);

  // Escape in the middle of a drag, then letting go over empty floor: it stays where it was.
  await drag(host, editTable(host, 2), { x: now.x + 40, y: now.y + now.height - 40 }, false);
  await host.keyboard.press("Escape");
  await host.waitForTimeout(150);
  await host.mouse.up();
  await host.waitForTimeout(100);
  expect(await place(host, 2)).toBe(dragged);

  // A second host (host PIN) opens the editor on the old room, saves later, and has to choose.
  const second = await browser.newPage();
  await second.goto(`/host/${spot.slug}`);
  await enterPin(second, spot.pins.host);
  await second.getByRole("button", { name: "Edit room" }).click({ timeout: 10_000 });
  await editTable(second, 3).focus();
  await second.keyboard.press("ArrowDown");

  await host.getByRole("button", { name: "Save room" }).click();
  await expect(host.getByRole("button", { name: "Edit room" })).toBeVisible();
  await second.getByRole("button", { name: "Save room" }).click();
  await expect(second.getByText("Someone else changed the room while you were editing.")).toBeVisible();
  await second.getByRole("button", { name: "Use their room" }).click();
  await second.getByRole("button", { name: "Edit room" }).click();
  expect(await place(second, 1)).toBe(tapped);
  expect(await place(second, 2)).toBe(dragged);

  // Still there after a reload.
  await host.reload();
  await host.getByRole("button", { name: "Edit room" }).click({ timeout: 10_000 });
  expect(await place(host, 1)).toBe(tapped);

  // The other way around: the second host saves first, and this one keeps their own room.
  await editTable(second, 3).focus();
  await second.keyboard.press("ArrowDown");
  await second.getByRole("button", { name: "Save room" }).click();
  await expect(second.getByRole("button", { name: "Edit room" })).toBeVisible();
  await editTable(host, 4).focus();
  await host.keyboard.press("ArrowDown");
  const mine = await place(host, 4);
  await host.getByRole("button", { name: "Save room" }).click();
  await host.getByRole("button", { name: "Keep my room" }).click();
  await host.getByRole("button", { name: "Edit room" }).click();
  expect(await place(host, 4)).toBe(mine);
  await noSidewaysScroll(host);
});

test("demo: a finger drag from the list to the table that was just cleaned", async ({ browser }, info) => {
  const context = await browser.newContext({ hasTouch: true, viewport: info.project.use.viewport });
  const host = await context.newPage();
  await host.goto("/host/demo");
  await enterPin(host, DEMO_PINS.owner);
  await host.getByRole("button", { name: "Reset demo" }).click();
  await host.getByRole("button", { name: "Yes, reset" }).click();
  await expect(liveTable(host, 6)).toContainText("Cleaning");

  await joinFromOwnPhone(browser, "demo", "Priya", 3);
  await joinFromOwnPhone(browser, "demo", "Marco", 7);
  const staff = await browser.newPage();
  await staff.goto("/staff/demo");
  await enterPin(staff, DEMO_PINS.staff);
  await staff.getByLabel(/Table 6, 4 seats, needs cleaning/).click();
  await expect(liveTable(host, 6)).toContainText("Free", { timeout: 10_000 });

  const cdp = await context.newCDPSession(host);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number }[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  const fingerDrag = async (from: Locator, to: Locator) => {
    await from.scrollIntoViewIfNeeded();
    await host.getByRole("heading", { name: "Your room" }).evaluate((h) => h.scrollIntoView({ block: "start" }));
    const a = await center(from);
    const b = await center(to);
    await touch("touchStart", [a]);
    // Straight toward the room first: down on a phone, sideways on a wide screen.
    const wide = info.project.use.viewport!.width >= 1024;
    for (let i = 1; i <= 5; i++) await touch("touchMove", [wide ? { x: a.x + i * 8, y: a.y } : { x: a.x, y: a.y + i * 8 }]);
    for (let i = 1; i <= 8; i++) await touch("touchMove", [{ x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8 }]);
    await touch("touchEnd", []);
  };

  await fingerDrag(partyChip(host, "Marco"), liveTable(host, 6));
  await expect(host.getByText("Table 6 seats 4, too small for a party of 7.")).toBeVisible();

  await fingerDrag(partyChip(host, "Priya"), liveTable(host, 6));
  await host.getByRole("button", { name: "Seat them now" }).click();
  await expect(liveTable(host, 6)).toContainText("Seated");
  await noSidewaysScroll(host);
});
