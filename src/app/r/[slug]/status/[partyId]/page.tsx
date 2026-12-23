import type { Metadata } from "next";
import { Suspense } from "react";
import { GuestLanguageProvider, LanguageSwitch, RestaurantNotFound } from "@/components/tabletime/guest-language";
import { GuestScreen, LoadingBlocks } from "@/components/tabletime/guest-screen";
import { StatusView } from "@/components/tabletime/status-view";
import { APP_NAME } from "@/lib/brand";
import { GUEST_TEXT } from "@/lib/i18n/guest-text";
import { guestLanguage } from "@/lib/i18n/server-language";
import { pushPublicKey } from "@/lib/push";
import { getRestaurant } from "@/lib/restaurant-store";

export async function generateMetadata({ params }: PageProps<"/r/[slug]/status/[partyId]">): Promise<Metadata> {
  const [{ slug, partyId }, language] = await Promise.all([params, guestLanguage()]);
  return {
    title: GUEST_TEXT[language].pageTitle.status,
    // Lets an iPhone guest add THIS page to the Home Screen, which iPhone alerts need.
    ...(pushPublicKey() ? { manifest: `/r/${slug}/status/${partyId}/manifest.webmanifest` } : {}),
  };
}

// params and the language are only known at request time, so read them inside Suspense (Cache
// Components). The fallback is built before we know the language, so its label says both.
export default function StatusPage({ params }: PageProps<"/r/[slug]/status/[partyId]">) {
  return (
    <Suspense fallback={<GuestScreen><LoadingBlocks label="Loading… / Cargando…" /></GuestScreen>}>
      {params.then(({ slug, partyId }) => (
        <StatusContent slug={slug} partyId={partyId} />
      ))}
    </Suspense>
  );
}

async function StatusContent({ slug, partyId }: { slug: string; partyId: string }) {
  const [restaurant, language] = await Promise.all([getRestaurant(slug), guestLanguage()]);
  return (
    <GuestLanguageProvider initial={language} page="status">
      <GuestScreen restaurantName={restaurant?.name ?? APP_NAME} headerAction={<LanguageSwitch />}>
        {restaurant ? <StatusView slug={slug} partyId={partyId} menu={restaurant.menu} pushKey={pushPublicKey()} /> : <RestaurantNotFound />}
      </GuestScreen>
    </GuestLanguageProvider>
  );
}
