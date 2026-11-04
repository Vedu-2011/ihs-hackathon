export const MENU_GROUPS = ["Drinks", "Starters"] as const;
export type MenuGroup = (typeof MENU_GROUPS)[number];

export type MenuItem = {
  id: string;
  name: string;
  description: string;
  // USD. The server always computes order totals from these prices.
  price: number;
  group: MenuGroup;
};

export type Restaurant = {
  slug: string;
  name: string;
  // Used to put a dollar figure on walkaways (party size × this).
  avgCheckPerPerson: number;
  menu: MenuItem[];
  // IANA zone for insights ("busy at 7 PM" = 7 PM at the restaurant, not UTC).
  timeZone: string;
};

// Placeholder name — Vedhanth will choose the final fictional name.
export const DEMO_RESTAURANT_NAME = "Demo Bistro";

const DEMO_MENU: MenuItem[] = [
  { id: "lemonade", name: "House Lemonade", description: "Fresh-squeezed, lightly sweet", price: 4.5, group: "Drinks" },
  { id: "iced-tea", name: "Peach Iced Tea", description: "Black tea brewed in-house", price: 3.75, group: "Drinks" },
  { id: "cold-brew", name: "Cold Brew", description: "Slow-steeped, served over ice", price: 4.25, group: "Drinks" },
  { id: "sparkling", name: "Sparkling Water", description: "Chilled bottle with lime", price: 3, group: "Drinks" },
  { id: "mango-lassi", name: "Mango Lassi", description: "Yogurt, mango, a pinch of cardamom", price: 5, group: "Drinks" },
  { id: "garlic-knots", name: "Garlic Knots", description: "Six knots, herb butter, marinara", price: 6.5, group: "Starters" },
  { id: "bruschetta", name: "Tomato Bruschetta", description: "Grilled bread, basil, balsamic", price: 8, group: "Starters" },
  { id: "calamari", name: "Crispy Calamari", description: "Lemon aioli for dipping", price: 11.5, group: "Starters" },
  { id: "loaded-fries", name: "Loaded Fries", description: "Cheddar, scallions, sour cream", price: 7.25, group: "Starters" },
  { id: "caprese", name: "Caprese Salad", description: "Fresh mozzarella, tomato, basil", price: 9, group: "Starters" },
];

const restaurants: Restaurant[] = [
  {
    slug: "demo",
    name: DEMO_RESTAURANT_NAME,
    avgCheckPerPerson: 24,
    menu: DEMO_MENU,
    timeZone: "America/Los_Angeles",
  },
];

export function getRestaurant(slug: string): Restaurant | null {
  return restaurants.find((r) => r.slug === slug) ?? null;
}
