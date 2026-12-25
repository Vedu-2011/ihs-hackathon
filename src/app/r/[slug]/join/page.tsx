import type { Metadata } from "next";
import { Suspense } from "react";
import { GuestLanguageProvider, LanguageSwitch, RestaurantNotFound, SampleNote } from "@/components/tabletime/guest-language";
import { GuestScreen, LoadingBlocks } from "@/components/tabletime/guest-screen";
import { JoinForm } from "@/components/tabletime/join-form";
import { APP_NAME } from "@/lib/brand";
import { GUEST_TEXT } from "@/lib/i18n/guest-text";
import { guestLanguage } from "@/lib/i18n/server-language";
import { getRestaurant } from "@/lib/restaurant-store";
import { DEMO_SLUG } from "@/lib/restaurants";
import { NOINDEX } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  return { title: GUEST_TEXT[await guestLanguage()].pageTitle.join, robots: NOINDEX };
}

// params and the language are only known at request time, so read them inside Suspense (Cache
// Components). The fallback is built before we know the language, so its label says both.
export default function JoinPage({ params }: PageProps<"/r/[slug]/join">) {
  return (
    <Suspense fallback={<GuestScreen><LoadingBlocks label="Loading… / Cargando…" /></GuestScreen>}>
      {params.then(({ slug }) => <JoinContent slug={slug} />)}
    </Suspense>
  );
}

async function JoinContent({ slug }: { slug: string }) {
  const [restaurant, language] = await Promise.all([getRestaurant(slug), guestLanguage()]);
  return (
    <GuestLanguageProvider initial={language} page="join">
      <GuestScreen restaurantName={restaurant?.name ?? APP_NAME} headerAction={<LanguageSwitch />} note={slug === DEMO_SLUG && <SampleNote />}>
        {restaurant ? <JoinForm slug={slug} /> : <RestaurantNotFound />}
      </GuestScreen>
    </GuestLanguageProvider>
  );
}
