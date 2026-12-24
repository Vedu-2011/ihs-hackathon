# Architecture — Live Restaurant Waitlist (working name: TableTime)

Track: **1. Hospitality & Tourism Tech** — "managing wait times, coordinating staff,
handling guest requests ... improves daily operations and guest experience."

## 1. Problem
Busy local restaurants run waitlists on paper or by memory. Hosts guess wait times
("about 20 minutes"), guests stand around the door with no idea where they are in line,
many give up and leave — and the owner never finds out how much money walked out the door.

## 2. Target user
- **Primary buyer:** owners of small/medium sit-down restaurants (10–40 tables) with weekend waits.
- **Daily users:** the host at the front stand; guests waiting for a table.

## 3. Solution in one sentence
A no-download waitlist that gives guests an honest live wait time, lets them order while they
wait, and shows the owner exactly how much revenue long waits are costing them.

## 4. Demo flow (THE most important section — everything must serve this)
1. Pitch slide shows a QR code. Judges scan it → **Join page** → enter name + party size → Join.
2. Their phone shows the **Status page**: "You're #3 · about 12–16 min", updating live.
3. One judge opens the menu on the Status page and **pre-orders** a drink → it appears on the
   **Host dashboard** (on the laptop/projector) within ~2 seconds.
4. A busser taps **Guests left → Mark clean** on the **Staff screen**; the host dashboard
   highlights the freed table and suggests the best-fitting party ("Table 5 (4 seats) is ready →
   Alex, party of 3"). Presenter taps **"Notify Alex for Table 5"** → the judge's phone flips to a
   full-screen "Your table is ready!" with "Table 5" and vibration, and the kitchen starts their
   pre-order (the phone counts down "Your food: ready in about M min").
5. Presenter switches to **Owner Insights**: peak hours, average wait, and the headline card
   "Last 7 days: 23 walkaways ≈ $2,415 lost revenue".

## 5. Screens / routes
| Route | Who | Purpose | Key elements |
|-------|-----|---------|--------------|
| `/` | Judges / owners | Landing page | Product pitch, "Try the demo" button, QR code to the join page |
| `/r/[slug]/join` | Guest | Join the line | Restaurant name, name field, party size picker (1–8), Join button, current wait shown before joining |
| `/r/[slug]/status/[partyId]` | Guest | Live status | Position in line, wait range, progress bar, "Order while you wait" menu ("starts cooking when your table is ready, about N min"), "I can't wait anymore" (leave) button, full-screen READY state with the assigned table and a food countdown |
| `/host/[slug]` | Host | Run the line | PIN gate; tables strip (every table's status) with a best-fit suggestion per free table and "Notify … for Table N"; list of parties (name, size, time waited, estimate, pre-order items, assigned table, "Kitchen: ready in M min"); actions Notify / Seated / Remove; header stats (waiting now, avg wait tonight); links to Staff and Insights; QR code for the join link |
| `/staff/[slug]` | Busser / staff | Free up tables | Same PIN gate as the host; big table tiles (number, seats, status in text + color); occupied → "Guests left?" → cleaning; cleaning → "Mark clean" → available; polls every 2s |
| `/insights/[slug]` | Owner | Business insights | Headline lost-revenue card, walkaways count, avg wait by hour chart, busiest hours, pre-order revenue; labelled "Sample week + live data" |

Demo restaurant slug: `demo`. Restaurant name: **ASK VEDHANTH** (must be clearly fictional).

## 6. Data
**Party**
- `id` (short random id), `restaurantSlug`, `name`, `size` (1–8)
- `status`: `waiting` → `notified` → `seated`, or → `left`
- `leftReason`: `self` (guest tapped leave) | `no_show` (host removed after notify) | `removed`
- `joinedAt`, `notifiedAt`, `seatedAt`, `leftAt` (ISO timestamps)
- `quotedMinutes` (estimate shown at join time — used later to measure accuracy)
- `preorder`: list of `{ itemId, qty }`
- `tableId`: table the host notified them for (null = notified/seated without a table, the manual flow)
- `foodReadyAt`: when the kitchen expects their pre-order (set at Notify, when the kitchen fires it)

**Table** (config in code; state stored per restaurant)
- White Crab: T1–T4 seat 2, T5–T8 seat 4, T9–T10 seat 6, T11 seats 8
- State: `available` | `occupied` (partyId if known, since) | `cleaning` (since)
- Staff: occupied → cleaning ("Guests left") → available ("Mark clean"). Seating a party that was
  notified for a table makes it `occupied` by them. An available table is "held" while a notified
  party has it as `tableId`. Reset demo restores a realistic floor: most tables occupied, two
  cleaning, one available.
- **Best-fit suggestion** for a free table: among waiting parties (not already promised a table)
  that fit with at most 2 empty seats, the one leaving the fewest empty seats (ties → first in
  line); otherwise the first party that fits; otherwise "No one in line fits — keep for walk-ins".

**Food timing**: every menu item has `prepMinutes` (drinks 2–4, starters 8–14). The kitchen fires a
pre-order when the party is notified. Food ETA = longest `prepMinutes` in the order + 1 minute per
other order fired in the last 20 minutes that isn't ready yet (capped at +8).

**Restaurant config** (in code, `src/lib/restaurants.ts`): name, slug, avgCheckPerPerson
($35 for the seafood demo restaurant), menu (8–10 realistic items with prices and prep times, grouped Drinks / Starters),
tables (number + seats), host PIN from env var.

**Walkaway** = a party whose status ends as `left` before being seated.
**Lost revenue** = sum over walkaways of `size × avgCheckPerPerson`.

## 7. Honest wait estimate (simple + explainable)
- `turnInterval` = average minutes between the last 5 "seated" events tonight.
  Fallback when there's no history yet: 6 minutes.
- Party-size factor: 1–2 people ×0.9, 3–4 ×1.0, 5–6 ×1.3, 7–8 ×1.6 (big tables free up less often).
- Estimate for a party = `(position) × turnInterval × sizeFactor`, shown as a range
  (estimate −15% to +15%, rounded to whole minutes, minimum 1).
- Recomputed on every poll, so it moves as the line moves.

## 8. External services
- **Upstash Redis** (free tier) via Vercel → Storage — shared state across all phones/laptops.
  Needed because Vercel serverless functions don't share memory.
- **Local fallback:** if Redis env vars are missing, use an in-memory store so local dev never blocks.
- **Live updates:** polling every 2 seconds, only while the tab is visible. No websockets.
- **QR codes:** generated in the browser (e.g. `qrcode.react`), no external API.
- No AI APIs, no SMS, no payments — nothing that can cost money or fail on stage.

## 9. The "wow" moments
1. Judges join the line on their own phones and watch their position move live.
2. A judge's pre-order appears instantly on the host screen.
3. "Your table is ready!" flips on a judge's phone the moment the presenter taps.
4. The lost-revenue headline on Owner Insights.

## 10. Out of scope (do NOT build)
User accounts/sign-up, multiple real restaurants, SMS/texting, real payments, table floor maps,
reservations, staff scheduling, native apps.

## 11. Risks + backup plans
| Risk | Backup |
|------|--------|
| School Wi-Fi blocks or is slow | Hotspot from phone; pre-recorded screen video of the full demo flow |
| Judges' phones can't scan QR | Short URL printed on the slide |
| Someone messes with the host screen | Host dashboard behind a PIN |
| Demo data gets messy from rehearsals | "Reset demo" button on host dashboard (PIN-protected). Anyone who joined in the last 10 minutes keeps their spot |
| Redis free-tier limits | Poll only when tab visible; 2s interval |

## 12. Build phases
| Phase | Scope | Target |
|-------|-------|--------|
| 1 | Data layer + Join + Status (position) + Host dashboard (notify/seat/remove) + live polling | Tue evening |
| 2 | Honest wait estimate, READY screen (vibrate/sound), leave button, walkaway tracking, PIN, reset demo | Tue evening |
| 3 | Order while you wait (menu + pre-order shown on host) | Tue night |
| 4 | Owner Insights (seeded sample week + live data) + landing page with QR | Tue night |
| 5 | Polish, mobile check, error states, demo dry-run | Wed before 6 PM |
