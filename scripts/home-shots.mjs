// Takes the two app pictures on the home page. Needs the app running on the in-memory store:
//   node scripts/home-shots.mjs [http://localhost:3140]
import { chromium } from "@playwright/test";
import sharp from "sharp";

const base = process.argv[2] ?? "http://localhost:3140";
if (!/^http:\/\/localhost:\d+$/.test(base)) throw new Error("Local servers only: this writes to the line.");
const OWNER = "359148";
const post = (path, body = {}) =>
  fetch(`${base}/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-host-pin": OWNER },
    body: JSON.stringify(body),
  });
await post("/r/demo/reset");
await post("/r/demo/sample-guests");
await post("/r/demo/tables/T6", { action: "clean" });

const browser = await chromium.launch();
const save = async (page, name) =>
  sharp(await page.screenshot()).webp({ quality: 82 }).toFile(`src/app/home/${name}.webp`);

const guest = await (await browser.newContext({ viewport: { width: 375, height: 650 }, deviceScaleFactor: 2 })).newPage();
await guest.goto(base);
await guest.getByRole("button", { name: "Join the sample line" }).click();
await guest.getByText(/^#\d+$/).waitFor();
await guest.waitForTimeout(1500);
await save(guest, "guest-status");

const host = await (await browser.newContext({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 2 })).newPage();
await host.goto(`${base}/host/demo`);
await host.getByPlaceholder("000000").fill(OWNER);
await host.getByRole("button", { name: "Unlock" }).click();
await host.getByRole("button", { name: /^Notify .* for Table 6$/ }).waitFor();
await host.waitForTimeout(1500);
await save(host, "host-map");
await browser.close();
