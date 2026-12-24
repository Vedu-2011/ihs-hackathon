# When the wait is wrong

Dec 24, 2026. What happens when LineLess tells a guest a wait and the wait turns out wrong.
**Every guest in the numbers below is simulated.** No restaurant has used this version.

## 1. What the app did before this change (commit 80dea2c)

Each case was acted out against the real routes with the clock moved (`src/lib/wrong-wait.test.ts` as it was in commit `32e2980`).

| Case | The guest's page | The host's screen |
|---|---|---|
| Still waiting past the high end. Told "about 15–20 min", now 30 minutes in | "about 10–14 min". Nothing says the first range was wrong | "waited 30 min, about 10–14 min to go". Nothing marks the party |
| A table frees up much sooner. Told "about 15–20 min", a table is cleared after 4 | Drops to "about 8–10 min", then "A table is free now", then the green screen when called | The table is offered to a party that fits |
| The host seats someone from behind. Told "about 15–20 min" | Still #1. "A table is free now" turns into "about 20–27 min" with no reason given | Still first in the list. Nothing says they were passed over |
| One seating so far, so no pace to go on | "about 23–31 min", in the same words as any other range. 20 minutes later, the same range again | The same range |

So the place was always safe, and a sooner table was handled. The gaps are the late guest, and a range
that rests on a guess but doesn't say so.

## 2. The measure, frozen before it was run

Written Dec 24, 2026, before `range.mjs` was run on any night. Not blind for seeds 1 to 5: I had already published that 24% of
guests told a wait were called within 5 minutes of its midpoint. Seeds 6 to 10 had never been run.

- **Guests:** every simulated party that joined and was told a range. "A table is free now" is counted apart.
- **Real wait:** from joining to being called. A walk-in who was sat straight down: to being seated.
- **Inside:** low ≤ real wait ≤ high, exactly as shown. No slack. A second line gives 1 minute of slack.
- **Over:** longer than the high end. A guest who left without a table counts as over if they had already passed it.
  If they left before that, or the saved night doesn't say when, they are "unknown". They stay in the total.
- **Overrun:** minutes past the high end, for guests over who did get a table. I report the middle one and the worst one.
- **"A table is free now":** holds if they are called within 5 minutes, the rule already used in `SECURITY-CHECK.md`.
- **The second range:** what the page shows when a guest passes the top of the first one. It gets 1 minute of slack.
- **Nights:** seeds 1 to 5 as saved, and seeds 6 to 10, run once each. Both sets are reported, whatever they say.

**The rule for the fix, set now:** on seeds 6 to 10, if the second range holds for at least half of the late guests, the page shows
it. If it holds for fewer than half, the page says it can't tell how much longer, and shows no number.

## 3. What the simulated nights showed

`node e2e/long-night/range.mjs seed-6 seed-7 seed-8 seed-9 seed-10`, run Dec 24, 2026. The rules above did not change after the first run.
Three made-up restaurants, sped-up clock, stand-in database.

| Simulated guests told a range | New nights, seeds 6 to 10 | Saved nights, seeds 1 to 5 | All ten |
|---|---|---|---|
| Told a range | 512 | 442 | 954 |
| Called inside it | 53 (10%) | 35 (8%) | 88 (9%) |
| Called sooner | 309 (60%) | 247 (56%) | 556 (58%) |
| Ran over | 134 (26%) | 111 (25%) | 245 (26%) |
| Unknown | 16 (3%) | 49 (11%) | 65 (7%) |
| Middle overrun | 9.5 min | 9.0 min | 9.2 min |
| Worst overrun | 40.0 min | 59.0 min | 59.0 min |

- **One minute of slack hardly helps:** 11% inside over all ten nights.
- **"A table is free now" held for 1,081 of 1,093 (99%).** 10 ran over, 2 are unknown.
- **The second range was no better.** On the new nights 129 guests passed the top of a range. The range the app showed at that moment held,
  with a minute of slack, for 15 of them (12%). For 68 (53%) it ran over again. 25 of the 129 were walk-ins with no page of their own; for
  phone guests alone it was 12 of 104 (12%). Another 4 had been told a table was free, and it held for 1.
- **Not measured:** ranges given before two parties had been seated. No guest in the new nights was told one, and the older nights didn't save it.

So the range is much too narrow, and usually too long. This change does not fix that. It makes the page honest when it happens.
Widening it to fit these nights would only fit it to my own made-up guests. It needs real nights.

## 4. What changed

12% is fewer than half, so by the rule set above the page shows no new number.

| | Before | After |
|---|---|---|
| Guest told 15 to 20 minutes, now 30 minutes in | "about 10–14 min" | "Longer than we said. We said 15–20 min. We can't tell how much longer it will be. You still have your place in line." |
| Host, same guest | "waited 30 min, about 10–14 min to go" | A "10 min over" mark, and "waited 30 min, told 15–20 min" |

- The range a guest is told is now saved with their party. Before, only its midpoint was.
- A guest told "a table is free" is late after 5 minutes.
- A guest told a new range on a second try is late by the new one.
- The order of the line doesn't change, and nobody is removed. A guest who is passed over gets the same words once they are late, not before.
- Not marked: guests who joined before this version, the sample line's one-tap visitors, and anyone already called.
- A late guest whose table has just come free keeps these words until the host calls them. The host's map still offers them the table.
- Not changed: a range given when only one party has been seated still looks like any other range, until the guest passes the top of it.

Pictures: `docs/screenshots/wrong-wait/before` and `after`.
