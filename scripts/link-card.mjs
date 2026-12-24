// Takes the link preview picture from the top of the home page. Needs the app running:
//   node scripts/link-card.mjs [http://localhost:3140]
import { chromium } from "@playwright/test";
import sharp from "sharp";

const base = process.argv[2] ?? "http://localhost:3140";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 756 }, deviceScaleFactor: 2 });
await page.goto(base);
await page.waitForTimeout(3000); // the room settles after 2 seconds
await sharp(await page.screenshot()).resize(1200, 630).png({ palette: true, quality: 90 }).toFile("src/app/opengraph-image.png");
await browser.close();
