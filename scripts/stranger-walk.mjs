// A stranger's first visit, start to finish, on a local server with the in-memory store:
//   node scripts/stranger-walk.mjs <out dir> [http://localhost:3140] [owner width, 375 or 1440]
// Opens a restaurant, prints the sign, joins by its link, orders, is called, gets seated, edits the map.
// Prints how long each step took a script (not a person) and saves what each screen looked like.
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const [out, base = "http://localhost:3140", ownerWidth = "1440"] = process.argv.slice(2);
if (!out) throw new Error("Give an output folder.");
if (!/^http:\/\/localhost:\d+$/.test(base)) throw new Error("Local servers only: this writes to the line.");
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const problems = [];
const device = async (width, touch) => {
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 812 : 900 }, hasTouch: touch });
  context.setDefaultTimeout(12_000);
  const page = await context.newPage();
  page.on("console", (m) => m.type() === "error" && problems.push(`console ${page.url()}: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`crash ${page.url()}: ${e.message}`));
  return page;
};
let n = 0;
let last = Date.now();
const step = async (page, name, run) => {
  last = Date.now();
  await run();
  const seconds = ((Date.now() - last) / 1000).toFixed(1);
  await page.waitForTimeout(500);
  const file = `${out}/${String(++n).padStart(2, "0")}-${name}`;
  await page.screenshot({ path: `${file}.jpg`, type: "jpeg", quality: 70 });
  await page.screenshot({ path: `${file}.full.jpg`, type: "jpeg", quality: 60, fullPage: true });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (wide > 0) problems.push(`sideways scroll ${wide}px on ${name}`);
  console.log(`${seconds}s  ${name}`);
};

const owner = await device(Number(ownerWidth), false);
const guest = await device(375, true);
const click = (page, role, name) => page.getByRole(role, { name }).first().click();

await step(owner, "home", () => owner.goto(base));
await step(owner, "start", async () => {
  await click(owner, "link", "Open your restaurant's line");
  await owner.getByLabel("Restaurant name").waitFor();
});
await step(owner, "tables", async () => {
  await owner.getByLabel("Restaurant name").fill("Juniper Street Kitchen");
  await click(owner, "button", "Next");
  await owner.getByRole("heading", { name: "Your tables" }).waitFor();
});
await step(owner, "menu", async () => {
  await click(owner, "button", "Next");
  await click(owner, "button", "Add an item");
  await owner.getByLabel("Item 1 name").fill("Ginger Fizz");
  await owner.getByLabel("Item 1 price").fill("5");
});
await step(owner, "pins", async () => {
  await click(owner, "button", "Open my line");
  await owner.getByLabel("I wrote down my PINs").check();
});
const joinHref = await owner.getByRole("link", { name: "Try joining" }).getAttribute("href");
const slug = joinHref.split("/")[2];
const sign = await owner.context().newPage();
await step(sign, "sign", () => sign.goto(`${base}/sign/${slug}`));
await sign.pdf({ path: `${out}/sign.pdf`, format: "Letter", printBackground: true });
await step(guest, "guest-join", () => guest.goto(base + joinHref));
await step(guest, "guest-waiting", async () => {
  await guest.getByLabel("Your name").fill("Robin");
  await click(guest, "button", "Party of 3");
  await click(guest, "button", "Join the line");
  await guest.waitForURL(/status/);
  await guest.getByText(/^#\d+$/).first().waitFor();
});
await step(guest, "guest-order", async () => {
  await click(guest, "button", /Order while you wait/);
  await click(guest, "button", /Add one Ginger Fizz/);
  await click(guest, "button", /Send to kitchen/);
  await guest.getByRole("button", { name: /Cancel order/ }).waitFor();
});
await step(owner, "host", async () => {
  await click(owner, "link", "Open the host stand");
  await owner.getByLabel("Parties in line").getByText("Robin").waitFor();
});
await step(owner, "host-called", async () => {
  await click(owner, "button", /^Notify Robin for Table/);
  await guest.getByText("Your table is ready!").waitFor();
});
await step(guest, "guest-ready", async () => {});
await step(owner, "host-seated", async () => {
  await owner.getByLabel("Parties in line").getByRole("button", { name: "Seated" }).click();
  await guest.getByText(/Enjoy your meal/).waitFor();
});
await step(guest, "guest-seated", async () => {});
await step(owner, "edit-room", async () => {
  await click(owner, "button", "Edit room");
  const table = owner.getByLabel("Room, editing").getByRole("button", { name: /^Table 1,/ });
  await table.focus();
  const before = await table.getAttribute("aria-label");
  for (const key of ["ArrowDown", "ArrowRight", "ArrowDown", "ArrowRight"]) await owner.keyboard.press(key);
  if ((await table.getAttribute("aria-label")) === before) problems.push("arrow keys did not move Table 1");
});
await step(owner, "room-saved", async () => {
  await owner.getByRole("button", { name: /^Save/ }).first().click();
  await owner.getByRole("button", { name: "Edit room" }).waitFor();
});
await step(owner, "staff", () => owner.goto(`${base}/staff/${slug}`));
await step(owner, "insights", () => owner.goto(`${base}/insights/${slug}`));
await step(owner, "settings", () => owner.goto(`${base}/settings/${slug}`));
console.log(problems.length ? `PROBLEMS\n${problems.join("\n")}` : "no crashes, console errors or sideways scroll");
await browser.close();
