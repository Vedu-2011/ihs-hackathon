# Phase 1 — Core live waitlist

Read CLAUDE.md, AGENTS.md and docs/ARCHITECTURE.md first. ARCHITECTURE.md is the source of truth.
This phase builds the core loop only. Do NOT build wait estimates, pre-ordering, insights,
the landing page, or the PIN yet — those are later phases.

## Goal
A guest joins the line on their phone, the host sees them appear, the host taps Notify,
and the guest's phone changes — across different devices, live on Vercel.

## Tasks
1. **Data layer** (`src/lib/store.ts`)
   - Party type exactly as in ARCHITECTURE.md section 6.
   - Use Upstash Redis (`@upstash/redis`). Read credentials from `KV_REST_API_URL` +
     `KV_REST_API_TOKEN`, OR `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (Vercel may use either).
   - If neither is set, fall back to an in-memory store and log one clear warning, so local dev works.
   - Functions: createParty, getParty, listParties(slug), updatePartyStatus, positionOf(party).
   - Position = 1-based rank among parties with status `waiting` or `notified`, ordered by joinedAt.
2. **Restaurant config** (`src/lib/restaurants.ts`) with one restaurant, slug `demo`.
   Use the name "Demo Bistro" as a placeholder constant — Vedhanth will choose the final fictional name.
3. **API route handlers** (validate every input; return friendly JSON errors with proper status codes):
   - `POST /api/r/[slug]/parties` — body `{ name, size }` (name 1–30 chars, size 1–8) → returns party.
   - `GET  /api/r/[slug]/parties/[id]` — party + current position.
   - `GET  /api/r/[slug]/queue` — all active parties for the host, in line order.
   - `POST /api/r/[slug]/parties/[id]/notify` — status → `notified`, set notifiedAt.
   - `POST /api/r/[slug]/parties/[id]/seat` — status → `seated`, set seatedAt.
   - `POST /api/r/[slug]/parties/[id]/remove` — status → `left`, leftReason `removed`, set leftAt.
   - Unknown slug or party → 404 with a friendly message.
4. **Join page** `/r/[slug]/join` — restaurant name, name input, party size picker (big tap
   targets 1–8), Join button with loading state. On success, go to the status page.
   Remember the party id in localStorage (wrapped in try/catch) so reopening the join page
   offers "You're already in line — view your spot".
5. **Status page** `/r/[slug]/status/[partyId]` — big position number ("You're #3 in line"),
   party name/size, polls every 2s while the tab is visible.
   States: waiting / notified (big "Your table is ready! Head to the host stand.") /
   seated ("Enjoy your meal!") / left ("You've left the line"). Party not found → friendly message.
6. **Host dashboard** `/host/[slug]` — polls every 2s. Header: restaurant name + "N parties waiting".
   One card/row per party: position, name, party size, time waited (live "12 min"), status badge,
   buttons Notify / Seated / Remove (buttons disabled while their request is in flight).
   Designed for a laptop/tablet; must still be usable at 375px. Include a QR code of the
   join URL (use `qrcode.react`) and the URL as text under it.
7. Run `npm run build` and `npm run lint`; fix everything. Commit: "Phase 1: core live waitlist".
   Push to origin main so Vercel deploys.

## How to test (do all of these and report each result)
1. Local: `npm run dev`. Open `/host/demo` in one window and `/r/demo/join` in another.
2. Join as "Alex", party of 2 → status page shows "#1"; host shows Alex within ~2s.
3. Join a second party in a private window → it shows "#2"; host shows both in order.
4. Host taps Notify on Alex → Alex's status page flips to the ready state within ~2s.
5. Host taps Seated on Alex → Alex shows "Enjoy your meal"; the second party moves to "#1".
6. Host taps Remove on the second party → it disappears from the host list; its page shows "left".
7. Join with an empty name or size 0 → friendly error, no crash.
8. Open `/r/demo/status/doesnotexist` and `/r/nope/join` → friendly not-found messages.
9. Phone view (375px): join and status pages look clean, buttons are easy to tap.
10. If Redis env vars exist: repeat steps 2–4 on the Vercel deployment with a real phone + laptop.
    If they don't exist yet: say so clearly as "NOT RUN — Redis not configured".

Finish with the summary, the test results, and the HANDOFF block.
