"use client";

import { createContext } from "react";
import type { Language } from "@/lib/i18n/language";

// null = outside a guest page, or before the server knows the guest's language.
export const GuestLanguageContext = createContext<Language | null>(null);
