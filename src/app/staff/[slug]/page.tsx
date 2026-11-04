import type { Metadata } from "next";
import { Suspense } from "react";
import { FriendlyMessage, GuestScreen, LoadingBlocks } from "@/components/tabletime/guest-screen";
import { StaffBoard } from "@/components/tabletime/staff-board";
import { getRestaurant } from "@/lib/restaurants";

export const metadata: Metadata = { title: "Staff" };

// params are only known at request time, so read them inside Suspense (Cache Components).
export default function StaffPage({ params }: PageProps<"/staff/[slug]">) {
  return (
    <Suspense fallback={<GuestScreen><LoadingBlocks label="Loading the staff screen…" /></GuestScreen>}>
      {params.then(({ slug }) => <StaffContent slug={slug} />)}
    </Suspense>
  );
}

function StaffContent({ slug }: { slug: string }) {
  const restaurant = getRestaurant(slug);
  if (!restaurant) {
    return (
      <GuestScreen>
        <FriendlyMessage title="Restaurant not found" message="There's no staff screen at this link." />
      </GuestScreen>
    );
  }
  return <StaffBoard slug={slug} restaurantName={restaurant.name} />;
}
