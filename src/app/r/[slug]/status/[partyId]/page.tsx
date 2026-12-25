import type { Metadata } from "next";
import { Suspense } from "react";
import { GuestLanguageProvider, LanguageSwitch, RestaurantNotFound, SampleNote } from "@/components/tabletime/guest-language";
import { GuestScreen, LoadingBlocks } from "@/components/tabletime/guest-screen";
import { StatusView } from "@/components/tabletime/status-view";
import { APP_NAME } from "@/lib/brand";
import { GUEST_TEXT } from "@/lib/i18n/guest-text";
import { guestLanguage } from "@/lib/i18n/server-language";
import { pushPublicKey } from "@/lib/push";
import { getRestaurant } from "@/lib/restaurant-store";
import { DEMO_SLUG } from "@/lib/restaurants";
import { NOINDEX } from "@/lib/site";
import { manifestUrl } from "@/lib/status-links";

type StatusPageProps = PageProps<"/r/[slug]/status/[partyId]">;

export async function generateMetadata({ params, searchParams }: StatusPageProps): Promise<Metadata> {
  const [{ slug, partyId }, { lang }] = await Promise.all([params, searchParams]);
  const language = await guestLanguage(lang);
  return {
    title: GUEST_TEXT[language].pageTitle.status,
    robots: NOINDEX,
    // Lets an iPhone guest add THIS page to the Home Screen, which iPhone alerts need.
    ...(pushPublicKey() ? { manifest: manifestUrl(slug, partyId, language) } : {}),
  };
}

// params and the language are only known at request time, so read them inside Suspense (Cache
// Components). The fallback is built before we know the language, so its label says both.
export default function StatusPage({ params, searchParams }: StatusPageProps) {
  return (
    <Suspense fallback={<GuestScreen><LoadingBlocks label="Loading… / Cargando…" /></GuestScreen>}>
      {Promise.all([params, searchParams]).then(([{ slug, partyId }, { lang }]) => (
        <StatusContent slug={slug} partyId={partyId} lang={lang} />
      ))}
    </Suspense>
  );
}

async function StatusContent({ slug, partyId, lang }: { slug: string; partyId: string; lang?: string | string[] }) {
  const [restaurant, language] = await Promise.all([getRestaurant(slug), guestLanguage(lang)]);
  return (
    <GuestLanguageProvider initial={language} page="status">
      <GuestScreen restaurantName={restaurant?.name ?? APP_NAME} headerAction={<LanguageSwitch />} note={slug === DEMO_SLUG && <SampleNote />}>
        {restaurant ? <StatusView slug={slug} partyId={partyId} menu={restaurant.menu} pushKey={pushPublicKey()} /> : <RestaurantNotFound />}
      </GuestScreen>
    </GuestLanguageProvider>
  );
}
