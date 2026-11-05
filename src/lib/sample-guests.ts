// "Add sample guests" on the host stand: 4 obviously made-up waiting parties so the
// presenter can show a realistic line even if only a few judges join.

import type { PreorderItem } from "./party";

export type SampleGuest = { name: string; size: number; minutesAgo: number; preorder?: PreorderItem[] };

// Seafood-pun first names (it's a crab restaurant), joined 2–15 min ago. Sizes 2, 2, 5, 6 so
// they never out-fit the demo's judges: a party of 7 still wins Table 11 (8 seats) and a party
// of 3 still wins Table 5 (4 seats).
export const SAMPLE_GUESTS: SampleGuest[] = [
  { name: "Sandy", size: 2, minutesAgo: 15 },
  {
    name: "Finn",
    size: 2,
    minutesAgo: 11,
    preorder: [
      { itemId: "lemonade", qty: 2 },
      { itemId: "crab-cakes", qty: 1 },
    ],
  },
  { name: "Coral", size: 5, minutesAgo: 6 },
  { name: "Marlin", size: 6, minutesAgo: 2 },
];
