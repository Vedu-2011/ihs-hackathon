# Phase 3 — Order while you wait

Read CLAUDE.md and docs/ARCHITECTURE.md (sections 4 step 3, 6, 9) first. Build on Phases 1–2;
don't restructure working code. No insights page or landing page yet.

## Why this matters
This is the money layer of the pitch: waiting time becomes sales, and tables turn faster because
food is started before the guest sits. The demo moment is a judge pre-ordering on their phone and
the order popping up on the host screen within ~2 seconds. Make that moment obvious and satisfying.

## Tasks
1. **Menu** in `src/lib/restaurants.ts`: 8–10 realistic items in two groups, Drinks and Starters,
   each with `id`, `name`, short `description`, `price` (USD). Use generic dish names only —
   no real restaurant or brand names.
2. **Data**: party `preorder` = list of `{ itemId, qty }` (ARCHITECTURE §6). Add a helper that
   computes the order total on the SERVER from the menu prices (never trust client prices).
3. **Guest route** `POST /api/r/[slug]/parties/[id]/preorder` — body `{ items: [{ itemId, qty }] }`.
   Validate: known itemIds only, qty 1–10, at most 20 line items. Allowed only while status is
   `waiting` (friendly 409 otherwise). Replaces the previous pre-order (so guests can edit).
   Store `preorderUpdatedAt`.
4. **Status page — "Order while you wait"** (only while `waiting`):
   - Collapsible section under the position/estimate, grouped menu, +/– quantity steppers with
     big tap targets, running total, "Send to kitchen" button with loading state.
   - After sending: a confirmation card "Your order will be ready when you sit down" listing
     items + total, with an "Edit order" option.
   - Once notified/seated, show the order read-only.
5. **Host dashboard**
   - Each party card shows its pre-order items and total.
   - When a party's pre-order is new or changed since the last poll, highlight that card
     (brief glow/pulse for ~4 seconds) and show a small toast "New pre-order from Alex — $14.50".
     This is a demo moment: make it clearly visible from across a room on a projector.
   - Header stat: "Pre-orders tonight: $X" (sum of pre-order totals for parties joined in the last
     12 hours that were seated or are still active — exclude walkaways).
6. Unit tests (vitest) for order validation and server-side total calculation.
7. `npm test`, `npm run build`, `npm run lint` pass. Commit "Phase 3: order while you wait".
   Codex review, fix real findings, push.

## How to test (report each result)
1. `npm test` passes; list new test names.
2. Reset demo. Join as "Alex" (2) on a phone-width window; open "Order while you wait".
3. Add 2 drinks + 1 starter → total matches menu prices; Send → confirmation card.
4. Host screen: Alex's card glows and the toast shows the right total within ~2s.
5. Edit the order (remove a drink) → host card updates and highlights again; total correct.
6. API: unknown itemId, qty 0, qty 11, and 21 line items → friendly 400s.
7. Notify Alex → status page shows READY and the order read-only; ordering API → 409.
8. Header "Pre-orders tonight" equals the sum; a walkaway's pre-order is NOT counted.
9. 375px phone view: menu, steppers and confirmation look clean and are easy to tap.
10. If Redis is configured: repeat steps 2–4 on the Vercel link with a real phone + laptop.
    Otherwise "NOT RUN — Redis not configured".

Finish with the summary, test results, and the HANDOFF block.
