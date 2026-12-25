import { describe, expect, it } from "vitest";
import { PRIVACY_TEXT } from "./privacy-text";

const numbers = { partyDays: 41, demoPartyDays: 1, oldPartyGraceDays: 43, alertHours: 44, addressMinutes: 45, addressHours: 46, staffCookieDays: 47 };
const en = PRIVACY_TEXT.en(numbers);
const es = PRIVACY_TEXT.es(numbers);

describe("/privacy", () => {
  it("says the same number of things in both languages", () => {
    expect(es.sections.map((s) => s.points.length)).toEqual(en.sections.map((s) => s.points.length));
    expect(es.howLong.rows.length).toBe(en.howLong.rows.length);
    expect(es.last.length).toBe(en.last.length);
  });

  it.each([["en", en], ["es", es]] as const)("%s shows every time limit the code uses", (_, text) => {
    const all = JSON.stringify(text);
    for (const n of [41, 43, 44, 45, 46, 47]) expect(all).toContain(String(n));
    for (const company of ["Vercel", "Upstash", "Google", "Apple", "Mozilla", "Microsoft"]) expect(all).toContain(company);
  });
});
