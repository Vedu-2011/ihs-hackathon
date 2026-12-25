import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteFooter } from "@/components/site-footer";
import { SettingsScreen } from "@/components/start/settings-screen";
import { FriendlyMessage, GuestScreen, LoadingBlocks } from "@/components/tabletime/guest-screen";
import { getRestaurant } from "@/lib/restaurant-store";
import { NOINDEX } from "@/lib/site";

export const metadata: Metadata = { title: "Settings", robots: NOINDEX };

// params are only known at request time, so read them inside Suspense (Cache Components).
export default function SettingsPage({ params }: PageProps<"/settings/[slug]">) {
  return (
    <Suspense fallback={<GuestScreen><LoadingBlocks label="Loading settings…" /></GuestScreen>}>
      {params.then(({ slug }) => <SettingsContent slug={slug} />)}
    </Suspense>
  );
}

async function SettingsContent({ slug }: { slug: string }) {
  const restaurant = await getRestaurant(slug);
  if (!restaurant) {
    return (
      <GuestScreen>
        <FriendlyMessage title="Restaurant not found" message="There are no settings at this link." />
      </GuestScreen>
    );
  }
  return (
    <>
      <SettingsScreen slug={slug} restaurantName={restaurant.name} />
      <SiteFooter />
    </>
  );
}
