import { expect, test } from "@playwright/test";

// The real public/sw.js, with the push handed over by the browser's dev tools (no network).
// Playwright's default headless browser can't show notifications, so this uses its full Chromium.
test.use({ channel: "chromium" });

test("a push shows the table and carries the guest's page; an unreadable one still says the table is ready", async ({ page }) => {
  await page.goto("/");
  const origin = new URL(page.url()).origin;
  const devtools = await page.context().newCDPSession(page);
  let registrationId = "";
  devtools.on("ServiceWorker.workerRegistrationUpdated", (event) => {
    registrationId = event.registrations[0]?.registrationId ?? registrationId;
  });
  await devtools.send("ServiceWorker.enable");
  await page.context().grantPermissions(["notifications"], { origin });
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => registrationId).not.toBe("");
  const shown = () =>
    page.evaluate(async () =>
      (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.title, n.body, n.data.url]),
    );
  const push = (data: string) => devtools.send("ServiceWorker.deliverPushMessage", { origin, registrationId, data });

  await push(JSON.stringify({ title: "Ready", body: "Table 4", url: "/r/demo/status/abc" }));
  await expect.poll(shown).toEqual([["Ready", "Table 4", "/r/demo/status/abc"]]);
  await push("not json");
  await expect.poll(shown).toContainEqual(["Your table is ready!", "", "/"]);
});
