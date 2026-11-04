# Phase 7 — Tables, staff screen, food timing (on a BRANCH — main stays demo-safe)

Read CLAUDE.md and docs/ARCHITECTURE.md first. This lifts the feature freeze for ONE scoped phase.
Safety rules:
- Work on branch `phase-7-tables`. Never commit to or push `main` in this phase.
- Push the branch so Vercel builds a PREVIEW deployment; give Vedhanth the preview URL.
- Merge to main ONLY when Vedhanth explicitly says "merge" after testing the preview.
- Do not change the wait-estimate math, insights math, or any existing passing test's expectations.
- Keep the Phase 6 look (palette tokens, no hairline borders) on every new screen.

## Why
The track asks for "coordinating staff." Today the host has no idea when a table is actually free.
Add a busser/staff screen that marks tables freed and cleaned, and have the host dashboard suggest
the best waiting party for each freed table. Also give pre-orders an honest "food ready" time.

## Tasks
1. **Tables** in `src/lib/restaurants.ts` for White Crab: T1–T4 (2 seats), T5–T8 (4), T9–T10 (6), T11 (8).
   Table state in the store: `available` | `occupied` (partyId?, since) | `cleaning` (since).
   Works with Redis and the in-memory fallback. Reset demo sets a realistic mix: most tables
   `occupied`, two `cleaning`, one `available`. "Add sample guests" unchanged.
2. **Staff screen** `/staff/[slug]` (same PIN gate as host): a grid of big table tiles with number,
   seats and status in TEXT + color. Tap `occupied` → confirm "Guests left?" → `cleaning`.
   Tap `cleaning` → "Mark clean" → `available`. Made for a phone in a busser's hand (huge tap targets).
   Polls every 2s like the host page. Link to it from the host header ("Staff →").
3. **Host dashboard — tables strip**: compact tiles for all tables with status. When a table becomes
   `available`, highlight it and show a suggestion: "Table 5 (4 seats) is ready → Alex, party of 3".
   Best fit = first party in line order whose size ≤ seats and ≥ seats − 2; otherwise the first party
   that fits; otherwise "No one in line fits — keep for walk-ins". Button "Notify Alex for Table 5"
   = existing Notify + assigns `tableId` to the party (table stays `available` but reserved for them).
   Seated → table `occupied` with that party. Notify/Seat without a table must still work (manual).
4. **Guest READY screen**: if a table is assigned, show "Your table is ready — Table 5".
5. **Food timing for pre-orders**: add `prepMinutes` to every menu item (drinks 2–4, starters 8–14).
   The kitchen fires a pre-order when the party is Notified. Food ETA = longest prepMinutes in the order
   + 1 minute per other order already fired and not yet ready in the last 20 minutes (cap +8).
   - Status page before Notify: "Your order starts cooking when your table is ready (about N min)".
   - After Notify / seated: "Your food: ready in about M min" counting down, then "Food is ready".
   - Host card shows "Kitchen: ready in M min" for fired orders.
6. Update docs/ARCHITECTURE.md (sections 4, 5, 6) to describe tables, the staff screen and food timing.
7. Unit tests (vitest): table transitions, best-fit suggestion (incl. no-fit), food ETA math.
   `npm test`, `npm run build`, `npm run lint` pass. Commit on the branch, Codex review, push the branch.

## How to test (report each, on the PREVIEW URL)
1. All tests pass (list new ones); existing 67 unchanged and passing.
2. Reset demo → staff screen shows the realistic mix; host tables strip matches.
3. Join 3 parties (2, 3, 6). On staff screen mark a 4-seat table Guests left → Mark clean →
   host highlights it and suggests the party of 3 (not the party of 2).
4. "Notify … for Table N" → guest READY shows "Table N"; Seat → table becomes occupied.
5. Pre-order 1 drink + 1 starter → status shows the "starts cooking" line; after Notify a countdown
   appears on the phone and "Kitchen: ready in M min" on the host card.
6. Old flow still works: Notify + Seat with no table, leave, no-show, insights unchanged.
7. 375px (staff + status) and 1920px (host): readable, no hairline borders.
8. Full live demo dry run on the preview with Vedhanth's phone.
Then HANDOFF, including the preview URL, and WAIT for "merge".
