import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Lets tests import route handlers that use the "@/..." path alias (same as tsconfig).
// Tests get their own key prefix and no Redis credentials, so they can never touch live data.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    // PIN hashing is slow on purpose, and a busy machine makes it slower.
    testTimeout: 30_000,
    exclude: ["e2e/**", "node_modules/**"],
    env: {
      LINELESS_KEY_PREFIX: "tt-test",
      KV_REST_API_URL: "",
      KV_REST_API_TOKEN: "",
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
    },
  },
});
