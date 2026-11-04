// "Add sample guests" on the host stand: 4 obviously made-up waiting parties so the
// presenter can show a realistic line even if only a few judges join.

import type { PreorderItem } from "./party";

export type SampleGuest = { name: string; size: number; minutesAgo: number; preorder?: PreorderItem[] };

// Seafood-pun first names (it's a crab restaurant), mixed sizes, joined 2–15 min ago.
export const SAMPLE_GUESTS: SampleGuest[] = [
  { name: "Sandy", size: 2, minutesAgo: 15 },
  {
    name: "Finn",
    size: 4,
    minutesAgo: 11,
    preorder: [
      { itemId: "lemonade", qty: 2 },
      { itemId: "crab-cakes", qty: 1 },
    ],
  },
  { name: "Coral", size: 3, minutesAgo: 6 },
  { name: "Marlin", size: 6, minutesAgo: 2 },
];
