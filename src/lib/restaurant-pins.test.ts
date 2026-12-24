import { describe, expect, it } from "vitest";
import { hashPin, makePins, pinMatches, roleForStoredPin, hashPins } from "./restaurant-pins";

describe("restaurant PINs", () => {
  it("makes three different 8-digit PINs", () => {
    for (let i = 0; i < 50; i++) {
      const pins = makePins();
      const values = Object.values(pins);
      expect(new Set(values).size).toBe(3);
      for (const pin of values) expect(pin).toMatch(/^\d{8}$/);
    }
  });

  it("stores only a salted hash, different each time", async () => {
    const first = await hashPin("123456");
    const second = await hashPin("123456");
    expect(first).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    expect(first).not.toContain("123456");
    expect(first).not.toBe(second);
    expect(await pinMatches("123456", first)).toBe(true);
    expect(await pinMatches("123457", first)).toBe(false);
    expect(await pinMatches("123456", "garbage")).toBe(false);
  });

  it("maps a PIN to its role, and rejects anything that isn't 6 or 8 digits", async () => {
    const pins = { staff: "111111", host: "222222", owner: "333333" };
    const hashes = await hashPins(pins);
    expect(await roleForStoredPin("x", hashes, "111111")).toBe("staff");
    expect(await roleForStoredPin("x", hashes, "222222")).toBe("host");
    expect(await roleForStoredPin("x", hashes, "333333")).toBe("owner");
    expect(await roleForStoredPin("x", hashes, "444444")).toBeNull();
    expect(await roleForStoredPin("x", hashes, "33333")).toBeNull();
    expect(await roleForStoredPin("x", hashes, "3333333")).toBeNull();
    expect(await roleForStoredPin("x", hashes, "33333a")).toBeNull();
  });
});
