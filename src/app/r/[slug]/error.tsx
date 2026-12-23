"use client";

import { GuestScreen } from "@/components/tabletime/guest-screen";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";
import { GUEST_TEXT } from "@/lib/i18n/guest-text";
import { LANGUAGES } from "@/lib/i18n/language";

// A guest page crashed on the server, so we may not know the guest's language: say it in both.
export default function GuestError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <GuestScreen restaurantName={APP_NAME}>
      <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
        {LANGUAGES.map((language) => (
          <div key={language} lang={language} className="flex w-full flex-col items-center gap-3">
            <p className="max-w-xs text-lg text-navy">{GUEST_TEXT[language].errors.server}</p>
            <Button className="h-12 px-6 text-base" onClick={retry}>
              {GUEST_TEXT[language].tryAgain}
            </Button>
          </div>
        ))}
      </div>
    </GuestScreen>
  );
}
