# Phase 2 — Honest wait times, READY moment, walkaways, host PIN, demo reset

Read CLAUDE.md and docs/ARCHITECTURE.md (sections 4, 6, 7, 11) first.
Build on Phase 1 — do not restructure what already works. No pre-ordering, insights,
or landing page yet.

## Tasks
1. **Wait estimate** — `src/lib/estimate.ts`, a PURE function implementing ARCHITECTURE §7 exactly:
   - turnInterval = average minutes between the last 5 `seatedAt` events in the last 12 hours
     for this restaurant (needs ≥2 seated events; otherwise fallback 6 min).
   - size factor 1–2 ×0.9, 3–4 ×1.0, 5–6 ×1.3, 7–8 ×1.6.
   - estimate = position × turnInterval × sizeFactor; range = ±15%, whole minutes, minimum 1.
   - Add vitest (dev dependency) + `npm test` with unit tests for: fallback with no history,
     average of last 5 intervals, each size factor, range rounding, minimum 1.
2. **Use the estimate everywhere**
   - Join page: before joining, show "Current wait: about X–Y min" for the selected party size
     (updates when the size changes).
   - On join, store `quotedMinutes` = midpoint of the range.
   - Status page: "You're #3 · about 12–16 min" + a progress bar (how far the party has moved
     from its starting position toward #1). Updates on every poll.
   - Host dashboard: show each party's current estimate.
3. **READY moment** (status `notified`) — full-screen, high-contrast "Your table is ready!"
   with "Please head to the host stand", plus a running "notified X min ago".
   On the transition to notified: `navigator.vibrate([300,150,300])` if supported, and a short
   chime with the Web Audio API (only if the guest has interacted with the page; never throw).
4. **Guest can leave** — "I can't wait anymore" button on the status page → confirm dialog →
   new guest route `POST /api/r/[slug]/parties/[id]/leave` → status `left`, `leftReason: "self"`.
5. **Walkaways on the host side**
   - Notified parties show a timer; it turns red after 10 minutes.
   - Replace the single Remove with: **No-show** (only for notified parties → `left`/`no_show`)
     and **Remove** (`left`/`removed`, for mistakes).
   - Header stats: "Waiting now: N", "Avg wait tonight: X min" (joined→seated for parties seated
     in the last 12h), "Walkaways tonight: N (≈ $X lost)" where walkaways = `left` with reason
     `self` or `no_show`, and $ = size × avgCheckPerPerson from restaurants.ts (add it: $24).
6. **Host PIN**
   - Env var `HOST_PIN`. If missing: in development use "1234" and log a warning; in production
     host endpoints return a friendly 500 "Host PIN not configured".
   - `/host/[slug]` shows a PIN screen first; the PIN is kept in sessionStorage (try/catch) and
     sent as an `x-host-pin` header. Wrong PIN → friendly error, stays on the PIN screen.
   - Protect: queue GET, notify, seat, remove, no-show, reset. Guest routes stay open.
7. **Reset demo** — host button "Reset demo" → confirm dialog → `POST /api/r/[slug]/reset`
   (PIN-protected) deletes all parties for that restaurant. Works for both Redis and in-memory.
8. Add `HOST_PIN` to `.env.local` (pick a 4–6 digit value and TELL Vedhanth what it is in the
   summary, NOT in the handoff). Remind him to add the same `HOST_PIN` in Vercel → Settings →
   Environment Variables.
9. `npm test`, `npm run build`, `npm run lint` all pass. Commit "Phase 2: honest wait times,
   ready moment, walkaways, PIN, reset". Run the Codex review, fix real findings, push.

## How to test (report each result)
1. `npm test` passes; list the test names.
2. Fresh demo (Reset): join a party of 2 → join page showed "about 5–6 min"-style range before
   joining (fallback 6 min × 0.9); status page shows #1 with a range.
3. Join 3 more parties (sizes 4, 6, 8) → each shows a larger estimate; host shows estimates.
4. Seat two parties a minute or so apart → remaining estimates change (turnInterval now from
   real seated times).
5. Notify a party → guest page goes full-screen READY; "notified X min ago" counts up.
6. Guest taps "I can't wait anymore" → confirm → page shows left; host walkaway count +1 and
   $ lost increases by size × $24.
7. Notify another party, then No-show → walkaways +1. Remove a party → walkaways unchanged.
8. Host page with wrong PIN → error; right PIN → dashboard. `curl` the queue API without the
   header → 401 friendly JSON.
9. Reset demo → host list empty, stats back to zero.
10. 375px phone view: status page + READY screen look great.
11. If Redis is configured: repeat 2, 5 and 6 on the Vercel link with a real phone + laptop.
    Otherwise "NOT RUN — Redis not configured".

Finish with the summary, test results, and the HANDOFF block.
