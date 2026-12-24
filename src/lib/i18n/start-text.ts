// /start and settings are in English. An owner whose phone is in Spanish still gets the reason a
// name or an amount was turned down in Spanish.

import { LIMITS } from "../restaurant-input";
import { isLanguage, LANGUAGE_COOKIE, pickLanguage, type Language } from "./language";

const SPANISH: Record<string, string> = {
  "Please enter your restaurant's name.": "Escribe el nombre de tu restaurante.",
  [`Keep the name under ${LIMITS.nameMax} characters.`]: `El nombre debe tener menos de ${LIMITS.nameMax} caracteres.`,
  [`Average spend per guest should be between $${LIMITS.spendMin} and $${LIMITS.spendMax}.`]:
    `El gasto promedio por persona debe estar entre $${LIMITS.spendMin} y $${LIMITS.spendMax}.`,
};

export type FormError = { text: string; lang: Language };

export function formError(error: string, language: Language): FormError {
  const spanish = language === "es" ? SPANISH[error] : undefined;
  return spanish ? { text: spanish, lang: "es" } : { text: error, lang: "en" };
}

// Browser only, so call it from a click, not while rendering: the visitor's own choice, else the phone's language.
export function ownerLanguage(): Language {
  const saved = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${LANGUAGE_COOKIE}=`))
    ?.slice(LANGUAGE_COOKIE.length + 1);
  return pickLanguage(isLanguage(saved) ? saved : undefined, navigator.languages.join(","));
}
