import { expect, test, type Page } from "@playwright/test";
import { enterPin, openNewRestaurant } from "./helpers";

// English words a Spanish guest must never see (the restaurant's own text is left out by the caller).
const ENGLISH = /\b(the|your|you|line|party|table|order|wait|join|leave|cancel|ready|loading|drinks|starters|send|kitchen)\b/i;

async function expectSpanish(page: Page, ownText: string[]) {
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  // Next.js keeps the page before this one hidden in the DOM, so look only at the visible one.
  let text = await page.locator("main:visible").innerText();
  for (const own of ownText) text = text.replaceAll(own, "");
  expect(text.match(ENGLISH)?.[0] ?? null, text).toBeNull();
}

test("a guest joins, orders, is called and is seated in Spanish; another leaves", async ({ browser }, info) => {
  const shot = (page: Page, name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const owner = await browser.newPage();
  const name = `Fern Kitchen ${info.project.name.slice(0, 5)} ${Date.now() % 100000}`;
  const spot = await openNewRestaurant(owner, name);
  const own = [name, "Lemon Soda", "English"];

  // The phone is set to Spanish: no tap needed.
  const phone = await browser.newContext({ locale: "es-US", viewport: info.project.use.viewport });
  const guest = await phone.newPage();
  await guest.goto(`/r/${spot.slug}/join`);
  // A new restaurant is empty, so the page says a table is free.
  await expect(guest.getByText("Hay una mesa libre ahora")).toBeVisible({ timeout: 10_000 });
  await expect(guest).toHaveTitle(/Únete a la fila|Unirse a la fila/);
  await expectSpanish(guest, own);
  await shot(guest, "1-join");

  // A mistake is explained in Spanish too.
  await guest.locator("button[type=submit]").click();
  await expect(guest.locator("form [role=alert]")).toBeVisible();
  await expectSpanish(guest, own);

  await guest.locator("#party-name").fill("Lucia");
  await guest.locator("button[aria-pressed]").nth(1).click();
  await guest.locator("button[type=submit]").click();
  await expect(guest).toHaveURL(/\/status\//);
  await expect(guest.getByText("#1", { exact: true })).toBeVisible({ timeout: 10_000 });
  await expectSpanish(guest, own);
  await shot(guest, "2-waiting");

  // Order one item.
  await guest.getByRole("button", { name: /Pide mientras esperas/ }).click();
  await guest.getByRole("button", { name: /Agregar.*Lemon Soda/ }).click();
  await expectSpanish(guest, own);
  await shot(guest, "3-order");
  await guest.getByRole("button", { name: "Enviar a la cocina" }).click();
  await expect(guest.getByRole("button", { name: "Cancelar pedido" })).toBeVisible();
  await expectSpanish(guest, own);

  // Called by the host.
  await owner.goto(`/host/${spot.slug}`);
  const notify = owner.getByRole("button", { name: /^Notify Lucia for Table \d+$/ });
  await expect(notify).toBeVisible({ timeout: 10_000 });
  await notify.click();
  await expect(guest.getByText("¡Tu mesa está lista!")).toBeVisible({ timeout: 10_000 });
  await expectSpanish(guest, own);
  await shot(guest, "4-ready");

  // The switch works on the "table ready" screen as well.
  await guest.locator("[data-table-ready]").getByRole("button", { name: "English" }).click();
  await expect(guest.getByText("Your table is ready!")).toBeVisible();
  await expect(guest.locator("html")).toHaveAttribute("lang", "en");
  await guest.locator("[data-table-ready]").getByRole("button", { name: "Español" }).click();

  const card = owner.getByLabel("Parties in line").locator("article", { hasText: "Lucia" });
  await card.getByRole("button", { name: "Seated" }).click();
  await expect(guest.getByText("¡Buen provecho!")).toBeVisible({ timeout: 10_000 });
  await expectSpanish(guest, [...own, "Lucia"]);
  await shot(guest, "5-seated");

  // A second guest gives up the wait.
  const second = await (await browser.newContext({ locale: "es-MX", viewport: info.project.use.viewport })).newPage();
  await second.goto(`/r/${spot.slug}/join`);
  await second.locator("#party-name").fill("Mateo");
  await second.locator("button[type=submit]").click();
  await second.getByRole("button", { name: "Ya no puedo esperar" }).click();
  await expectSpanish(second, own);
  await shot(second, "6-leave");
  await second.getByRole("button", { name: "Sí, salir" }).click();
  await expect(second.getByRole("heading", { name: /Saliste de la fila/ })).toBeVisible();
  await expectSpanish(second, own);
});

test("the switch changes the page, its lang and its title, and stays for the visit", async ({ page }) => {
  await page.goto("/r/demo/join");
  await expect(page.getByRole("heading", { name: "Join the line" })).toBeVisible();
  await page.locator("#party-name").fill("Alex");
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByRole("heading", { name: "Unirme a la fila" })).toBeVisible();
  await expect(page.locator("#party-name")).toHaveValue("Alex");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page).toHaveTitle(/fila · LineLess/);

  // Reload, another guest page, and a dead link all keep the choice.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Unirme a la fila" })).toBeVisible();
  await page.goto("/r/demo/status/nobody");
  await expect(page.getByRole("heading", { name: "No encontramos tu lugar" })).toBeVisible({ timeout: 10_000 });
  await page.goto("/r/no-such-place/join");
  await expect(page.getByRole("heading", { name: "No encontramos el restaurante" })).toBeVisible();
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Restaurant not found" })).toBeVisible();
});

test("pages that are English only stay marked English after a guest picks Spanish", async ({ page }) => {
  await page.goto("/");
  const homeTitle = await page.title();
  await page.getByRole("link", { name: "Join under your own name" }).click();
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  // Back inside the app (no reload): the page's language and title must be put back.
  await page.goBack();
  await expect(page.getByRole("link", { name: "Join under your own name" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page).toHaveTitle(homeTitle);

  await page.goto("/host/demo");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await enterPin(page, "713206");
  await expect(page.getByLabel("Parties in line")).toBeVisible({ timeout: 10_000 });
});
