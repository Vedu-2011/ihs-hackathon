# When the wait is wrong

Dec 24, 2026. What happens when LineLess tells a guest a wait and the wait turns out wrong.
**Every guest in the numbers below is simulated.** No restaurant has used this version.

## 1. What the app did before this change (commit 80dea2c)

Each case was acted out against the real routes with the clock moved (`src/lib/wrong-wait.test.ts`).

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
