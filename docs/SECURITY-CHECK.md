# Security check and a long pretend night

First check Dec 23, 2026, second one Dec 24. Everything ran on my own computers against a local server and a small local
stand-in for the database, never against the live site.

## What was checked and fixed

Each fix has a test that fails when the fix is taken out. I took them out one at a time to be sure. The tests are in
`src/lib/security-check.test.ts` and `src/lib/security-check-store.test.ts`, on the real route handlers.

| What | Now |
|---|---|
| Made-up parties in the line | The host picks several and removes them in one go. The latest ones are listed first |
| Many addresses joining at once | A short limit for the whole restaurant: 150 joins in five minutes. When it is half full, connections that already sent several joins wait first, so a guest on their own phone still gets in. It ends by itself, or as soon as the host removes the made-up parties. 40 real guests on one Wi-Fi still all get in |
| Guessing a PIN | New PINs have 8 digits (`09d1466`). Wrong tries count per address and also add up for the whole restaurant |
| A PIN that got out | The owner makes a new one in the settings. The old one stops at once, on every device, even for somebody signing in at that very moment |
| A guest on the Wi-Fi types wrong PINs to lock the host out | A tablet that signed in once stays known for 30 days and keeps working |
| Guests' names kept for good | A party's record deletes itself 30 days after joining, on the demo after one day |
| Every look at the line read every party ever | Screens read the last 24 hours plus a few older parties (`8d1b3a7`) |
| Reading in a loop, and very large requests | A limit per address, and at most 64 KB per request |
| Guessing a guest's link | The link has 16 random letters and numbers |
| Called but never alerted, when the database's answer is lost | The host's second tap sends the alert, once (`72d667a`) |
| In line twice after a lost answer | The same try gives the same party (`c51bfcb`, `1b37172`, `e22cb02`, `a104b00`) |
| One party at two tables after a crash | The half-saved table lets go within 30 seconds (`c51bfcb`) |
| Staff screens held the id that opens a guest's page | They get the name and party size only (`c51bfcb`) |
| Any visitor could wipe the demo while a judge used it | Reset demo keeps everyone who joined in the last 10 minutes (`5d299ca`) |
| Names and scrambled PINs in the error log | Kept out (`2fd11f0`, `05656da`) |
| Other sites showing LineLess in a frame | Refused (`c7e299a`) |

Tried, and it held from the start: another restaurant's PIN, a forged cookie, and another restaurant's guest link opened nothing.

**Not tested:** the live site and the live Upstash database.

## Break-in tests

On Dec 24, 2026 testers who did not write the fixes tried to break into a local copy with made-up data — never the
live site, which they were told to leave alone. They got the code, a local address and a list of things to try, not
my opinion of what was safe.

- Round 1 found one way in: a sign-in sent at the exact moment the owner changed that PIN could keep the old PIN
  working. I tied the signed-in device to the exact PINs it was checked against, and added a test that fails without
  the fix.
- Round 2, with two new testers, tried 73 things — forged and swapped cookies, another restaurant's PIN, script in
  every field, cross-restaurant reads and writes, floods, a made-up alert address, and odd and oversized input — and
  found no way in.

This is what two rounds of testing found, not a promise that nothing is left.

## The pretend Friday night

Three restaurants with 8, 15 and 25 tables, 5 PM to 10 PM, until the line was empty. Two hosts worked from the app's
own suggestions, one with a screen 30 seconds old. The owner added a table and removed one. The server was killed and
restarted once, between 7:15 and 7:45 PM. The five seeds were picked before the first run.

**Pretend:** the guests, their patience and their meal lengths are my guesses, and the database is a stand-in, not a real Redis.
**Real:** the built app, its routes and its database client.

| Checked every 30 pretend seconds | 5 nights, 1,028 parties |
|---|---|
| Lost from the line | 0 |
| In line twice, or at two tables | 0 |
| Two parties at one table | 0 |
| Called twice (856 were called) | 0 |
| Walk-outs and no-shows counted right by the app | 15 of 15 restaurant-nights |

871 were seated, 65 didn't show, 51 gave up waiting, 41 saw the wait and didn't join.

**Would the checks notice?** For these three, yes. In a control night I removed a guest, called one again and put one at a second table. All three were caught.

**The restart was too gentle.** In those five nights it never left anything half-saved. (In an extra night with longer meals it once put a guest in line twice. That didn't happen when I ran the same night again.) So I added rough nights with 16 kills each, every one aimed at a save. Two nights, 421 parties, 32 kills: 29 extra spots in line (fixed since), and twice something was saved but the person saw an error. After the pretend host removed the extra spots, nobody was lost, at two tables or called twice. No kill landed on a Notify save and one landed on a Seat save, so those two rest on the smaller tests.

### Again with the fixes on

Same evening, on `v2-app` with that day's fixes in. Same made-up guests as seeds 1 and 2 above.

| | 2 normal nights | 2 rough nights |
|---|---|---|
| Parties | 421 | 421, the same ones |
| Server kills | 2 | 32 |
| Lost, at two tables, or called twice | 0 | 0 |
| Extra spots in line (fixed the day after) | 0 | 31 (12 and 19) |

- **Waits, 353 called parties:** of 186 told "table is free", 99% were called within 5 minutes of the 1 minute I count for that. Of 167 told a wait, 24% were within 5 minutes and 65% were called sooner than the range. That is the same as before: no fix here touches the wait.
- **The first rough run failed one check,** "phone disagrees with the host's screen". The mistake was most likely in my test: it removed an extra spot, then compared the phone with a screen read before that. It now reads the screen again. I ran that part of the night 18 more times. The same situation came up once, and phone and screen agreed. The first run is saved as `release-rough-seed-1-first-run.json` and is not counted above.
- **The control night** still caught all three planted mistakes.

### Quoted waits next to the real ones

I ran these five nights twice, because the pretend-night program changed a little after the first time. The table is the second run. The first gave 21% within 5 minutes, 63% sooner and 28% later. Two hosts tapping at once never land in exactly the same order, so small differences are normal.

Real = from joining until called. People who gave up are left out, so the real waits look a bit shorter than they were.

| Told | Parties | Middle quote | Middle real wait | Within 5 min | Sooner than quoted range | Later than range |
|---|---|---|---|---|---|---|
| "Table is free" | 502 | 1 | 0.5 | 99% | – | 2% |
| A wait | 354 | 20 | 11.5 | 24% | 62% | 27% |
| … 0–15 min | 135 | 10 | 8.5 | 42% | 46% | 44% |
| … 16–30 min | 122 | 23 | 11.5 | 17% | 66% | 20% |
| … 31+ min | 97 | 42 | 17 | 6% | 80% | 11% |
| … party of 5 or more | 66 | 23 | 22.5 | 17% | 47% | 45% |

- **"Your table is free" can be trusted. Longer quotes can't yet.** Most are too long, which can send people away: in the pretend nights 41 parties left after reading the wait, by my guess of how patient people are.
- **Big parties get the bad surprise.** 41% of those told a wait were called more than 10 minutes late.
- **People get passed over.** 177 of 856 called parties saw someone who joined later called first. One was passed 30 times. The app suggests the party that fits the table best, not the one waiting longest.
- **Don't quote the app's own accuracy number as proof.** Insights said 44% to 91% on these nights, because it also counts the easy "table is free" guests.
- **Does it depend on my guess about meals?** Two more nights with meals a quarter longer looked the same: 172 parties, middle quote 26, middle real wait 16, 19% within 5 minutes and 67% sooner than the range.
- **Possible fixes, not built or tested:** count only the parties ahead who want the same size of table, and after two pass-overs suggest the longest-waiting party that fits.

## Run it again

```
npx vitest run src/lib/security-check --reporter=verbose --silent=false
npm run build
NIGHT_SEED=1 npx vitest run -c e2e/long-night/vitest.config.ts --silent=false     # NIGHT_MODE=rough or control
node e2e/long-night/compare.mjs 1 2 3 4 5                      # before the fixes
node e2e/long-night/compare.mjs release-seed-1 release-seed-2  # with them
```
Add `NIGHT_LABEL=release-` to save a rerun next to the older results.

Results are in `e2e/long-night/results/`. `all-fixes-seed-1.json` is a night with an earlier, tighter join limit that was never released. `seed-99.json` is a trial run from before the driver was finished, and isn't counted anywhere. It also shows server errors on Insights: my pretend clock caused those, not the app.
