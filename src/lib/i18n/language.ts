// Which language a guest sees. Pure helpers, safe for both the server and the browser.

export const LANGUAGES = ["en", "es"] as const;
export type Language = (typeof LANGUAGES)[number];

// Set only when the guest uses the switch. No expiry = it lasts for this visit.
export const LANGUAGE_COOKIE = "lineless_lang";

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.includes(value as Language);
}

// First supported language in the phone's own order ("es-MX,es;q=0.9,en;q=0.8" → es).
export function languageFromHeader(acceptLanguage: string | null | undefined): Language {
  const wanted = (acceptLanguage ?? "")
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().toLowerCase().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number(q.slice(2)) : 1;
      return { base: tag.trim().split("-")[0], weight: Number.isFinite(weight) ? weight : 0 };
    })
    .filter((l) => l.weight > 0)
    // Array.sort is stable, so equal weights keep the phone's order.
    .sort((a, b) => b.weight - a.weight);
  return wanted.map((l) => l.base).find(isLanguage) ?? "en";
}

// The guest's own choice wins over the phone's setting.
export function pickLanguage(chosen: string | undefined, acceptLanguage: string | null): Language {
  return isLanguage(chosen) ? chosen : languageFromHeader(acceptLanguage);
}
