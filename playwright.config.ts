import { defineConfig } from "@playwright/test";
import { generateVAPIDKeys } from "web-push";

// Runs against a production build on port 3140 (or E2E_PORT, for a second worktree) with the in-memory store: Redis env is
// blanked and the key prefix is set, so these tests can never touch live data.
// Alerts get throwaway keys, so the tests don't depend on this machine's .env.local.
const vapid = generateVAPIDKeys();
const PORT = Number(process.env.E2E_PORT ?? 3140);

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  workers: 1,
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: "phone-375", use: { viewport: { width: 375, height: 812 } } },
    { name: "desktop-1440", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    port: PORT,
    reuseExistingServer: false,
    env: {
      LINELESS_KEY_PREFIX: "tt-e2e",
      KV_REST_API_URL: "",
      KV_REST_API_TOKEN: "",
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
      HOST_PIN: "713206",
      STAFF_PIN: "482915",
      OWNER_PIN: "359148",
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
    },
  },
});
