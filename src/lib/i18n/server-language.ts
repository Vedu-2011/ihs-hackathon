import { cookies, headers } from "next/headers";
import { isLanguage, LANGUAGE_COOKIE, pickLanguage, type Language } from "./language";

// Reads the request, so call it inside <Suspense> (Cache Components).
// `fromLink` is the page's ?lang=, used by the Home Screen icon and the alert: on iPhone the icon
// doesn't get Safari's cookies. The switch still wins over it.
export async function guestLanguage(fromLink?: string | string[]): Promise<Language> {
  const [jar, head] = await Promise.all([cookies(), headers()]);
  const chosen = [jar.get(LANGUAGE_COOKIE)?.value, fromLink].find(isLanguage);
  return pickLanguage(chosen, head.get("accept-language"));
}
