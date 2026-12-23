import type { Metadata } from "next";
import { Suspense } from "react";
import { FriendlyMessage, GuestScreen, LoadingBlocks } from "@/components/tabletime/guest-screen";
import { JoinForm } from "@/components/tabletime/join-form";
import { getRestaurant } from "@/lib/restaurant-store";

export const metadata: Metadata = { title: "Join the line" };

// params are only known at request time, so read them inside Suspense (Cache Components).
export default function JoinPage({ params }: PageProps<"/r/[slug]/join">) {
  return (
    <Suspense fallback={<GuestScreen><LoadingBlocks label="Loading…" /></GuestScreen>}>
      {params.then(({ slug }) => <JoinContent slug={slug} />)}
    </Suspense>
  );
}

async function JoinContent({ slug }: { slug: string }) {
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
      <JoinForm slug={slug} />
    </GuestScreen>
  );
}
