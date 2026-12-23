import { expect, test, type Page } from "@playwright/test";
import { joinLine } from "./helpers";

// The guest's side of the "table ready" alert. The browser's push service is faked here, so these
// tests never leave this machine. The real push is checked by hand: see docs/PATCH-NOTES.md.
async function fakePush(page: Page, permission: "granted" | "denied" | "default") {
  await page.addInitScript((answer) => {
    let current = "default";
    Object.defineProperty(Notification, "permission", { get: () => current });
    Notification.requestPermission = async () => {
      (window as unknown as { asked: number }).asked = ((window as unknown as { asked?: number }).asked ?? 0) + 1;
      return (current = answer);
    };
    if (sessionStorage.getItem("granted")) current = "granted";
    if (answer === "granted") sessionStorage.setItem("granted", "1");
    PushManager.prototype.getSubscription = async () => null;
    PushManager.prototype.subscribe = async () => {
      await new Promise((done) => setTimeout(done, 500));
      return {
        endpoint: "https://fcm.googleapis.com/fcm/send/fake",
        keys: { p256dh: "B" + "A".repeat(86), auth: "A".repeat(22) },
      } as unknown as PushSubscription;
    };
  }, permission);
}

const button = (page: Page) => page.getByRole("button", { name: "Alert me when my table is ready" });

test("the guest turns the alert on with one tap, and it stays on after a reload", async ({ page }, info) => {
  await fakePush(page, "granted");
  await joinLine(page, "demo", "Alma", 2);
  await expect(button(page)).toBeVisible({ timeout: 10_000 });
  // Nothing is asked before the tap.
  expect(await page.evaluate(() => (window as unknown as { asked?: number }).asked ?? 0)).toBe(0);
  await page.screenshot({ path: info.outputPath("1-offer.png"), fullPage: true });
  await button(page).click();
  await expect(page.getByRole("heading", { name: "Alert is on" })).toBeVisible();
  await expect(page.getByText("Keep this page open.")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("2-on.png"), fullPage: true });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Alert is on" })).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByRole("heading", { name: "Aviso activado" })).toBeVisible();
});

test("switching language while it's turning on still saves the new language", async ({ page }) => {
  await fakePush(page, "granted");
  const saved: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/alert")) saved.push(request.postDataJSON().language);
  });
  await joinLine(page, "demo", "Fay", 2);
  await button(page).click();
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByRole("heading", { name: "Aviso activado" })).toBeVisible();
  expect(saved.at(-1)).toBe("es");
});

test("a blocked alert says the page still chimes", async ({ page }) => {
  await fakePush(page, "denied");
  await joinLine(page, "demo", "Beto", 2);
  await button(page).click();
  await expect(page.getByText(/Alerts are blocked for this site.*it will chime/)).toBeVisible();
  await expect(button(page)).toHaveCount(0);
});

test("closing the browser's question leaves the button there", async ({ page }) => {
  await fakePush(page, "default");
  await joinLine(page, "demo", "Cleo", 2);
  await button(page).click();
  await expect(button(page)).toBeEnabled();
});

test("a browser without push says the page still chimes", async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, "PushManager"));
  await joinLine(page, "demo", "Dina", 2);
  await expect(page.getByText(/This browser can't send alerts.*it will chime/)).toBeVisible({ timeout: 10_000 });
});

test("iPhone in Safari gets the Home Screen steps, in both languages", async ({ browser }, info) => {
  const phone = await browser.newContext({
    viewport: info.project.use.viewport,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  });
  const page = await phone.newPage();
  await joinLine(page, "demo", "Eli", 2);
  await button(page).click();
  await expect(page.getByText("Tap “Add to Home Screen”, then “Add”.")).toBeVisible();
  await page.screenshot({ path: info.outputPath("iphone-steps.png"), fullPage: true });
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByText("Toca “Agregar a Inicio” y luego “Agregar”.")).toBeVisible();
  // The icon opens this guest's own page, not the home page.
  const href = await page.locator("link[rel=manifest]").getAttribute("href");
  const manifest = await (await page.request.get(href!)).json();
  expect(manifest.start_url).toBe(`${new URL(page.url()).pathname}?lang=es`);
  // The icon has none of Safari's cookies, so the language comes from its link.
  const icon = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
  await icon.goto(manifest.start_url);
  await expect(icon.getByRole("button", { name: "Ya no puedo esperar" })).toBeVisible({ timeout: 10_000 });
  expect((await page.request.get(manifest.icons[0].src)).headers()["content-type"]).toBe("image/png");
});
