"use client";

import { useContext, useLayoutEffect, useSyncExternalStore } from "react";
import { APP_NAME } from "@/lib/brand";
import { GUEST_TEXT, type GuestText } from "@/lib/i18n/guest-text";
import { isLanguage, LANGUAGE_COOKIE, type Language } from "@/lib/i18n/language";
import { cn } from "@/lib/utils";
import { GuestLanguageContext } from "./guest-language-context";
import { FriendlyMessage } from "./guest-screen";

// The guest's own choice lives in a cookie, so the server renders the next page in it too.
// `chosen` is the backup for browsers that block cookies: it lasts until the tab reloads.
let chosen: Language | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function chosenLanguage(): Language | null {
  const saved = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${LANGUAGE_COOKIE}=`))
    ?.slice(LANGUAGE_COOKIE.length + 1);
  return isLanguage(saved) ? saved : chosen;
}

function chooseLanguage(language: Language) {
  chosen = language;
  document.cookie = `${LANGUAGE_COOKIE}=${language}; path=/; samesite=lax`;
  listeners.forEach((listener) => listener());
}

export function useGuestLanguage(): { language: Language; t: GuestText } {
  const language = useContext(GuestLanguageContext) ?? "en";
  return { language, t: GUEST_TEXT[language] };
}

// Wraps a guest page. `initial` is what the server picked (the guest's choice, else the phone's language).
export function GuestLanguageProvider({
  initial,
  page,
  children,
}: {
  initial: Language;
  page: keyof GuestText["pageTitle"];
  children: React.ReactNode;
}) {
  const language = useSyncExternalStore(subscribe, () => chosenLanguage() ?? initial, () => initial);

  // <html> is shared with the English-only staff pages, so put it back when the guest page goes.
  useLayoutEffect(() => {
    document.documentElement.lang = language;
    return () => {
      document.documentElement.lang = "en";
    };
  }, [language]);

  // The server sets the first title (always the English one on /privacy); this sets the right one, also when the guest switches.
  useLayoutEffect(() => {
    document.title = `${GUEST_TEXT[language].pageTitle[page]} · ${APP_NAME}`;
  }, [language, page]);

  return (
    <GuestLanguageContext value={language}>
      {/* Right from the first paint, before the effect above has run. */}
      <div lang={language} className="contents">
        {children}
      </div>
    </GuestLanguageContext>
  );
}

// One tap to the other language, named in that language so its speakers can spot it.
export function LanguageSwitch({ className }: { className?: string }) {
  const { language } = useGuestLanguage();
  const other: Language = language === "en" ? "es" : "en";
  return (
    <button
      type="button"
      lang={other}
      onClick={() => chooseLanguage(other)}
      className={cn(
        "h-11 shrink-0 rounded-lg bg-surface/15 px-3.5 text-base font-semibold text-surface outline-none transition-colors duration-150 ease-out hover:bg-surface/25 focus-visible:ring-3 focus-visible:ring-surface active:opacity-80",
        className,
      )}
    >
      {other === "es" ? "Español" : "English"}
    </button>
  );
}

// Says so wherever a guest page belongs to the demo restaurant.
export function SampleNote() {
  return useGuestLanguage().t.sampleNote;
}

export function RestaurantNotFound() {
  const { t } = useGuestLanguage();
  return <FriendlyMessage title={t.notFound.title} message={t.notFound.message} />;
}
