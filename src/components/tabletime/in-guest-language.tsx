"use client";

import type { Language } from "@/lib/i18n/language";
import { useGuestLanguage } from "./guest-language";

// Shows the one the guest reads. Both are made on the server.
export function InGuestLanguage(versions: Record<Language, React.ReactNode>) {
  return versions[useGuestLanguage().language];
}
