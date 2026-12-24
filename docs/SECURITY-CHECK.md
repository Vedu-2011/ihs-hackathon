# Security check and a long pretend night

Done Dec 23, 2026, after the main test (`docs/TESTING.md`). All of it ran on one Mac against a local server and a small
local stand-in for the database, never against the live site.

## What is fixed now

Fixes 2 to 6 are in on `v2-app` since Dec 23, evening. Fix 1 is left out on purpose. The findings below say what was true **before** the fixes, and each one ends with what was done.

| Finding | Fix | State | Commit |
|---|---|---|---|
| 1. Fake guests | A tighter join limit | **Left out.** It would block a full restaurant on one Wi-Fi. A stranger with the join link can still add fake parties | – |
| 2. Every party ever is read | Screens read the last 24 hours plus a few older parties | In | `8d1b3a7` |
| 3. PINs can be guessed | 8-digit PINs for new restaurants | In | `09d1466` |
| 4. Called but never alerted | The host's second tap sends the alert, once | In | `72d667a` |
| 5. Anyone can wipe the demo | Reset demo keeps people who joined in the last 10 minutes | In | `5d299ca` |
| 8. Names in the log | Kept out | In | `2fd11f0` |
| 10. Shown inside other sites | Page headers | In | `c7e299a` |
| 6. In line twice after a lost answer | The same try gives the same party | In | `c51bfcb`, `1b37172`, `e22cb02`, `a104b00` |
| 11, first three. Staff and guest ids, two tables, a lost Seat answer | See [STRICT-REVIEW.md](STRICT-REVIEW.md) | In | `c51bfcb` |
| 7, 9 and the rest of 11 | | Still open | – |

**Does fix 4 work on Upstash?** It uses `SET … KEEPTTL`, which [Redis added in version 6.0](https://redis.io/docs/latest/commands/set/).
[Upstash says](https://upstash.com/docs/redis/overall/rediscompatibility) it "supports Redis client protocol up to version 8.4", and its own library lists
[`keepTtl` for SET](https://upstash.com/docs/redis/sdks/ts/commands/string/set) ("Keeps the old expiration if the key already exists"). Its docs do not mention KEEPTTL inside a
Lua script, which is how this app uses it, and I have not run it on the real database. The first **Notify** and **Seat** after a deploy will show it. A plain join does not use it, so a working join proves nothing here.

## The short version

- **Nobody gets into another restaurant.** Another restaurant's PIN, a forged cookie and another place's guest link all opened nothing.
- **The biggest real risk is fake guests.** One stranger with the join link can add 60 made-up parties in one go, and the quoted wait for two goes from 18–25 minutes to 294–397.
- **The app got heavier every night,** because old parties were read again on every look at the line. Fixed.
- **The pretend nights:** five nights, 1,028 parties, one server restart each. Nobody was lost, doubled or called twice.
- **When the server died in the middle of a save, guests did end up in line twice.** See finding 6.
- **Quoted waits were often wrong once there was a line.** 24% were within 5 minutes. Most were too long.

## Findings, worst first

Rated by what a stranger could really do. Tests are in `src/lib/security-check.test.ts` (A) and
`src/lib/security-check-store.test.ts` (B). A test named "TODAY" passes because the gap is still open. Lines marked `FLIP`
change once it is fixed.

### 1. Fake guests can wreck the wait. HIGH
- **Who:** anyone with the join link, from anywhere. No PIN needed.
- **What happens:** 70 tries from one address, 60 let in. The quote for two went from 18–25 to 294–397 minutes. In an empty room, 10 fakes turned "table is free" into 50–68 minutes, and the host's suggestions offered all 10 tables to fakes before a real guest. After 15 minutes the same address gets 60 more. I found no way to remove many at once, so the host removes them one by one.
- **Test:** A, "made-up parties" (3 tests).
- **Fix, not in:** `1-fake-joins` (a patch on branch `v2-security-check`). Checking it showed the first version let 100 of 100 joins from 100 addresses in when they came at once, so I added a 10-second count per restaurant. Now 20 of 100 get in. (With people already waiting, a burst can still push the line past the limit, to about 40.) It makes this smaller, not impossible: 15 fakes still get in from one address, and a stranger can fill the online line so real guests must ask the host until the fakes are removed. In the busiest 15 minutes of the pretend nights one address sent 14 joins, so 15 is a tight limit.
- **Why it is left out:** the project's rule is that at least 40 guests on one Wi-Fi can join. It is checked in `break-it.test.ts` and `e2e/break-it.spec.ts` (which wants exactly 60), and both fail with this patch. Putting `MAX_JOINS` back to 60 does not solve it: the line limit then refuses the next real guest. So the rule stays and the patch is out.
- **Stronger, later:** a code on the host stand that changes each night and is needed to join.

### 2. Every look at the line reads every party ever. HIGH over time
- **Who:** nobody has to attack. Normal use does it, and fake joins speed it up.
- **What happens:** one look at an **empty** line reads 2.1 KB with no history, 34.9 KB after 100 old parties, 328.5 KB after 1,000 and 980.8 KB after 3,000. Screens ask every 2 seconds. Party records, with guests' names, are kept forever.
- **The bill:** even without history, one host look in the pretend night took about 7 database commands. One screen open for 5 hours is 9,000 looks, or about 63,000 commands. Upstash's free plan allows 500,000 a month ([pricing](https://upstash.com/pricing/redis)), so about 8 such screen-nights. I don't know which plan LineLess is on.
- **Test:** B, "old parties pile up" (2 tests).
- **Fixed:** `2-old-parties`. The same look then reads 7.2 KB, whether there are 100 or 3,000 old parties. Worst case, when hardly any old party was seated (after a flood of fakes, say), it is about 90 KB until five are seated. Some older parties are still read because the wait checks whether the host uses the table map. Without them the next day's first guest could be told a table is free when it isn't. That can still happen if the last 240 parties hardly included anyone who was seated. Names are still kept. To end that too, give party records an expiry when they are saved (`EXPIRE`, 90 days) and remove the same ids from the line's list.

### 3. A patient attacker with many addresses can guess a PIN. MEDIUM
- **Who:** someone who rents many internet addresses. Not a bored guest.
- **What happens:** wrong PINs are counted per address only, so 100 of 100 guesses from 10 addresses were checked. Worked out from that, the chance of hitting one of the three PINs in a day is 0.29% with 1 address, 25% with 100 and 94% with 1,000.
- **A PIN that gets out can't be changed.** There is no way to do it in the app.
- **Tests:** A, "wrong PINs are only counted per address" and "a PIN that got out can't be changed".
- **Fixed:** `3-longer-pins`. It only helps restaurants opened after it goes in: old 6-digit PINs keep working, with today's odds. With 8 digits the same sums give 0.29% with 100 addresses and 2.8% with 1,000. A total per restaurant would be worse: a stranger could then lock everyone out.
- **Fix for changing PINs (written, not built):** an owner-only `POST /api/r/[slug]/pins` that calls `makePins()` and `hashPins()`, saves with `replaceJson`, and shows the new PINs once. Signed-in tablets stop by themselves, because their cookie is signed with the old hashes.

### 4. The guest is called but never alerted. MEDIUM, no attacker needed
- **What happens:** if the database saves the Notify but its answer is lost, the guest is marked as called, 0 alerts go out, and the host reads "This party was already notified." The open guest page still updates. A closed one stays silent.
- **Test:** B, "the host's answer gets lost". The same steps without the fault sent the alert.
- **Fixed:** `4-missed-alert`. It also covers a Notify without a table, and two hosts tapping at once still send one alert. It relies on the database's KEEPTTL option (Redis 6 or later), which I tried only on the local stand-in, not on the real database.

### 5. Anyone can wipe the public demo during judging. MEDIUM this week, LOW otherwise
- **What happens:** the demo's owner PIN is printed on purpose, and it can reset the line while a judge is using it. The printed host PIN also shows any name typed there.
- **Tests:** A, "the public demo" (2 tests).
- **Fixed:** Reset demo keeps everyone who joined in the last 10 minutes, with their table and alert. Made-up sample guests are still cleared. The public PIN can still remove one party at a time, and names typed there still show.

### 6. A guest can be in line twice if the server dies at the wrong moment. LOW to MEDIUM
- **What happens:** the join is saved, the answer never arrives, the guest taps Join again. In two rough nights with 16 kills each this made 12 and 17 extra spots in line. The host sees the same name twice and has to remove one.
- **Test:** `e2e/long-night`, `NIGHT_MODE=rough`.
- **Fixed Dec 24, in a simpler way:** the phone sends one random id with every try, and the party's own id is worked out from it. So a repeat can only reach the same party, and nothing extra is saved.

### 7. A guest on the Wi-Fi can lock out a new tablet. LOW to MEDIUM
- **What happens:** after 10 wrong PINs from the restaurant's Wi-Fi, the right PIN on a new or signed-out tablet is refused for 15 minutes, again and again. A tablet signed in today keeps working for 16 hours.
- **Test:** A, "keep a new or signed-out tablet locked".
- **Fix:** no code change yet: sign tablets in before opening. Don't raise `MAX_WRONG_PINS`: any restaurant that still has 6-digit PINs would get easier to guess (at 50 tries, 100 addresses would have a 76% chance a day, up from 25%).

### 8. Names and PIN hashes can land in the server log. LOW
- **Who:** only someone who can already read the logs, and only when the database refuses a request.
- **Test:** B, "the server log never holds the guest's name". **Fixed:** `5-clean-logs`, then `05656da` for the demo's own tidying up.

### 9. No speed limit on reading. LOW
- **What happens:** 300 rounds of wait, party and pre-order requests from one address, none refused. That can run up the database bill.
- **Guest links:** at 1 guess a second, hitting any one of 200 links takes about 135 years. At 1,000 a second, about 49 days. Links to old parties keep working too, so with 3,000 parties on record that drops to about 3 days.
- **Tests:** A, "guest links". **Fix (written, not built):** a per-address limit in the Vercel firewall on `/api/r/*`, or 10-letter ids in `newId()`.

### 10. Other sites can show LineLess inside a frame. LOW
- **What happens:** the pretend night's server sent no `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options` or `Referrer-Policy`. **Fixed:** `6-page-headers`. All four were there in the pretend nights with the fixes on.

### 11. Small ones. LOW
- **Staff can take a called party out of line,** because `/tables` shows its id and `/leave` needs no PIN (A, last test). Fix: leave `partyId` out for the staff role.
- **One party can hold two tables** if the server dies mid-seat and the host then picks another table (B, last test). Fix: in `seat/route.ts`, free any other table with the same `partyId`.
- **A Seat whose answer is lost** is saved once, but the host reads "This party is no longer in line." (B). Fix: if the saved party is already seated at that table, answer 200.
- **Read, not tested:** anyone can open a line under a real restaurant's name, and a seated party can't be moved to another table.

### Tried, and it held
Another restaurant's PIN, cookie or guest link. Alerts can only be sent to the browsers' own push services (read in `push.ts`; `docs/TESTING.md` has the earlier tests).

### Not settled
- `e2e/many-restaurants` can fail by chance: it searches answers for marks like `q012z`, and a random guest id once contained `q445z`. Only 000 to 049 exist, so nothing leaked. Making it look only for real marks would fix it.
- The fixes were run against my database stand-in, not a real Upstash database.
- `NEEDS-VEDHANTH.md` says eight newer Next.js notices need 16.5.2 or newer. They were right: GitHub's list has eight from Dec 15 for 16.0.0 to 16.5.1. Settled Dec 23: the app is on 16.5.3 now (`5f2f557`).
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

### Again with the fixes on

Same evening, on `v2-app` with fixes 2 to 6, the demo reset and the name and clock fixes in. Same made-up guests as seeds 1 and 2 above.

| | 2 normal nights | 2 rough nights |
|---|---|---|
| Parties | 421 | 421, the same ones |
| Server kills | 2 | 32 |
| Lost, at two tables, or called twice | 0 | 0 |
| Extra spots in line (finding 6, fixed the day after, see below) | 0 | 31 (12 and 19) |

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

Results are in `e2e/long-night/results/`. `all-fixes-seed-1.json` is the night with all six patches on, fix 1 included. `seed-99.json` is a trial run from before the driver was finished, and isn't counted anywhere. It also shows server errors on Insights: my pretend clock caused those, not the app.
