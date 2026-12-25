# Where every claim comes from

For the two write-ups ([DEVPOST.md](DEVPOST.md) says which one to paste), the gallery and the video. Names in `code` can be searched in the repo.

| Claim | Proof |
| --- | --- |
| 38 seconds to open a line | `e2e/human-pace.spec.ts`, 375 px and 1440 px, saved in `docs/test-runs/human-pace.txt`: 38.2 to 38.7 s on the final app code (`f498892`), middle 38.5 s; 37.9 to 38.3 s one build earlier. Runs on Dec 22 and 23 before that: 38.0 to 39.4 s. On an overloaded Mac it took up to 44.2 s. A script, not a person |
| About 37 of the 38 seconds are typing speed and pauses I set | Added up from `e2e/human-pace.spec.ts`: 36.8 seconds with its 25-character name and 2 menu items |
| About 53 seconds at 2 keys a second | Arithmetic, not a run: the script types 49 keys (25 + 24). At 0.5 seconds each instead of 0.2 that adds 14.7 seconds to 38.5 |
| One made-up restaurant at kickoff | `git show 6d1dd4b:src/lib/restaurants.ts` |
| Other links said "Restaurant not found" | `git show 6d1dd4b:src/app/r/[slug]/join/page.tsx`, and the live old site on Dec 23 |
| "Do NOT build" list | `git show 6d1dd4b:docs/ARCHITECTURE.md`, section 10 |
| No commits from Nov 4 to Dec 22 | `git log --all --since="2026-11-05 00:00" --until="2026-12-22 00:00"` shows nothing |
| 200 tests before, 571 now, 431 when the video was made | Saved outputs in `docs/test-runs/`: `unit-6d1dd4b.txt`, `unit-3ac7ea2.txt` and `unit-500a165.txt` |
| Two pretend nights, 421 parties, one server kill each: nobody lost, doubled or called twice | `e2e/long-night`, results `release-seed-1.json` and `release-seed-2.json`. Guests, patience and meals are my guesses, and the database is a stand-in |
| Two harsher nights, 16 crashes each, 31 extra spots | `release-rough-seed-1.json` (12) and `release-rough-seed-2.json` (19), same made-up guests |
| The same two nights after the fix, 0 extra spots | `retry-id-rough-seed-1.json` and `retry-id-rough-seed-2.json`. Same nights with the fix switched off: `no-retry-id-rough-seed-*.json` |
| 954 told a range: 9% called inside it, 58% sooner, 26% later, middle overrun about 9 minutes, worst 59 | `node e2e/long-night/range.mjs seed-1 seed-2 seed-3 seed-4 seed-5 seed-6 seed-7 seed-8 seed-9 seed-10`. Simulated guests. The other 7% are unknown. Rules and tables in [WRONG-WAIT.md](../docs/WRONG-WAIT.md) |
| "A table is free now" right 99% of the time | Same command: 1,081 of 1,093 called within 5 minutes |
| On those nights the pretend hosts worked from the app's own suggestions | `e2e/long-night`; "The pretend Friday night" in `docs/SECURITY-CHECK.md` |
| 378 of 1,776 called parties saw someone who joined later called first | `node e2e/long-night/compare.mjs 1 2 3 4 5 6 7 8 9 10`, the same ten nights. (177 of 856 in `docs/SECURITY-CHECK.md` is seeds 1 to 5.) The app suggests the best fit: `bestPartyFor` in `src/lib/tables.ts` |
| The page can't chime while the phone is locked or on another app | `src/hooks/use-polling.ts` stops asking while the page is hidden and asks again when it comes back |
| The new number held for 12% of late guests | Same command with seeds 6 to 10 only: 15 of 129, with a minute of slack |
| What a late guest and the host see | `src/components/tabletime/status-view.tsx`, `host-dashboard.tsx`, `src/lib/wrong-wait.test.ts`, `e2e/wrong-wait.spec.ts` |
| What Dick Larson of MIT wrote, and that I may quote him | His emails to me, Dec 24, 2026, not in this repo. He wrote about the idea and has not tested the app |
| One connection can add 60 made-up parties in 15 minutes, and the host takes them out in one go | `MAX_JOINS` in `src/lib/access.ts`; `src/lib/security-check.test.ts`, "made-up parties". On the public demo the limit is 300 |
| A second tap calls you to a table | `src/app/api/r/[slug]/parties/[id]/sample-call/route.ts`, `src/lib/sample-line.test.ts`, `e2e/one-tap.spec.ts` |
| The pictures on `/then-and-now` | November: the live site before v2, and commit `6d1dd4b` run on my computer. Now: this code run on my computer. `src/app/then-and-now/pictures/` |
| One tap joins a sample line | `src/lib/sample-line.ts`, `src/components/tabletime/sample-line-button.tsx`, `e2e/one-tap.spec.ts` |
| Name, tables, menu, PINs, QR sign | `src/app/start`, `src/app/sign`, `src/lib/create-restaurant.ts` |
| Drag, tap or keyboard seating | `src/components/tabletime/floor-map.tsx`, `src/hooks/use-pointer-drag.ts`, `e2e/table-map.spec.ts` |
| Spanish or English from the phone | `src/lib/i18n/`, `e2e/spanish-guest.spec.ts` |
| Alert arrives with the page closed | `src/lib/push.ts`, `public/` service worker, `e2e/service-worker.spec.ts`; two real pushes, 0.6 s and 1.4 s (filmed), in `docs/PATCH-NOTES.md` part 4. [VIDEO.md](VIDEO.md) says what is real in the video |
| 50 restaurants, 400 simulated guests, 22,950 answers, 0 mix-ups | `e2e/many-restaurants.spec.ts`, `src/lib/many-restaurants.test.ts`, table in `docs/TESTING.md` |
| 19,600 of those answers were one check | Table in `docs/TESTING.md`; step 5 in `e2e/many-restaurants.ts`: each of 400 guests looked up at the 49 other restaurants |
| The test can fail | `docs/TESTING.md`: the restaurant check was broken on purpose once and the test caught it |
| Owner PIN hole found and fixed | commits b126f70 and 966f79e, `src/lib/break-it.test.ts` |
| Signing in again gives no new PIN guesses; 10 tries, then 15 minutes | `src/lib/restaurant-access.test.ts`, `src/lib/access.ts`. The public demo has no lock on purpose |
| Wait: a free table if one fits, else recent seatings, shown as a range | `src/lib/wait.ts` gives free tables out in line order. `src/lib/estimate.ts`: average gap between the last 5 seatings, minus and plus 15%, never faster than 30-minute meals at every table, and never sooner than 30 minutes after a fitting table was taken. With fewer than 2 seatings it uses `FALLBACK_TURN_MINUTES`, 6 minutes |
| After 30 quiet days, a restaurant that never uses the table map gives a wait, not "a table is free" | `mapIsUsed` in `src/lib/wait.ts`; `src/lib/after-expiry.test.ts` and `e2e/after-expiry.spec.ts`, on a clock moved 31 days. Don't claim it for a place that uses the map for only some parties. Not seen at a real restaurant |
| Call yourself in the sample line | `src/components/tabletime/status-view.tsx`, `e2e/one-tap.spec.ts` |
| November data still loads | `src/lib/november-data.test.ts` |
| A promised table can't be given away by a late tap | `src/lib/break-it.test.ts` |
| Parties that gave up and the cost | `lostRevenue` in `src/lib/insights.ts`: people in parties that left x the owner's average spend |
| "Not enough data yet" until about 10 parties | `ENOUGH_PARTIES` in `src/components/tabletime/insights-dashboard.tsx` |
| Every change checks nobody else changed it | `replaceParty`, `updateParty` in `src/lib/store.ts` |
| Salted PIN hashes | `src/lib/restaurant-pins.ts` (scrypt). The demo's public PINs are env settings |
| Push address deleted when sent | `takePushTarget` in `src/lib/store.ts` |
| Refresh every 2 seconds | `POLL_MS` in the guest, host and staff screens |
| iPhone needs the Home Screen | `add-to-home` in `src/lib/table-alert.ts` |
| A new restaurant's tables all start as free | `docs/RELEASE.md` "Known limits". The page after sign-up warns the owner: `src/components/start/start-done.tsx` |
| What Bzz, TablesReady and Waitwhile offer | Their own pages, linked in the write-up, opened Dec 23, 2026. For Bzz that is its PeerPush listing. I have not used any of them |
| Did not place, next hackathon started | From my own records, not in this repo |

## On the live site

Checked Dec 23, 2026, about 6:05 AM PT, by looking only. The home page, `/start` and the sample join page are v2. The repo, the starting commit
and the patch notes on `main` open while signed out.

Not true there yet (looked again about 11:33 AM PT, same): the alert is off, because its two settings are missing (a guest's Home Screen file answers 404, which happens only then).

`/r/sunny-corner-cafe/join`, the link in the video, said "Restaurant not found" on Dec 23, 11:33 AM PT: nobody had opened that cafe there yet.
