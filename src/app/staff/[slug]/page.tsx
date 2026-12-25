import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteFooter } from "@/components/site-footer";
import { FriendlyMessage, GuestScreen, LoadingBlocks } from "@/components/tabletime/guest-screen";
import { StaffBoard } from "@/components/tabletime/staff-board";
import { getRestaurant } from "@/lib/restaurant-store";
import { NOINDEX } from "@/lib/site";

export const metadata: Metadata = { title: "Staff", robots: NOINDEX };

// params are only known at request time, so read them inside Suspense (Cache Components).
export default function StaffPage({ params }: PageProps<"/staff/[slug]">) {
  return (
    <Suspense fallback={<GuestScreen><LoadingBlocks label="Loading the staff screen…" /></GuestScreen>}>
      {params.then(({ slug }) => <StaffContent slug={slug} />)}
    </Suspense>
  );
}

async function StaffContent({ slug }: { slug: string }) {
  const restaurant = await getRestaurant(slug);
  if (!restaurant) {
    return (
      <GuestScreen>
        <FriendlyMessage title="Restaurant not found" message="There's no staff screen at this link." />
      </GuestScreen>
    );
  }
  return (
    <>
      <StaffBoard slug={slug} restaurantName={restaurant.name} />
      <SiteFooter />
    </>
  );
}
