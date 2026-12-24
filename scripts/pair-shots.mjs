// Takes the pictures of the guest's phone and the host's screen at the same three moments, for the home page.
// Needs the app running on the in-memory store: node scripts/pair-shots.mjs [http://localhost:3140] [out folder]
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const base = process.argv[2] ?? "http://localhost:3140";
const out = process.argv[3] ?? "src/app/home";
if (!/^http:\/\/localhost:\d+$/.test(base)) throw new Error("Local servers only: this writes to the line.");
mkdirSync(out, { recursive: true });
const headers = { "Content-Type": "application/json", "x-host-pin": "359148" };
const call = async (path, body) => {
  const res = await fetch(`${base}/api/r/demo${path}`, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
};
const line = async () => (await call("/queue")).parties;
for (const { id } of await line()) await call(`/parties/${id}/remove`, {});
await call("/reset", {});
await call("/sample-guests", {});
const { party: alex } = await call("/parties", { name: "Alex", size: 3 });

const browser = await chromium.launch();
const open = async (width, height) => (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 })).newPage();
const guest = await open(375, 720);
const host = await open(760, 900);
await guest.goto(`${base}/r/demo/status/${alex.id}`);
await host.goto(`${base}/host/demo`);
await host.getByPlaceholder("000000").fill("713206");
await host.getByRole("button", { name: "Unlock" }).click();
const save = async (page, name) => sharp(await page.screenshot()).webp({ quality: 84 }).toFile(`${out}/${name}.webp`);
const both = async (step) => {
  await guest.waitForTimeout(3500);
  await save(guest, `guest-${step}`);
  await save(host, `host-${step}`);
};

// 1. Alex joins, fifth in line.
await both("joined");
// 2. The four ahead sit down, two more join, and Table 6 is clean.
const ahead = (await line()).filter((p) => p.id !== alex.id);
for (const [i, table] of ["T1", "T2", "T10", "T11"].entries()) {
  const { tables } = await call("/tables");
  const now = tables.find((t) => t.id === table).status;
  if (now === "occupied") await call(`/tables/${table}`, { action: "guests-left" });
  if (now !== "available") await call(`/tables/${table}`, { action: "clean" });
  await call(`/parties/${ahead[i].id}/seat`, { tableId: table });
}
for (const [name, size] of [["Drift", 2], ["Pearl", 5]]) await call("/parties", { name, size });
if ((await call("/tables")).tables.find((t) => t.id === "T6").status === "occupied") await call("/tables/T6", { action: "guests-left" });
await call("/tables/T6", { action: "clean" });
await both("free");
// 3. One tap: Alex is told, and the table is held.
await call(`/parties/${alex.id}/notify`, { tableId: "T6" });
await both("told");
await browser.close();
