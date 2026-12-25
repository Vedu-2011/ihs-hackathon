import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

describe("headers on every page", () => {
  it("covers every address and names every rule", async () => {
    const [rule, ...others] = await nextConfig.headers!();
    expect(others).toEqual([]);
    expect(rule.source).toBe("/(.*)");
    const headers = Object.fromEntries(rule.headers.map(({ key, value }) => [key, value]));
    const policy = headers["Content-Security-Policy"].split("; ");
    for (const part of [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ]) {
      expect(policy).toContain(part);
    }
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    for (const feature of ["camera", "microphone", "geolocation", "payment"]) {
      expect(headers["Permissions-Policy"]).toContain(`${feature}=()`);
    }
  });

  it("doesn't say what the server runs on, and no source maps go out", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(nextConfig.productionBrowserSourceMaps ?? false).toBe(false);
  });
});
