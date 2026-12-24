# Security check and a long pretend night

Done Dec 23, 2026, after the main test (`docs/TESTING.md`), on branch `v2-security-check`. All of it ran on one Mac
against a local server and a small local stand-in for the database, never against the live site.
**No fix is applied.** Six are ready as patch files, so each one can be chosen on its own.

## The short version

- **Nobody gets into another restaurant.** Another restaurant's PIN, a forged cookie and another place's guest link all opened nothing.
- **The biggest real risk is fake guests.** One stranger with the join link can add 60 made-up parties in one go, and the quoted wait for two goes from 18–25 minutes to 294–397.
- **The app gets heavier every night,** because old parties are read again on every look at the line.
- **The pretend nights:** five nights, 1,028 parties, one server restart each. Nobody was lost, doubled or called twice.
- **When the server died in the middle of a save, guests did end up in line twice.** See finding 6.
- **Quoted waits were often wrong once there was a line.** 24% were within 5 minutes. Most were too long.

## Pick what goes in

From the branch you want to fix: `git apply docs/security-fixes/<name>.patch`. On the newest `v2-app`, use `2-old-parties-newest-v2-app` for the second one. All six can go in together. With all six on: 458 of 459 tests passed, and 496 of 497 on the newest `v2-app` (`175d628`). In the browser everything passed except one test, on both screen sizes. Both misses are the same rule, in finding 1. Two more browser tests timed out while the Mac was overloaded and passed when run alone. One pretend night (seed 1) ended the same way as without them, and no real guest was refused.

| Pick | Patch | What it does | Tested |
|---|---|---|---|
| Yes | `2-old-parties` | Screens read the last 24 hours plus 15 older parties (240 if few of those were seated), Insights reads only its own window | Its proof tests, and the full run with all six |
| Yes | `4-missed-alert` | A guest whose Notify answer got lost is still alerted | Its proof test, plus route, alert and break-it tests |
| Yes | `5-clean-logs` | Guest names and PIN hashes stay out of the error log | Same set |
| Yes | `6-page-headers` | Other sites can't show LineLess inside a frame | All four headers seen on a local server |
| Yes | `3-longer-pins` | New restaurants get 8-digit PINs. Old 6-digit ones keep working | PIN, access, create and proof tests |
| Your call | `1-fake-joins` | 15 joins per Wi-Fi per 15 minutes (now 60), and phones can't join once the line is at 20 or twice the tables | Breaks one existing rule on purpose, see finding 1 |

## Findings, worst first

Rated by what a stranger could really do. Tests are in `src/lib/security-check.test.ts` (A) and
`src/lib/security-check-store.test.ts` (B). A test named "TODAY" passes because the gap is open. Lines marked `FLIP`
change once it is fixed, and each patch already changes its own.

### 1. Fake guests can wreck the wait. HIGH
- **Who:** anyone with the join link, from anywhere. No PIN needed.
- **What happens:** 70 tries from one address, 60 let in. The quote for two went from 18–25 to 294–397 minutes. In an empty room, 10 fakes turned "table is free" into 50–68 minutes, and the host's suggestions offered all 10 tables to fakes before a real guest. After 15 minutes the same address gets 60 more. I found no way to remove many at once, so the host removes them one by one.
- **Test:** A, "made-up parties" (3 tests).
- **Fix:** `1-fake-joins`. Checking it showed the first version let 100 of 100 joins from 100 addresses in when they came at once, so I added a 10-second count per restaurant. Now 20 of 100 get in. (With people already waiting, a burst can still push the line past the limit, to about 40.) It makes this smaller, not impossible: 15 fakes still get in from one address, and a stranger can fill the online line so real guests must ask the host until the fakes are removed. In the busiest 15 minutes of the pretend nights one address sent 14 joins, so 15 is a tight limit.
- **Your choice:** the project's rule is that at least 40 guests on one Wi-Fi can join. It is checked in `break-it.test.ts` and `e2e/break-it.spec.ts` (which wants exactly 60), and both fail with this patch. Putting `MAX_JOINS` back to 60 does not solve it: the line limit then refuses the next real guest. So pick one: keep the rule and skip this patch, or take the patch and change those two tests.
- **Stronger, later:** a code on the host stand that changes each night and is needed to join.

### 2. Every look at the line reads every party ever. HIGH over time
- **Who:** nobody has to attack. Normal use does it, and fake joins speed it up.
- **What happens:** one look at an **empty** line reads 2.1 KB with no history, 34.9 KB after 100 old parties, 328.5 KB after 1,000 and 980.8 KB after 3,000. Screens ask every 2 seconds. Party records, with guests' names, are kept forever.
- **The bill:** even without history, one host look in the pretend night took about 7 database commands. One screen open for 5 hours is 9,000 looks, or about 63,000 commands. Upstash's free plan allows 500,000 a month ([pricing](https://upstash.com/pricing/redis)), so about 8 such screen-nights. I don't know which plan LineLess is on.
- **Test:** B, "old parties are never cleared" (2 tests).
- **Fix:** `2-old-parties`. The same look then reads 7.2 KB, whether there are 100 or 3,000 old parties. Worst case, when hardly any old party was seated (after a flood of fakes, say), it is about 90 KB until five are seated. Some older parties are still read because the wait checks whether the host uses the table map. Without them the next day's first guest could be told a table is free when it isn't. That can still happen if the last 240 parties hardly included anyone who was seated. Names are still kept. To end that too, give party records an expiry when they are saved (`EXPIRE`, 90 days) and remove the same ids from the line's list.

### 3. A patient attacker with many addresses can guess a PIN. MEDIUM
- **Who:** someone who rents many internet addresses. Not a bored guest.
- **What happens:** wrong PINs are counted per address only, so 100 of 100 guesses from 10 addresses were checked. Worked out from that, the chance of hitting one of the three PINs in a day is 0.29% with 1 address, 25% with 100 and 94% with 1,000.
- **A PIN that gets out can't be changed.** There is no way to do it in the app.
- **Tests:** A, "wrong PINs are only counted per address" and "a PIN that got out can't be changed".
- **Fix:** `3-longer-pins`. It only helps restaurants opened after it goes in: old 6-digit PINs keep working, with today's odds. With 8 digits the same sums give 0.29% with 100 addresses and 2.8% with 1,000. A total per restaurant would be worse: a stranger could then lock everyone out.
- **Fix for changing PINs (written, not built):** an owner-only `POST /api/r/[slug]/pins` that calls `makePins()` and `hashPins()`, saves with `replaceJson`, and shows the new PINs once. Signed-in tablets stop by themselves, because their cookie is signed with the old hashes.

### 4. The guest is called but never alerted. MEDIUM, no attacker needed
- **What happens:** if the database saves the Notify but its answer is lost, the guest is marked as called, 0 alerts go out, and the host reads "This party was already notified." The open guest page still updates. A closed one stays silent.
- **Test:** B, "the guest is called but never alerted". The same steps without the fault sent the alert.
- **Fix:** `4-missed-alert`. It also covers a Notify without a table, and two hosts tapping at once still send one alert. It relies on the database's KEEPTTL option (Redis 6 or later), which I tried only on the local stand-in, not on the real database.

### 5. Anyone can wipe the public demo during judging. MEDIUM this week, LOW otherwise
- **What happens:** the demo's owner PIN is printed on purpose, and it can reset the line while a judge is using it. The printed host PIN also shows any name typed there.
- **Tests:** A, "the public demo" (2 tests).
- **Fix (written, not built):** in `reset/route.ts`, keep parties who joined in the last 10 minutes. That also stops your own quick resets, so it is your call.

### 6. A guest can be in line twice if the server dies at the wrong moment. LOW to MEDIUM
- **What happens:** the join is saved, the answer never arrives, the guest taps Join again. In two rough nights with 16 kills each this made 12 and 17 extra spots in line. The host sees the same name twice and has to remove one.
- **Test:** `e2e/long-night`, `NIGHT_MODE=rough`.
- **Fix (written, not built):** the join page makes one random key per visit and sends it with every try. The server saves `join:<slug>:<key>` with the party id for 15 minutes, only if it isn't there yet, and answers a repeat with the same party.

### 7. A guest on the Wi-Fi can lock out a new tablet. LOW to MEDIUM
- **What happens:** after 10 wrong PINs from the restaurant's Wi-Fi, the right PIN on a new or signed-out tablet is refused for 15 minutes, again and again. A tablet signed in today keeps working for 16 hours.
- **Test:** A, "keep a new or signed-out tablet locked".
- **Fix:** no code change yet: sign tablets in before opening. Don't raise `MAX_WRONG_PINS`: any restaurant that still has 6-digit PINs would get easier to guess (at 50 tries, 100 addresses would have a 76% chance a day, up from 25%).

### 8. Names and PIN hashes can land in the server log. LOW
- **Who:** only someone who can already read the logs, and only when the database refuses a request.
- **Test:** B, "the server log then holds the guest's name". **Fix:** `5-clean-logs`.

### 9. No speed limit on reading. LOW
- **What happens:** 300 rounds of wait, party and pre-order requests from one address, none refused. That can run up the database bill.
- **Guest links:** at 1 guess a second, hitting any one of 200 links takes about 135 years. At 1,000 a second, about 49 days. Links to old parties keep working too, so with 3,000 parties on record that drops to about 3 days.
- **Tests:** A, "guest links". **Fix (written, not built):** a per-address limit in the Vercel firewall on `/api/r/*`, or 10-letter ids in `newId()`.

### 10. Other sites can show LineLess inside a frame. LOW
- **What happens:** the pretend night's server sent no `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options` or `Referrer-Policy`. **Fix:** `6-page-headers`.

### 11. Small ones. LOW
- **Staff can take a called party out of line,** because `/tables` shows its id and `/leave` needs no PIN (A, last test). Fix: leave `partyId` out for the staff role.
- **One party can hold two tables** if the server dies mid-seat and the host then picks another table (B, last test). Fix: in `seat/route.ts`, free any other table with the same `partyId`.
- **A Seat whose answer is lost** is saved once, but the host reads "This party is no longer in line." (B). Fix: if the saved party is already seated at that table, answer 200.
- **Read, not tested:** anyone can open a line under a real restaurant's name, and a seated party can't be moved to another table.

### Tried, and it held
Another restaurant's PIN, cookie or guest link. Alerts can only be sent to the browsers' own push services (read in `push.ts`; `docs/TESTING.md` has the earlier tests).

### Not settled
- `e2e/many-restaurants` can fail by chance: it searches answers for marks like `q012z`, and a random guest id once contained `q445z`. Only 000 to 049 exist, so nothing leaked. Making it look only for real marks would fix it.
- The patches were run against my database stand-in, not a real Upstash database.
- `NEEDS-VEDHANTH.md` says eight newer Next.js notices need 16.5.2 or newer. This branch has 16.4.5. `npm audit` and GitHub's list showed me none for it. I can't say which is right.
- Vercel's docs say visitors can't fake their address, which the limits rely on. I did not test that on the live site.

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

**The restart was too gentle.** In those five nights it never left anything half-saved. (In an extra night with longer meals it once put a guest in line twice, as in finding 6. That didn't happen when I ran the same night again.) So I added rough nights with 16 kills each, every one aimed at a save. Two nights, 421 parties, 32 kills: 29 extra spots in line (finding 6), and twice something was saved but the person saw an error. After the pretend host removed the extra spots, nobody was lost, at two tables or called twice. No kill landed on a Notify save and one landed on a Seat save, so findings 4 and 11 rest on the smaller tests.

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
node e2e/long-night/compare.mjs 1 2 3 4 5
```

Results are in `e2e/long-night/results/`. `all-fixes-seed-1.json` is the night with all six patches on. `seed-99.json` is a trial run from before the driver was finished, and isn't counted anywhere. It also shows server errors on Insights: my pretend clock caused those, not the app.
