export const MENU_GROUPS = ["Drinks", "Starters"] as const;
export type MenuGroup = (typeof MENU_GROUPS)[number];

export type MenuItem = {
  id: string;
  name: string;
  description: string;
  // USD. The server always computes order totals from these prices.
  price: number;
  group: MenuGroup;
  // Kitchen time once the order is fired (drinks 2–4, starters 8–14).
  prepMinutes: number;
};

export type TableDef = {
  id: string; // "T5"
  number: number; // 5
  seats: number;
};

export type Restaurant = {
  slug: string;
  name: string;
  // Used to put a dollar figure on walkaways (party size × this).
  avgCheckPerPerson: number;
  menu: MenuItem[];
  // IANA zone for insights ("busy at 7 PM" = 7 PM at the restaurant, not UTC).
  timeZone: string;
  tables: TableDef[];
};

// Fictional seafood restaurant used for the demo. Hard-coded (never in the store), with the
// env PINs, so the demo works exactly as it did before v2.
export const DEMO_SLUG = "demo";
export const DEMO_RESTAURANT_NAME = "White Crab";
export const DEMO_ONLY = "Sample tools only work on the demo restaurant.";

const DEMO_MENU: MenuItem[] = [
  { id: "lemonade", name: "House Lemonade", description: "Fresh-squeezed, lightly sweet", price: 4.5, group: "Drinks", prepMinutes: 2 },
  { id: "hibiscus-tea", name: "Iced Hibiscus Tea", description: "Brewed in-house, served over ice", price: 4, group: "Drinks", prepMinutes: 2 },
  { id: "cucumber-cooler", name: "Cucumber Mint Cooler", description: "Cucumber, mint, lime, soda", price: 5, group: "Drinks", prepMinutes: 4 },
  { id: "ginger-lime", name: "Ginger Lime Soda", description: "House ginger syrup, fresh lime", price: 4.25, group: "Drinks", prepMinutes: 3 },
  { id: "sparkling", name: "Sparkling Water", description: "Chilled bottle with lemon", price: 3, group: "Drinks", prepMinutes: 2 },
  { id: "crab-cakes", name: "Mini Crab Cakes", description: "Three lump-crab cakes, remoulade", price: 14.5, group: "Starters", prepMinutes: 14 },
  { id: "crab-rangoon", name: "Crab Rangoon", description: "Crispy wontons, sweet chili dip", price: 9, group: "Starters", prepMinutes: 10 },
  { id: "garlic-shrimp", name: "Garlic Butter Shrimp", description: "Sautéed shrimp, toasted bread", price: 12, group: "Starters", prepMinutes: 12 },
  { id: "chowder", name: "Clam Chowder Cup", description: "Creamy New England style", price: 7.5, group: "Starters", prepMinutes: 8 },
  { id: "calamari", name: "Crispy Calamari", description: "Lemon aioli for dipping", price: 11.5, group: "Starters", prepMinutes: 11 },
];

// White Crab's floor: T1–T4 seat 2, T5–T8 seat 4, T9–T10 seat 6, T11 seats 8.
const DEMO_TABLES: TableDef[] = [2, 2, 2, 2, 4, 4, 4, 4, 6, 6, 8].map((seats, i) => ({
  id: `T${i + 1}`,
  number: i + 1,
  seats,
}));

export const DEMO_RESTAURANT: Restaurant = {
  slug: DEMO_SLUG,
  name: DEMO_RESTAURANT_NAME,
  avgCheckPerPerson: 35,
  menu: DEMO_MENU,
  timeZone: "America/Los_Angeles",
  tables: DEMO_TABLES,
};

// Every other restaurant lives in the store: see restaurant-store.ts (server only).
