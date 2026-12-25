# What was tested, and what wasn't

Dec 23, 2026, branches `v2-guest` and `v2-app`. Everything ran on one Mac against a **local** server or the route handlers
themselves, with the in-memory store. The live site and the live database were never touched.

## Simulated load: 50 restaurants at once

The guests are a script, not people, and the server is one local process. This checks that restaurants never mix.
It says nothing about how many real guests the live site can take.

Every made-up restaurant puts its own marker in its name, menu and guests' names. Every answer is searched for any
other restaurant's marker, for PIN hashes and for push addresses.

| | Over HTTP, production build | Route handlers, push service faked |
| --- | --- | --- |
| Restaurants / guests | 50 / 400 | 50 / 400 |
| Requests, every answer searched | 22,950 | not counted here |
| Wrong-restaurant PIN tries | 600 | 300 |
| Guests opened through another restaurant | 19,600 | same checks |
| Host or guest actions on another restaurant's party | 450 | same checks |
| Pages searched | 70 | none |
| Alerts sent | none | 50, each to the right made-up phone with the right restaurant |
| **Things that crossed over** | **0** | **0** |

Most requests in flight at one moment: 400. To make sure the test can fail, I broke the restaurant check on
purpose once: the test caught it.

## Attacks and odd moments

`src/lib/break-it.test.ts` (route handlers) and `e2e/break-it.spec.ts` (browser, 375 and 1440 px).

| What was tried | What happens |
| --- | --- |
| Guessing PINs in a loop, one at a time or 40 at once | 10 are checked, the rest get "wait 15 minutes" |
| A staff tablet guessing the owner PIN, signing in again for more tries | **Was a hole. Fixed**: 10 tries, however often it signs in |
| Using an owner's sign-in left on a shared tablet to find the owner PIN | Closed too: after 10 wrong PINs that sign-in stops answering. A reviewer found this in my first fix |
| 30 requests at once from a signed-in tablet with the right PIN | **Was wrongly locked out. Fixed** |
| One phone joining in a loop | **Had no limit. Fixed**: 60 joins per restaurant and Wi-Fi in 15 minutes, then "ask the host to add you" (300 on the demo) |
| Many addresses guessing PINs or joining together | Both also add up for the whole restaurant: `docs/SECURITY-CHECK.md` |
| Script tags in restaurant, guest and menu names | Shown as text, never run |
| Names made of invisible characters, or that flip the text around them | **Were accepted. Fixed**: refused, or cleaned |
| Names in Spanish, Chinese, Hebrew, Hindi and Persian, and emoji | Kept as typed |
| Names of a million letters, numbers instead of names, broken JSON | A friendly 400 |
| Menus of 50,000 items, prices like 1e99, a billion tables | A friendly 400 |
| Odd ids in links and requests (`__proto__`, `../../queue`, 5,000 letters, emoji) | "Not found", never a crash |
| Four hosts giving one table to four parties at the same moment | Exactly one party gets it |
| Double taps on Join, Notify, Seated and Leave | Counted once |
| Removing a table held for a guest who already left | **Was refused forever. Fixed** |
| Owner removes a table in the same moment a guest is told to go there | **The guest could never be seated. Fixed**: any free table works |
| Guest closes the tab, gets called, scans the code again | Finds their own spot, and "Your table is ready!" |

What answers give away: a guest's answers never name another guest. No answer has a PIN hash or a push address.
Without a PIN, the staff screens' data is only an error message. A new restaurant's PINs are shown once, when it opens.

## A pretend Friday night

Added Dec 23, evening. The built app ran on one Mac against a stand-in for the database, with made-up guests and a sped-up clock. Two nights, 421 parties, one server
kill each: nobody lost, in line twice or called twice. Two rough nights with 16 kills each: 31 extra spots in line, and 0 when I ran them again after the fix on Dec 24. How it works, what was attacked and what was fixed: `docs/SECURITY-CHECK.md`.

## Not tested

- **Real load on the live site.** Not tried on purpose.
- **The live database, Upstash.** Not tried here.
  On Dec 24 I ran the app and its scripts against a real Redis 8.4.10 on my own Mac, with made-up data (`docs/STRICT-REVIEW.md`). That is close, but it isn't Upstash.
- **A real push since the Next.js update.** The two real ones (0.6 and 1.4 seconds) ran on 16.4.3. The browser tests use a stand-in.
- **Real phones**, and alerts on real iPhones or Android phones.
- **Vercel's own handling of the visitor's address**, which the limits rely on.
- **Known small gaps, not fixed:** hidden characters placed right after a black flag emoji are kept. If the owner
  removes a free table in the same instant a host seats someone there, the table can vanish from the map while the
  party stays seated. Ten wrong PINs on one signed-in tablet lock that tablet for up to 15 minutes.
- A guest who switches language in the same instant the host calls them can miss the alert. Their open page still says the table is ready.

## Results of the last full run

Dec 24, 2026, on the `secure` branch (commit `afa62b9`, Next.js 16.5.3), the security pass. Type check, lint and a build passed. Unit and route tests: 589 passed. A new `e2e/privacy.spec.ts` checks the privacy page in English and Spanish and the footer link that reaches it.
Browser tests, both sizes in one run: 139 passed, none failed, 3 skipped (9.2 minutes).

- **375 px:** 69 passed, 2 skipped.
- **1440 px:** 70 passed, 1 skipped.

Break-in tests: two testers who did not write the fixes tried 73 things on a local copy on Dec 24, 2026 and found no way in. An earlier round had found one way in, now fixed and covered by a test. What was tried and fixed is in [`SECURITY-CHECK.md`](SECURITY-CHECK.md).

## Earlier full runs

Dec 24, 2026, on commit `3ac7ea2` (Next.js 16.5.3), the fixes from the cold readers. A build passed on this commit. Type check, lint and the unit and route tests (571 passed) ran on `c995820`, just before one sentence on the home page and the link picture changed.
Browser tests: 134 passed, 1 failed, 3 skipped. The late guest test at 375 px saw a different wait than it expected while both sizes were running at the same time. I ran that file again by itself, three times, and all 6 tests passed. I think the two runs got in each other's way, but I didn't prove that. The 50-restaurant test had 0 mix-ups. After that commit only documents changed.

- **375 px:** 67 passed, 2 skipped, counting the second run.
- **1440 px:** 68 passed, 1 skipped.

Saved outputs: `unit-3ac7ea2.txt` and `browser-3ac7ea2.txt`, in [`test-runs/`](test-runs).

## Results of the run on `f82fc9a`

Dec 24, 2026, on commit `f82fc9a` (Next.js 16.5.3), the version that joins the new home page and the words for a late guest. Type check, lint and a build passed. Unit and route tests: 568 passed.
Browser tests, one size after the other: 125 passed, 4 failed, 3 skipped. My Mac was very busy. Two accessibility checks at 1440 px and the table map at 375 px ran past their 60 seconds, and the 50-restaurant
test had a connection refused. I ran those three files again on the same code when the Mac was calmer, and all 9 tests passed, with 0 mix-ups. After that commit only documents and pictures changed.

- **375 px:** 64 passed, 2 skipped, counting the second run.
- **1440 px:** 65 passed, 1 skipped, counting the second run.

Saved outputs, both runs: `unit-f82fc9a.txt` and `browser-f82fc9a.txt`, in [`test-runs/`](test-runs).

## Results of the run on `d42fed2`

Dec 24, 2026, on commit `d42fed2` (Next.js 16.5.3), the strict review fixes. Type check, lint and a build passed. Unit and route tests: 559 passed.
Browser tests: 125 passed, none failed, 3 skipped. After that commit only documents changed. The run before it, on `a104b00`, also had no failures: 559 and 121.

- **375 px:** 62 passed, 2 skipped.
- **1440 px:** 63 passed, 1 skipped.

The two sizes ran at the same time on separate servers, except the alert tests, which ran one size at a time.

Earlier that day, on `e22cb02`, I started the same run while my Mac was overloaded, and three tests failed: the 50-restaurant test and the Spanish guest test at 1440 px, and the
table map at 375 px. The Spanish guest test found the host page still loading after 10 seconds, and the table map ran past its 60 seconds. I stopped that run because the code had changed. All three passed on `a104b00` with
no change to those tests. I think the busy Mac caused it, but I didn't prove that.

Saved outputs: `unit-d42fed2.txt`, `browser-d42fed2.txt`, `unit-a104b00.txt` and `browser-a104b00.txt`, in [`test-runs/`](test-runs).

## Results of the run on `eaa54f6`

Dec 24, 2026, on commit `eaa54f6`, the calmer version (Next.js 16.5.3). Type check, lint and a build passed. Unit and route tests: 552 passed.
Browser tests: 95 passed, none failed, 3 skipped. After that commit only documents and pictures changed.

- **375 px:** 47 passed, 2 skipped.
- **1440 px:** 48 passed, 1 skipped.

The two sizes ran at the same time on separate servers, except the alert tests, which ran one size at a time for the reason given below.
Lighthouse on the home page as it was then, phone setting, on my own Mac, three runs: 100 in performance, accessibility, best practices and SEO each time.

Saved outputs: `unit-eaa54f6.txt` and `browser-eaa54f6.txt`, in [`test-runs/`](test-runs).

## Results of the run on `8b56b8f`

Dec 24, 2026, on commit `8b56b8f` (Next.js 16.5.3). Type check, lint and a build from clean passed. Unit and route tests: 552 passed.
Browser tests, one size after the other: 95 passed, none failed, 3 skipped. After that commit only documents changed.

- **375 px:** 47 passed, 2 skipped.
- **1440 px:** 48 passed, 1 skipped.

Earlier that night I ran both sizes at the same time, and two tests failed now and then on the phone size:

- **The host stand test.** It expected no "Table is clean" button after one tap. The app was right to offer a second table, for a party of 5 that still didn't fit. The test now
  follows the table it tapped, and passed 16 of 16 in a row.
- **The alert test.** With two test browsers open, some alerts disappeared after the browser said they were shown: 33 of 140. All 33 had reached the app's code. With one
  browser open and the Mac calm, none of 260 disappeared. I think the two browsers share the Mac's notifications. The app's code was not changed for this.

Saved outputs: `unit-8b56b8f.txt` and `browser-8b56b8f.txt`, in [`test-runs/`](test-runs).

## Results of the run on `f498892`

Dec 23, 2026, night, on the code of commit `f498892` (Next.js 16.5.3). Type check, lint and a build from clean passed, and `npm audit` lists nothing. Unit and route tests: 540 passed.
Browser tests, both sizes in one run: 85 passed, none failed, 3 skipped. After that commit only documents changed.

- **375 px:** 42 passed, 2 skipped.
- **1440 px:** 43 passed, 1 skipped.

An hour earlier, on `223ff9d`, the 50-restaurant test failed: its requests timed out before they reached the server, while other jobs were using almost all of my Mac. It failed
again by itself while the Mac was that busy, then passed 3 of 3 once it was calmer. The release before this one passed 3 of 3 in between, in about the same time.

The person's-pace timing, run 3 times at both sizes: 38.2 to 38.7 seconds, middle 38.5. On `223ff9d`, 37.9 to 38.3. While the Mac was overloaded it took 39.2 to 44.2 seconds.
Its pause for writing down the PINs is a fixed 15 seconds.

Saved outputs, in [`test-runs/`](test-runs): `unit-f498892.txt`, `browser-f498892.txt`, `browser-223ff9d.txt` (the failed one) and `human-pace.txt`.

## Results of the run on `45d8c2e`

Dec 23, 2026, evening, on the code of commit `45d8c2e` (Next.js 16.4.5). Type check, lint and a build from clean passed. Unit and route tests: 532 passed.
Browser tests: 65 passed, none failed, 3 skipped.

- **1440 px:** 33 passed, 1 skipped.
- **375 px:** 32 passed, 2 skipped.

After that commit only documents and the names of two tests changed. The two sizes ran at the same time, each with its own server. An earlier run that evening, at `45c5911`, had 2 failures at 1440 px. Reset demo now keeps guests who joined
in the last 10 minutes, so a guest the 375 px tests had just seated still had Table 6. The tests now clear those tables first, like staff would.
The app's code was not changed for this.

The person's-pace timing was run again by itself, now with 8-digit PINs: 38.6 seconds at 375 px and 38.5 at 1440. Its pause for writing down the PINs is still a fixed 15 seconds.

## Results for the first v2 release

Dec 23, 2026, on the code of commit `500a165` (Next.js 16.4.5). Type check and lint passed. Two builds from clean both passed the first time. Unit and route tests: 431 passed.
Browser tests, old demo flow included: 53 passed, none failed, 3 skipped.

- **1440 px:** 27 passed, 1 skipped.
- **375 px:** 26 passed, 2 skipped.

One browser test isn't fully steady. In an earlier run (commit `559664b`, 427 unit tests), the second push in
`service-worker.spec.ts` at 375 px didn't show within 5 seconds while the Mac was very busy. Run again by itself it passed
10 out of 10. I don't know the exact cause.

Skipped on purpose, in both runs: the person's-pace timing (both sizes) and the 50-restaurant run at 375 px (it ran at 1440).

## Run it again

```bash
npm test
npm run build && E2E_PORT=3141 npx playwright test
```
