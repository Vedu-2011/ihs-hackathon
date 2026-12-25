import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteFooter } from "@/components/site-footer";
import { FriendlyMessage, GuestScreen, LoadingBlocks } from "@/components/tabletime/guest-screen";
import { HostDashboard } from "@/components/tabletime/host-dashboard";
import { getRestaurant } from "@/lib/restaurant-store";
import { DEMO_SLUG } from "@/lib/restaurants";
import { NOINDEX } from "@/lib/site";

export const metadata: Metadata = { title: "Host stand", robots: NOINDEX };

// params are only known at request time, so read them inside Suspense (Cache Components).
export default function HostPage({ params }: PageProps<"/host/[slug]">) {
  return (
    <Suspense fallback={<GuestScreen><LoadingBlocks label="Loading the host stand…" /></GuestScreen>}>
      {params.then(({ slug }) => <HostContent slug={slug} />)}
    </Suspense>
  );
}

async function HostContent({ slug }: { slug: string }) {
  const restaurant = await getRestaurant(slug);
  if (!restaurant) {
    return (
      <GuestScreen>
        <FriendlyMessage title="Restaurant not found" message="There's no host stand at this link." />
      </GuestScreen>
    );
  }
  return (
    <>
      <HostDashboard slug={slug} restaurantName={restaurant.name} isDemo={slug === DEMO_SLUG} />
      <SiteFooter />
    </>
  );
}
