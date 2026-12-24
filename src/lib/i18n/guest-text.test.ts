import { describe, expect, it, vi } from "vitest";
import { POST as preorderRoute } from "@/app/api/r/[slug]/parties/[id]/preorder/route";
import { POST as joinRoute } from "@/app/api/r/[slug]/parties/route";
import { PARTY_NOT_FOUND, RESTAURANT_NOT_FOUND, safely, updateFailure } from "@/lib/api";
import { apiRequest } from "@/lib/client-api";
import { MAX_PARTY_SIZE, NAME_MAX_LENGTH, validateJoin } from "@/lib/party";
import { MAX_ITEM_QTY, MAX_LINE_ITEMS, validatePreorder } from "@/lib/preorder";
import { MENU_GROUPS, type MenuItem } from "@/lib/restaurants";
import { NO_SAMPLE_TABLE, SAMPLE_VISITORS_ONLY } from "@/lib/sample-line";
import { createParty, updatePartyStatus } from "@/lib/store";
import { GUEST_TEXT, guestError } from "./guest-text";
import { LANGUAGES, languageFromHeader, pickLanguage } from "./language";

// "join.title" → value, for every leaf in a dictionary.
function leaves(node: object, path = ""): Map<string, unknown> {
  const found = new Map<string, unknown>();
  for (const [key, value] of Object.entries(node)) {
    const here = path ? `${path}.${key}` : key;
    if (value !== null && typeof value === "object") leaves(value, here).forEach((v, k) => found.set(k, v));
    else found.set(here, value);
  }
  return found;
}

describe("guest dictionary", () => {
  const en = leaves(GUEST_TEXT.en);

  it.each(LANGUAGES)("%s has exactly the same keys as English, none empty", (language) => {
    const other = leaves(GUEST_TEXT[language]);
    expect([...other.keys()].sort()).toEqual([...en.keys()].sort());
    for (const [key, value] of other) {
      expect(typeof value, key).toBe(typeof en.get(key));
      if (typeof value === "string") expect(value.trim(), key).not.toBe("");
    }
  });

  it("leaves no English text in the Spanish dictionary", () => {
    const es = leaves(GUEST_TEXT.es);
    const same = [...en].filter(([key, value]) => typeof value === "string" && es.get(key) === value);
    // "Total" is the same word in both.
    expect(same.map(([key]) => key)).toEqual(["order.total"]);
  });

  it("names every menu group", () => {
    for (const language of LANGUAGES) {
      expect(Object.keys(GUEST_TEXT[language].order.groups).sort()).toEqual([...MENU_GROUPS].sort());
    }
  });
});

describe("Spanish numbers, plurals and waits", () => {
  const t = GUEST_TEXT.es;
  const now = Date.parse("2026-12-23T20:00:00Z");
  const ago = (minutes: number) => t.ready.notified(new Date(now - minutes * 60_000).toISOString(), now);

  it("uses the singular for one", () => {
    expect(t.partyOf(1)).toMatch(/\b1 persona$/);
    expect(t.partyOf(4)).toMatch(/\b4 personas$/);
    expect(t.join.partiesAhead(1)).toMatch(/\b1 grupo\b/);
    expect(t.join.partiesAhead(3)).toMatch(/\b3 grupos\b/);
    expect(t.join.partiesAhead(0)).not.toMatch(/\d/);
  });

  it("reads a wait as a range, or one number when both ends match", () => {
    expect(t.waitRange({ low: 5, high: 6 })).toBe("de 5 a 6 min aprox.");
    expect(t.waitRange({ low: 1, high: 1 })).toBe("1 min aprox.");
  });

  it("says how long ago the guest was called", () => {
    expect(ago(0)).toMatch(/hace un momento$/);
    expect(ago(3)).toMatch(/hace 3 min$/);
    expect(ago(60)).toMatch(/hace 1 h$/);
    expect(ago(65)).toMatch(/hace 1 h 5 min$/);
    expect(t.ready.notified(null, now)).toMatch(/hace un momento$/);
  });
});

describe("guestError", () => {
  const menu: MenuItem[] = [{ id: "a", name: "A", description: "", price: 1, group: "Drinks", prepMinutes: 1 }];
  const unknown = GUEST_TEXT.es.errors.unknown;
  const orderError = (input: unknown) => {
    const check = validatePreorder(input, menu);
    return check.ok ? null : check.error;
  };

  it("has Spanish for every message the guest checks and routes really send", async () => {
    const failures = (["not_found", "not_in_line", "busy"] as const).map(
      async (reason) => ((await updateFailure(reason).json()) as { error: string }).error,
    );
    const messages = [
      validateJoin("", 2),
      validateJoin("x".repeat(NAME_MAX_LENGTH + 1), 2),
      validateJoin("Alex", MAX_PARTY_SIZE + 1),
      orderError("nope"),
      orderError(Array.from({ length: MAX_LINE_ITEMS + 1 }, () => ({ itemId: "a", qty: 1 }))),
      orderError([{ itemId: "zzz", qty: 1 }]),
      orderError([{ itemId: "a", qty: MAX_ITEM_QTY + 1 }]),
      orderError([{ itemId: "a", qty: 1 }, { itemId: "a", qty: 1 }]),
      RESTAURANT_NOT_FOUND,
      PARTY_NOT_FOUND,
      SAMPLE_VISITORS_ONLY,
      NO_SAMPLE_TABLE,
      ...(await Promise.all(failures)),
    ];
    for (const message of messages) {
      expect(message).toBeTruthy();
      expect(guestError(message!, "es"), message!).not.toBe(unknown);
      expect(guestError(message!, "en")).toBe(message);
    }
  });

  it("matches what the real routes and the connection wrapper answer", async () => {
    const post = (body: string) => new Request("http://localhost/", { method: "POST", body });
    const errorOf = async (response: Response) => ((await response.json()) as { error: string }).error;
    const { errors } = GUEST_TEXT.en;

    const badJoin = await joinRoute(post("not json"), { params: Promise.resolve({ slug: "demo" }) });
    expect(await errorOf(badJoin)).toBe(errors.badJoin);

    const party = await createParty("demo", "Alex", 2, 5);
    await updatePartyStatus("demo", party.id, { status: "notified" }, "waiting");
    const locked = await preorderRoute(post('{"items":[]}'), { params: Promise.resolve({ slug: "demo", id: party.id }) });
    expect(await errorOf(locked)).toBe(errors.orderLocked);

    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await errorOf(await safely(() => Promise.reject(new Error("boom"))))).toBe(errors.server);
    quiet.mockRestore();

    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
    expect(await apiRequest("/x")).toMatchObject({ error: errors.offline });
    vi.stubGlobal("fetch", async () => new Response("oops", { status: 502 }));
    expect(await apiRequest("/x")).toMatchObject({ error: errors.unknown });
    vi.unstubAllGlobals();
  });

  it("never shows an unlisted English message on a Spanish page", () => {
    expect(guestError("Some brand-new server message", "es")).toBe(unknown);
  });
});

describe("picking a language", () => {
  it("follows the phone's order and weights", () => {
    expect(languageFromHeader("es-MX,es;q=0.9,en;q=0.8")).toBe("es");
    expect(languageFromHeader("en-US,en;q=0.9,es;q=0.8")).toBe("en");
    expect(languageFromHeader("fr-FR,es;q=0.7,en;q=0.5")).toBe("es");
    expect(languageFromHeader("en;q=0.2,es;q=0.9")).toBe("es");
    expect(languageFromHeader("es;q=0,en")).toBe("en");
  });

  it("falls back to English", () => {
    for (const header of [null, "", "fr-FR", "*", ";;q=x"]) expect(languageFromHeader(header)).toBe("en");
  });

  it("lets the guest's own choice win, and ignores a junk cookie", () => {
    expect(pickLanguage("en", "es-MX")).toBe("en");
    expect(pickLanguage("es", "en-US")).toBe("es");
    expect(pickLanguage("xx", "es-MX")).toBe("es");
  });
});
