import type { ResolvingMetadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GuestLanguageProvider, LanguageSwitch } from "@/components/tabletime/guest-language";
import { InGuestLanguage } from "@/components/tabletime/in-guest-language";
import { DEVICE_COOKIE_HOURS, JOIN_WINDOW_SECONDS } from "@/lib/access";
import { APP_NAME } from "@/lib/brand";
import { NEW_WINDOW_SECONDS } from "@/lib/create-restaurant";
import { GUEST_TEXT } from "@/lib/i18n/guest-text";
import type { Language } from "@/lib/i18n/language";
import { PRIVACY_TEXT, type PrivacyNumbers } from "@/lib/i18n/privacy-text";
import { guestLanguage } from "@/lib/i18n/server-language";
import { publicPage } from "@/lib/site";
import { KEEP_DEMO_PARTY_DAYS, KEEP_PARTY_DAYS, OLD_PARTY_GRACE_DAYS, PUSH_TARGET_TTL_SECONDS } from "@/lib/store";

const ISSUES = "https://github.com/Vedu-2011/ihs-hackathon/issues";

// The code's own limits, so the page always says what really happens.
const NUMBERS: PrivacyNumbers = {
  partyDays: KEEP_PARTY_DAYS,
  demoPartyDays: KEEP_DEMO_PARTY_DAYS,
  oldPartyGraceDays: OLD_PARTY_GRACE_DAYS,
  alertHours: PUSH_TARGET_TTL_SECONDS / 3600,
  addressMinutes: JOIN_WINDOW_SECONDS / 60,
  addressHours: NEW_WINDOW_SECONDS / 3600,
  staffCookieDays: DEVICE_COOKIE_HOURS / 24,
};

type PrivacyPageProps = PageProps<"/privacy">;

// The same for every visitor, so the tags are in the page's head from the start. In Spanish, GuestLanguageProvider changes the title.
const PAGE = {
  path: "/privacy",
  title: GUEST_TEXT.en.pageTitle.privacy,
  description: "What LineLess saves about guests and restaurants, how long it is kept, and how to get it removed.",
} as const;

export const generateMetadata = (_: unknown, parent: ResolvingMetadata) => publicPage(PAGE, parent);

// The language is only known at request time, so read it inside Suspense (Cache Components).
export default function PrivacyPage({ searchParams }: PrivacyPageProps) {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      {searchParams.then(({ lang }) => <PrivacyContent lang={lang} />)}
    </Suspense>
  );
}

async function PrivacyContent({ lang }: { lang?: string | string[] }) {
  const language = await guestLanguage(lang);
  return (
    <GuestLanguageProvider initial={language} page="privacy">
      <header className="bg-navy">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-2.5 sm:px-8">
          <Link href="/" className="py-2 font-display text-xl font-extrabold tracking-tight text-surface focus-visible:outline-surface">
            {APP_NAME}
          </Link>
          <LanguageSwitch />
        </div>
      </header>
      <main id="content" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 pt-10 pb-16 outline-none sm:px-8 sm:pt-16">
        <InGuestLanguage en={<Policy language="en" />} es={<Policy language="es" />} />
      </main>
    </GuestLanguageProvider>
  );
}

// Heading on the left, words on the right; one above the other on a phone.
const row = "grid gap-3 md:grid-cols-[1fr_2fr] md:gap-10";
const heading = "text-2xl leading-tight font-bold text-balance";
const words = "flex max-w-[62ch] flex-col gap-3 text-base leading-relaxed sm:text-lg";

function Policy({ language }: { language: Language }) {
  const t = PRIVACY_TEXT[language](NUMBERS);
  return (
    <>
      <h1 className="text-6xl leading-none font-extrabold tracking-[-0.045em] sm:text-8xl">{GUEST_TEXT[language].pageTitle.privacy}</h1>
      <p className="mt-6 max-w-[56ch] text-xl leading-snug text-navy">{t.intro}</p>
      <p className="mt-4 text-muted-foreground">{t.updated}</p>

      <section className="mt-12 rounded-2xl bg-sand-deep p-5 sm:p-8">
        <h2 className={heading}>{t.howLong.title}</h2>
        <dl className="mt-5 flex flex-col gap-4 text-base sm:text-lg">
          {t.howLong.rows.map(([what, time]) => (
            <div key={what} className="grid gap-x-10 md:grid-cols-[1fr_2fr]">
              <dt>{what}</dt>
              <dd className="font-semibold text-navy">{time}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 max-w-[62ch]">{t.howLong.note}</p>
      </section>

      <div className="mt-14 flex flex-col gap-12">
        {t.sections.map((section) => (
          <Section key={section.title} {...section} />
        ))}
        <section className={row}>
          <h2 className={heading}>{t.remove.title}</h2>
          <div className={words}>
            <p>
              {t.remove.before}
              <a href={ISSUES} className="font-semibold text-coral-deep underline underline-offset-4">
                {t.remove.link}
              </a>
              {t.remove.after}
            </p>
          </div>
        </section>
        {t.last.map((section) => (
          <Section key={section.title} {...section} />
        ))}
      </div>
    </>
  );
}

function Section({ title, points }: { title: string; points: string[] }) {
  return (
    <section className={row}>
      <h2 className={heading}>{title}</h2>
      <div className={words}>
        {points.map((point) => (
          <p key={point}>{point}</p>
        ))}
      </div>
    </section>
  );
}
