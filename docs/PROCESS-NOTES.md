# Process notes

Started Dec 24, 2026, as raw material for a paper later. Every line comes from a commit, a handoff file or a saved test result, named at the end of the line.
Handoffs are my own working files and are not in this repo. Times are Pacific.
**Every guest and restaurant in the tests is made up.** No real restaurant has used this version.
AI (Claude Code, and Codex in November) wrote the code and the tests. I chose the project and what to build.

## November: one restaurant, for a pitch

- **Oct 31.** Empty app set up. (`dd4ab4b`)
- **Nov 3.** Live waitlist, wait times, pre-order, owner page, tables and staff screen, all in one day. (`9349a42` to `4100960`)
- **Nov 3.** Ten commits that day name Codex, the second AI, as the source of the finding. Most are about two people acting on the same table at once. (`5302381` to `9fa4647`)
- **Nov 4.** Walk-ins added, and the table demo made steadier. This is the last November version. (`b860e08`, `bce8edf`, `6d1dd4b`)

## December: any restaurant

- **Dec 22, evening.** Work starts again. Restaurants move into the database, each with its own PINs, and an owner can open one at `/start`. (`947fc05` to `fe1dd5d`)
- **Dec 23, 12:12 to 12:37 AM.** Table map, Spanish guest pages and the "table ready" alert. (`2644c41`, `6d0c296`, `86fe350`)
- **Dec 23, 1:15 AM.** 50 made-up restaurants and 400 simulated guests at once: 22,950 requests, and nothing crossed from one restaurant to another. Trying to break it found eight problems, including a way for a staff tablet to keep guessing the owner PIN. All eight were fixed. (`15f5f6d`, `b126f70`, handoff "break-it")
- **Dec 23, 1:49 to 2:10 AM.** Wait times changed twice after review: they now know how long each table has been taken. (`3823a82`, `a247edf`, `559664b`)
- **Dec 23, 5:44 AM.** This version goes live. (`a80e891`)
- **Dec 23, 5:12 PM.** First pretend Friday nights: nobody lost, nobody called twice. But only 24% of guests who were told a wait were called within 5 minutes of it, and in two rough nights 29 guests got a second place in line. (`76660e7`, `docs/SECURITY-CHECK.md`, handoff "security and long night")
- **Dec 23, 6:24 PM.** Five of the security fixes from that check go in. One would have turned away a full restaurant on one Wi-Fi, so it stayed out, and fake guests are still a known limit. (`8d1b3a7` to `c7e299a`, `45c5911`)
- **Dec 24, 12:33 AM.** Saving tested on a real Redis with made-up data, not the live one. It found a seat that could save halfway and leave a table stuck. (handoff "real redis")
- **Dec 24, 2:55 AM.** Animations cut to one: the guest's page turns green when they are called. (`74470af`, `eaa54f6`)
- **Dec 24, 10:14 to 11:17 AM.** Strict review, with the plan written before any test. The app failed 9 of 10 planned checks, and all 9 were fixed. On the same two rough nights, extra places went from 31 to 0. (`26f5e4b`, `d9c3f4f`, `ea4327a`, `docs/STRICT-REVIEW.md`)
- **Dec 24, 11:15 AM.** Full run: 559 unit tests and 125 browser tests, none failed. (`80dea2c`, `docs/test-runs/`)

## When the wait is wrong

- **Dec 24, 12:25 PM.** After advice from a professor who studies waiting in line, I acted out four ways the wait can be wrong and wrote down what each person saw. A guest told 15 to 20 minutes who had waited 30 saw a new range, and nothing said the first one was wrong. (`32e2980`, `docs/WRONG-WAIT.md`)
- **Dec 24, 12:25 PM.** The measure, and the rule for picking the fix, were committed before the measure was run. (`32e2980`)
- **Dec 24, 12:27 PM.** One hand-worked answer in the measuring script was mine and wrong. It was corrected before the script ran on any night, and the rules didn't change. (`21b9858`)
- **Dec 24, 12:28 PM.** Tests for a late guest written first. Seven of eight failed. (`9dc394f`)
- **Dec 24, about 12:50 PM.** Ten simulated nights measured, five of them new. Of 954 guests told a range, 9% were called inside it, 58% sooner and 26% later. (`e2e/long-night/results/`, `docs/WRONG-WAIT.md`)
- **Dec 24, about 12:50 PM.** On the five new nights, the new range a late guest would have seen held for 12% of them. The rule set beforehand said to show no number below half, so the page now says it can't tell. (`acc2f60`)
- **Still open.** The ranges are too narrow and usually too long. I left the estimate alone, because the only nights I could tune it on are ones I made up.
- **Dec 24, about 1 PM.** A second AI read the change and found two ways a guest could be marked late by mistake: a retry with a new party size, and an answer from the older version. Both got a failing test, then a fix. (`5c7f4db`)
- **Dec 24, 1:18 PM.** Full run: 568 unit tests passed. 128 browser tests passed and one, the 50-restaurant test, ran out of time on a very busy Mac. Run again by itself, it passed with 0 mix-ups. (`docs/test-runs/browser-5c7f4db.txt`)

## One version

- **Dec 24, 1:38 to 2:10 PM.** The new home page, the words for a late guest and the plainer write-ups were joined into one version. The home page got Dick Larson's advice, and its 24% became 9%, from ten pretend nights instead of two. (`bff05b5`, `f82fc9a`)
- **Dec 24, 2:07 PM.** Full run: 568 unit tests passed. Four of the browser tests failed on a very busy Mac, three out of time and one with a refused connection. All four passed when run again on the same code. (`docs/test-runs/browser-f82fc9a.txt`)

## Fixes from the cold readers

- **Dec 24, afternoon.** AI readers who had never seen the project tried it like judges. Tests for three of their findings were written first and failed. A party bigger than the biggest table now sees that the host will help, with no time. (`5061e95`)
- **Dec 24, afternoon.** Phone alerts are off on the live site, so the words that promised them came out. (`b37da87`, `1692b9c`, `3ac7ea2`)
- **Dec 24, before 4 PM.** Full run: 571 unit tests passed. One browser test failed while both screen sizes ran together, and passed three times by itself. (`docs/test-runs/browser-3ac7ea2.txt`)
