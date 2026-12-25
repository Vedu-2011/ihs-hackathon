import { expect, it, vi } from "vitest";
import { requestOrigin } from "./request-origin";

const sent = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => sent.headers }));
const originFor = (headers: Record<string, string>) => {
  sent.headers = new Headers(headers);
  return requestOrigin();
};

it("the QR code's address is the site that was asked for, never a header the visitor wrote", async () => {
  const evil = { "x-forwarded-host": "evil.example.test" };
  expect(await originFor({ host: "getlineless.vercel.app", "x-forwarded-proto": "https", ...evil })).toBe("https://getlineless.vercel.app");
  expect(await originFor({ host: "localhost:3000", "x-forwarded-proto": "http", ...evil })).toBe("http://localhost:3000");
  expect(await originFor({ host: "getlineless.vercel.app", "x-forwarded-proto": "javascript" })).toBe("https://getlineless.vercel.app");
});
