export type Restaurant = {
  slug: string;
  name: string;
};

// Placeholder name — Vedhanth will choose the final fictional name.
export const DEMO_RESTAURANT_NAME = "Demo Bistro";

const restaurants: Restaurant[] = [{ slug: "demo", name: DEMO_RESTAURANT_NAME }];

export function getRestaurant(slug: string): Restaurant | null {
  return restaurants.find((r) => r.slug === slug) ?? null;
}
