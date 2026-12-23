// Screenshots of every screen, for design reviews. Needs the app running on the in-memory store:
//   node scripts/design-shots.mjs <out dir> [http://localhost:3140] [375,768,1440,1920]
// Writes <width>/<screen>.jpg (full page) and <width>/<screen>.fold.jpg (what is seen first).
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const [out, base = "http://localhost:3140", widths = "375,768,1440,1920"] = process.argv.slice(2);
const HEIGHT = { 375: 812, 768: 1024, 1440: 900, 1920: 1080 };
const OWNER = "359148";
if (!out) throw new Error("Give an output folder.");
if (!/^http:\/\/localhost:\d+$/.test(base)) throw new Error("Local servers only: this writes to the line.");

const api = async (path, body, pin) => {
  const res = await fetch(`${base}/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(pin && { "x-host-pin": pin }) },
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
};

const browser = await chromium.launch();
const shop = await api("/restaurants", {
  name: "Copper Kettle Diner",
  avgCheckPerPerson: 30,
  timeZone: "America/Los_Angeles",
  tables: [
    { seats: 2, count: 4 },
    { seats: 4, count: 4 },
    { seats: 6, count: 2 },
  ],
  menu: [{ name: "Lemon Soda", price: 4, group: "Drinks" }],
});

// One table to call guests to, used by one width at a time (cleaned first, given back after).
await api("/r/demo/reset", {}, OWNER);
await api("/r/demo/tables/T6", { action: "clean" }, OWNER);
let tableFree = Promise.resolve();
const withTable = (run) => (tableFree = tableFree.then(run, run));

// Every width runs at the same time, one phase after another, because they share the demo line.
function shotsFor(width) {
  mkdirSync(`${out}/${width}`, { recursive: true });
  const newPage = async (locale = "en-US") => {
    const context = await browser.newContext({ viewport: { width, height: HEIGHT[width] ?? 900 }, locale });
    context.setDefaultTimeout(10_000);
    return context.newPage();
  };
  const shot = async (page, name) => {
    await page.waitForTimeout(600);
    const file = `${out}/${width}/${name}`;
    await page.screenshot({ path: `${file}.fold.jpg`, type: "jpeg", quality: 72 });
    await page.screenshot({ path: `${file}.jpg`, type: "jpeg", quality: 72, fullPage: true });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (wide > 0) console.log(`SIDEWAYS SCROLL ${width} ${name}: ${wide}px`);
  };
  const step = async (name, run) => {
    try {
      await run();
    } catch (e) {
      console.log(`FAIL ${width} ${name}: ${e.message.split("\n").slice(0, 3).join(" | ")}`);
    }
  };
  const visit = (name, path, ready, locale) =>
    step(name, async () => {
      const page = await newPage(locale);
      await page.goto(base + path);
      if (ready) await page.getByText(ready).first().waitFor();
      await shot(page, name);
      await page.context().close();
    });
  const unlock = async (path, pin) => {
    const page = await newPage();
    await page.goto(base + path);
    await page.getByPlaceholder("000000").fill(pin);
    await page.getByRole("button", { name: "Unlock" }).click();
    return page;
  };

  return {
    anytime: [
      () => visit("home", "/"),
      () =>
        step("start", async () => {
          const page = await newPage();
          await page.goto(`${base}/start`);
          await shot(page, "start-1-name");
          await page.getByLabel("Restaurant name").fill("Copper Kettle Diner");
          await page.getByRole("button", { name: "Next" }).click();
          await shot(page, "start-2-tables");
          await page.getByRole("button", { name: "Next" }).click();
          await page.getByRole("button", { name: "Add an item" }).click();
          await shot(page, "start-3-menu");
          // The PINs screen without opening a real restaurant each time (new ones per hour are limited).
          await page.route("**/api/restaurants", (r) =>
            r.fulfill({ json: { slug: shop.slug, name: shop.name, pins: shop.pins } }),
          );
          await page.getByLabel("Item 1 name").fill("Lemon Soda");
          await page.getByLabel("Item 1 price").fill("4");
          await page.getByRole("button", { name: "Open my line" }).click();
          await page.getByLabel("I wrote down my PINs").check();
          await shot(page, "start-4-pins");
          await page.context().close();
        }),
      () => visit("sign", `/sign/${shop.slug}`, "Copper Kettle Diner"),
      () => visit("sign-not-found", "/sign/no-such-place"),
      () => visit("host-pin", "/host/demo", "Enter your PIN"),
      () => visit("host-not-found", "/host/no-such-place", "Restaurant not found"),
      () =>
        step("staff", async () => {
          const page = await unlock("/staff/demo", "482915");
          await page.getByLabel(/Table 6/).waitFor();
          await shot(page, "staff");
          await page.context().close();
        }),
      () =>
        step("insights", async () => {
          const page = await unlock("/insights/demo", OWNER);
          await page
            .getByText(/lost revenue/)
            .first()
            .waitFor();
          await shot(page, "insights");
          await page.context().close();
        }),
      () =>
        step("insights-empty", async () => {
          const page = await unlock(`/insights/${shop.slug}`, shop.pins.owner);
          await page.getByText("Not enough data yet").waitFor();
          await shot(page, "insights-empty");
          await page.context().close();
        }),
      () =>
        step("settings", async () => {
          const page = await unlock(`/settings/${shop.slug}`, shop.pins.owner);
          await page.getByLabel("Restaurant name").waitFor();
          await shot(page, "settings");
          await page.context().close();
        }),
    ],
    emptyLine: [
      () => visit("join-empty", "/r/demo/join", "Current wait"),
      () =>
        step("host-empty", async () => {
          const page = await unlock(`/host/${shop.slug}`, shop.pins.owner);
          await page.getByLabel("Room", { exact: true }).waitFor();
          await shot(page, "host-empty");
          await page.context().close();
        }),
    ],
    busyLine: [
      () => visit("join", "/r/demo/join", "Current wait"),
      () => visit("join-es", "/r/demo/join", "Espera:", "es-US"),
      () => visit("join-not-found-es", "/r/no-such-place/join", "No encontramos", "es-US"),
      ...[
        ["", "en-US"],
        ["-es", "es-US"],
      ].map(
        ([suffix, locale]) =>
          () =>
            step(`status${suffix}`, async () => {
              const { party } = await api("/r/demo/parties", { name: "Alex", size: 3 });
              const page = await newPage(locale);
              await page.goto(`${base}/r/demo/status/${party.id}`);
              await page
                .getByText(/^#\d+$/)
                .first()
                .waitFor();
              await shot(page, `status-waiting${suffix}`);
              await page
                .getByRole("button", { name: /Order while you wait|Pide mientras esperas/ })
                .first()
                .click();
              await page.getByRole("button", { name: /(Add one|Agregar uno:?) Mini Crab Cakes/ }).click();
              await shot(page, `status-menu${suffix}`);
              await page.getByRole("button", { name: /Send to kitchen|Enviar a la cocina/ }).click();
              await page.getByRole("button", { name: /Cancel order|Cancelar pedido/ }).waitFor();
              await shot(page, `status-ordered${suffix}`);
              await withTable(async () => {
                await api(`/r/demo/parties/${party.id}/notify`, { tableId: "T6" }, OWNER);
                await page.locator("[data-table-ready]").waitFor();
                await shot(page, `status-ready${suffix}`);
                await api(`/r/demo/parties/${party.id}/seat`, {}, OWNER);
                await api("/r/demo/tables/T6", { action: "guests-left" }, OWNER);
                await api("/r/demo/tables/T6", { action: "clean" }, OWNER);
              });
              await page.getByText(/Enjoy your meal|Buen provecho/).waitFor();
              await shot(page, `status-seated${suffix}`);
              const other = (await api("/r/demo/parties", { name: "Alex", size: 2 })).party;
              await page.goto(`${base}/r/demo/status/${other.id}`);
              await page.getByRole("button", { name: /I can.t wait anymore|Ya no puedo esperar/ }).click();
              await shot(page, `status-leave-ask${suffix}`);
              await page.getByRole("button", { name: /Yes, leave|Sí, salir/ }).click();
              await page.getByRole("heading", { name: /You.ve left the line|Saliste de la fila/ }).waitFor();
              await shot(page, `status-left${suffix}`);
              await page.goto(`${base}/r/demo/status/nobody`);
              await page.getByText(/couldn.t find your spot|No encontramos tu lugar/).waitFor();
              await shot(page, `status-not-found${suffix}`);
              await page.context().close();
            }),
      ),
    ],
    // After the guests above have come and gone.
    host: [
      () =>
        step("host", async () => {
          const page = await unlock("/host/demo", OWNER);
          await page.getByLabel("Parties in line").getByText("Sandy").waitFor();
          await shot(page, "host");
          await page.getByLabel("Parties to seat").getByRole("button").first().click();
          await shot(page, "host-party-picked");
          await page.keyboard.press("Escape");
          await page.getByRole("button", { name: "Edit room" }).click();
          await shot(page, "host-edit-room");
          await page.getByRole("button", { name: "Cancel" }).click();
          await page.getByRole("button", { name: "Add walk-in" }).click();
          await shot(page, "host-walk-in");
          await page.context().close();
        }),
    ],
  };
}

const all = widths.split(",").map(Number).map(shotsFor);
// Each width works through its own list, so there are never more than two tabs per width.
const phase = (...names) =>
  Promise.all(
    all.flatMap((w) =>
      names.map(async (name) => {
        for (const run of w[name]) await run();
      }),
    ),
  );
await phase("emptyLine", "anytime");
await api("/r/demo/sample-guests", {}, OWNER);
await phase("busyLine");
await phase("host");
await browser.close();
