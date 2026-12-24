import { afterEach, describe, expect, it, vi } from "vitest";
import { NAME_MAX_LENGTH, validateJoin } from "./party";

const TOO_LONG = `Please keep the name to ${NAME_MAX_LENGTH} characters or fewer.`;

describe("name length", () => {
  // Counted the way a guest counts: one emoji or one accented letter is one character.
  it.each([
    ["30 plain letters", "x".repeat(30)],
    ["16 emoji", "🎉".repeat(16)],
    ["30 emoji", "🎉".repeat(30)],
    ["30 emoji with a skin tone", "👍🏽".repeat(30)],
    ["30 letters typed as letter + accent", "e\u0301".repeat(30)],
    ["30 letters typed as letter + two accents (Vietnamese)", "e\u0302\u0323".repeat(30)],
    ["a Korean name typed in separate parts", "한".normalize("NFD").repeat(30)],
    ["5 families", "👨‍👩‍👧‍👦".repeat(5)],
    ["a family of four, each with a skin tone", "👩🏽‍👨🏿‍👧🏽‍👦🏿 Lee"],
    ["30 country flags", "🇲🇽".repeat(30)],
    ["8 Wales flags", "🏴󠁧󠁢󠁷󠁬󠁳󠁿".repeat(8)],
    ["a Hindi name", "अनिता श्रीवास्तव"],
    ["a Thai name", "นันท์นภัส ศิริวัฒน์"],
    ["30 letters and spaces around them", `  ${"x".repeat(30)}  `],
  ])("allows %s", (_what, name) => {
    expect(validateJoin(name, 2)).toBeNull();
  });

  it.each([
    ["31 plain letters", "x".repeat(31)],
    ["31 emoji", "🎉".repeat(31)],
    ["31 letters typed as letter + accent", "e\u0301".repeat(31)],
    ["a letter buried under accents", "e" + "\u0301".repeat(40)],
    ["accents hidden behind joiners", "e" + "\u0301\u200d".repeat(40)],
    // Each of these is "one character" to the browser, and fits in the 120 stored units.
    ["40 emoji joined into one", "👨" + "\u200d👨".repeat(39)],
    ["one emoji with 59 skin tones", "👍" + "🏽".repeat(59)],
    ["120 Korean letter pieces", "\u1100".repeat(120)],
    ["119 Arabic number signs and a letter", "\u0600".repeat(119) + "a"],
    ["a Japanese letter with 119 voice marks", "\uff76" + "\uff9e".repeat(119)],
    ["a Thai letter with 119 vowels", "\u0e01" + "\u0e33".repeat(119)],
    ["a million letters", "x".repeat(1_000_000)],
    ["a million accents on one letter", "e" + "\u0301".repeat(1_000_000)],
  ])("refuses %s", (_what, name) => {
    expect(validateJoin(name, 2)).toBe(TOO_LONG);
  });

  describe("in a browser that can't count characters (Firefox before 125)", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.resetModules();
    });

    it("still loads, and leaves the exact count to the server", async () => {
      vi.stubGlobal("Intl", { ...Intl, DateTimeFormat: Intl.DateTimeFormat, Segmenter: undefined });
      vi.resetModules();
      const old = await import("./party");
      expect(old.validateJoin("🎉".repeat(30), 2)).toBeNull();
      expect(old.validateJoin("x".repeat(1000), 2)).toBe(TOO_LONG);
    });
  });
});
