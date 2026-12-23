import { expect, test } from "@playwright/test";
import { appendFileSync } from "node:fs";
import { runManyRestaurants, type Send } from "./many-restaurants";

// SIMULATED: 50 made-up restaurants and 400 guests at once over real HTTP, on the local production
// build with the in-memory store. No browser size matters here, so it runs once.
test("50 restaurants and 400 guests at once: nothing crosses over", async ({ baseURL }, info) => {
  test.skip(info.project.name !== "desktop-1440", "runs once, not per screen size");
  test.setTimeout(180_000);
  let open = 0;
  let mostAtOnce = 0;
  const send: Send = async ({ method = "GET", path, pin, ip, body }) => {
    mostAtOnce = Math.max(mostAtOnce, ++open);
    try {
      const response = await fetch(baseURL + path, {
        method,
        headers: { "Content-Type": "application/json", "x-forwarded-for": ip, ...(pin ? { "x-host-pin": pin } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, text: (await response.text()) + (response.headers.get("set-cookie") ?? "") };
    } finally {
      open--;
    }
  };
  const started = Date.now();
  const { spots, totals } = await runManyRestaurants(send, 50, 8, "http");

  // The pages a browser gets, too: a guest page, the sign and the staff screens show their own name only.
  let pages = 0;
  for (const spot of spots.slice(0, 10)) {
    const paths = [`r/${spot.slug}/join`, `r/${spot.slug}/status/${spot.guests[0].id}`, `sign/${spot.slug}`, `host/${spot.slug}`, `staff/${spot.slug}`, `settings/${spot.slug}`, `insights/${spot.slug}`];
    for (const path of paths) {
      const html = await (await fetch(`${baseURL}/${path}`)).text();
      pages++;
      expect(html).toContain(spot.name);
      expect(new Set(html.match(/q\d{3}z/g) ?? []).size, path).toBeLessThanOrEqual(1);
      expect(html).not.toMatch(/scrypt\$/);
      for (const pin of spots.flatMap((s) => Object.values(s.pins))) expect(html).not.toMatch(new RegExp(`(?<![\\d.a-f])${pin}(?![\\d.a-f])`));
    }
  }
  const summary = JSON.stringify({ ...totals, pages, mostAtOnce, seconds: (Date.now() - started) / 1000 });
  appendFileSync(info.outputPath("simulated-load.txt"), `${summary}\n`);
  console.log(`simulated load: ${summary}`);
});
