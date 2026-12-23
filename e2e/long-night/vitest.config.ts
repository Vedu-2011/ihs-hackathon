import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The long pretend night, on its own so `npm test` stays quick. Needs a build first:
//   npm run build && NIGHT_SEED=1 npx vitest run -c e2e/long-night/vitest.config.ts
export default defineConfig({
  root: fileURLToPath(new URL("../..", import.meta.url)),
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  test: { include: ["e2e/long-night/night.run.ts"], pool: "threads", testTimeout: 600_000, reporters: ["verbose"] },
});
