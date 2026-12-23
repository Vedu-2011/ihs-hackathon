import { cookies, headers } from "next/headers";
import { LANGUAGE_COOKIE, pickLanguage, type Language } from "./language";

// Reads the request, so call it inside <Suspense> (Cache Components).
export async function guestLanguage(): Promise<Language> {
  const [jar, head] = await Promise.all([cookies(), headers()]);
  return pickLanguage(jar.get(LANGUAGE_COOKIE)?.value, head.get("accept-language"));
}
