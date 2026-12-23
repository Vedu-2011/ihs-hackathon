import type { Metadata } from "next";
import { Suspense } from "react";
import { FriendlyMessage, GuestScreen, LoadingBlocks } from "@/components/tabletime/guest-screen";
import { StatusView } from "@/components/tabletime/status-view";
import { getRestaurant } from "@/lib/restaurant-store";

export const metadata: Metadata = { title: "Your spot in line" };

// params are only known at request time, so read them inside Suspense (Cache Components).
export default function StatusPage({ params }: PageProps<"/r/[slug]/status/[partyId]">) {
  return (
    <Suspense fallback={<GuestScreen><LoadingBlocks label="Finding your spot in line…" /></GuestScreen>}>
      {params.then(({ slug, partyId }) => (
        <StatusContent slug={slug} partyId={partyId} />
      ))}
    </Suspense>
  );
}

async function StatusContent({ slug, partyId }: { slug: string; partyId: string }) {
  const restaurant = await getRestaurant(slug);
  if (!restaurant) {
    return (
      <GuestScreen>
        <FriendlyMessage
          title="Restaurant not found"
          message="We couldn't find a waitlist at this link. Check the QR code or ask the host."
        />
      </GuestScreen>
    );
  }
  return (
    <GuestScreen restaurantName={restaurant.name}>
      <StatusView slug={slug} partyId={partyId} menu={restaurant.menu} />
    </GuestScreen>
  );
}
