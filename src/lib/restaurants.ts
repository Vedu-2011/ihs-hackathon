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

// Fictional seafood restaurant used for the demo.
export const DEMO_RESTAURANT_NAME = "White Crab";

const DEMO_MENU: MenuItem[] = [
  { id: "lemonade", name: "House Lemonade", description: "Fresh-squeezed, lightly sweet", price: 4.5, group: "Drinks" },
  { id: "hibiscus-tea", name: "Iced Hibiscus Tea", description: "Brewed in-house, served over ice", price: 4, group: "Drinks" },
  { id: "cucumber-cooler", name: "Cucumber Mint Cooler", description: "Cucumber, mint, lime, soda", price: 5, group: "Drinks" },
  { id: "ginger-lime", name: "Ginger Lime Soda", description: "House ginger syrup, fresh lime", price: 4.25, group: "Drinks" },
  { id: "sparkling", name: "Sparkling Water", description: "Chilled bottle with lemon", price: 3, group: "Drinks" },
  { id: "crab-cakes", name: "Mini Crab Cakes", description: "Three lump-crab cakes, remoulade", price: 14.5, group: "Starters" },
  { id: "crab-rangoon", name: "Crab Rangoon", description: "Crispy wontons, sweet chili dip", price: 9, group: "Starters" },
  { id: "garlic-shrimp", name: "Garlic Butter Shrimp", description: "Sautéed shrimp, toasted bread", price: 12, group: "Starters" },
  { id: "chowder", name: "Clam Chowder Cup", description: "Creamy New England style", price: 7.5, group: "Starters" },
  { id: "calamari", name: "Crispy Calamari", description: "Lemon aioli for dipping", price: 11.5, group: "Starters" },
];

const restaurants: Restaurant[] = [
  {
    slug: "demo",
    name: DEMO_RESTAURANT_NAME,
    avgCheckPerPerson: 35,
    menu: DEMO_MENU,
    timeZone: "America/Los_Angeles",
  },
];

export function getRestaurant(slug: string): Restaurant | null {
  return restaurants.find((r) => r.slug === slug) ?? null;
}
