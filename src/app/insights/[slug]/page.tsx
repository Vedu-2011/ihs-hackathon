import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteFooter } from "@/components/site-footer";
import { FriendlyMessage, GuestScreen, LoadingBlocks } from "@/components/tabletime/guest-screen";
import { InsightsView } from "@/components/tabletime/insights-dashboard";
import { getRestaurant } from "@/lib/restaurant-store";
import { DEMO_SLUG } from "@/lib/restaurants";
import { NOINDEX } from "@/lib/site";

export const metadata: Metadata = { title: "Owner insights", robots: NOINDEX };

// params are only known at request time, so read them inside Suspense (Cache Components).
export default function InsightsPage({ params }: PageProps<"/insights/[slug]">) {
  return (
    <Suspense fallback={<GuestScreen><LoadingBlocks label="Loading owner insights…" /></GuestScreen>}>
      {params.then(({ slug }) => <InsightsContent slug={slug} />)}
    </Suspense>
  );
}

async function InsightsContent({ slug }: { slug: string }) {
  const restaurant = await getRestaurant(slug);
  if (!restaurant) {
    return (
      <GuestScreen>
        <FriendlyMessage title="Restaurant not found" message="There are no insights at this link." />
      </GuestScreen>
    );
  }
  return (
    <>
      <InsightsView slug={slug} restaurantName={restaurant.name} isDemo={slug === DEMO_SLUG} />
      <SiteFooter />
    </>
  );
}
