# LineLess patch notes: v1 (Nov 4, 2026) to v2 (this week)

**Where it stood at kickoff:** commit [`6d1dd4b`](https://github.com/Vedu-2011/ihs-hackathon/commit/6d1dd4b), Nov 4, 2026. One made-up restaurant, White Crab, was written into the
code, so any other link said "Restaurant not found". The first v2 commit is [`947fc05`](https://github.com/Vedu-2011/ihs-hackathon/commit/947fc05) from Dec 22, 2026, and nothing was committed
in between.

**The short version**

| | Before | After |
| --- | --- | --- |
| Who can use it | One made-up restaurant | Any restaurant can open its own line at `/start` |
| Seating guests | Take the suggested table, or pick from a list | Drag the party onto a map of the room, or tap, or use the keyboard |
| Guest's language | English only | English or Spanish, picked from the phone |
| "Table ready" | A chime, only while the page is open | Built, but switched off on the live site: an alert that arrives with the page closed (tested on a Mac, not on a phone yet) |
| Trying it out | Type a name first | One tap to join, one more to be called |
| Staff PINs | One set, for the demo | Three per restaurant, stored scrambled, with a limit on wrong tries |
| Automated tests | 200 | 589 (431 when the video was made), plus browser tests at phone and laptop size |

The old demo still works, with the same PINs. Six pictures of old beside new are on the site at [/then-and-now](https://getlineless.vercel.app/then-and-now).

## 1. Any restaurant can open its own line

- **Opening a line.** Before: a new restaurant needed a code change. After: `/start` asks for a name, your tables and
  an optional short menu, then opens the line. [`763a64a`](https://github.com/Vedu-2011/ihs-hackathon/commit/763a64a) [`8830ec0`](https://github.com/Vedu-2011/ihs-hackathon/commit/8830ec0)
- **QR sign.** Before: a QR code on the screen only. After: a one-page sign with the restaurant's name and its QR code. [`763a64a`](https://github.com/Vedu-2011/ihs-hackathon/commit/763a64a)
- **PINs.** Before: one set of PINs for the whole app. After: each restaurant gets its own host, staff and owner PIN,
  shown once and stored only as salted hashes. One restaurant's PIN never opens another. [`12e24bd`](https://github.com/Vedu-2011/ihs-hackathon/commit/12e24bd)
- **Wrong PINs.** Before: no limit on guesses. After: 10 wrong tries, then a 15-minute wait. Guests on the same Wi-Fi
  can't lock out a tablet that is already signed in. The public demo has no limit, on purpose. [`12e24bd`](https://github.com/Vedu-2011/ihs-hackathon/commit/12e24bd) [`25ba4f2`](https://github.com/Vedu-2011/ihs-hackathon/commit/25ba4f2) [`32e053b`](https://github.com/Vedu-2011/ihs-hackathon/commit/32e053b) [`fe1dd5d`](https://github.com/Vedu-2011/ihs-hackathon/commit/fe1dd5d)
- **New owner pages.** Before: the owner page opened on a made-up sample week. After: a new restaurant sees "Not enough
  data yet" until about 10 parties. Sample tools only work on the demo. [`b1354c9`](https://github.com/Vedu-2011/ihs-hackathon/commit/b1354c9)
- **Editing a restaurant.** Before: tables and menu lived in the code. After: the owner edits the name, tables, menu,
  spend per guest and time zone. A table with guests at it can't be removed. [`2b27fe8`](https://github.com/Vedu-2011/ihs-hackathon/commit/2b27fe8)

**Setup time, measured Dec 23, 2026** (from opening `/start` to ticking "I wrote down my PINs"):

| A script did it | 375 px phone | 1440 px laptop |
| --- | --- | --- |
| At a person's pace (middle of 3 runs) | 38.5 s | 38.5 s |
| As fast as it could (Dec 22) | 0.6 s | 0.8 s |

"A person's pace" means typing 5 keys a second, 3 seconds to read each screen, 1 second for each extra tap and 15 seconds
to write down the PINs, with a 25-character name, 3 table taps and 2 menu items. All six runs on the final code
took 38.2 to 38.7 s ([saved output](test-runs/human-pace.txt)). This is only an estimate, because no restaurant owner has been timed. To run it again:
`npm run build && HUMAN_PACE=1 npx playwright test human-pace`.

## 2. The host seats people on a map of the room

- **Live room.** Before: a strip of table tiles. After: every table stands where it is in the room, marked Free, Seated,
  Cleaning or Held in words and color. [`2644c41`](https://github.com/Vedu-2011/ihs-hackathon/commit/2644c41) [`9bf8a21`](https://github.com/Vedu-2011/ihs-hackathon/commit/9bf8a21) [`37b60d7`](https://github.com/Vedu-2011/ihs-hackathon/commit/37b60d7)
- **Seating.** Before: take the suggested table, or choose one from a list. After: drag the party onto a free table, then pick "Seat them now" or
  "Tell them it's ready and hold it". Tables that don't fit fade, and a wrong drop says why. [`9bf8a21`](https://github.com/Vedu-2011/ihs-hackathon/commit/9bf8a21) [`37b60d7`](https://github.com/Vedu-2011/ihs-hackathon/commit/37b60d7)
- **Tap and keyboard.** The same thing works by tapping the party and then the table, or with only the keyboard. [`37b60d7`](https://github.com/Vedu-2011/ihs-hackathon/commit/37b60d7)
- **Room layout.** Before: no layout. After: drag tables into place on a grid. Tables can't overlap, and
  "Tidy rows" starts over. [`2644c41`](https://github.com/Vedu-2011/ihs-hackathon/commit/2644c41) [`9bf8a21`](https://github.com/Vedu-2011/ihs-hackathon/commit/9bf8a21)
- **Two hosts at once.** November already stopped two hosts from promising one table to two parties. New: a late "Seat"
  can't take a promised table, and if someone else saved the room first, you choose which room to keep. [`6116ff7`](https://github.com/Vedu-2011/ihs-hackathon/commit/6116ff7) [`b982823`](https://github.com/Vedu-2011/ihs-hackathon/commit/b982823)
- **On a phone.** Before: the host stand's top bar ran off a 375 px screen. After: it fits. [`37b60d7`](https://github.com/Vedu-2011/ihs-hackathon/commit/37b60d7)

## 3. Guests can use it in Spanish

- **Language.** Before: English only, even on a phone set to Spanish. After: joining, waiting, ordering, "table ready",
  leaving and the error messages are in English or Spanish, picked from the phone's settings. [`7442adb`](https://github.com/Vedu-2011/ihs-hackathon/commit/7442adb) [`6d0c296`](https://github.com/Vedu-2011/ihs-hackathon/commit/6d0c296)
- **Language switch.** It's on every guest screen, and the choice stays for the visit. [`6d0c296`](https://github.com/Vedu-2011/ihs-hackathon/commit/6d0c296)
- **Crash screen.** Before: the framework's default English error page. After: a short message in both
  languages with a retry button. [`7cdfae6`](https://github.com/Vedu-2011/ihs-hackathon/commit/7cdfae6)
- **Limits.** The Spanish is machine-translated and no Spanish speaker has checked it yet. The restaurant's own menu
  shows as the restaurant wrote it. Host, staff and owner screens are in English only.

## 4. An alert for a closed page (built, switched off on the live site)

The live site hides the "Alert me" button, so guests there have to keep the page open. Everything below was tested on my own Mac.

- **The alert.** Before: the guest had to keep the page open to hear a chime. After: one tap on "Alert me when my table
  is ready", and the alert comes through the browser's own notifications. [`86fe350`](https://github.com/Vedu-2011/ihs-hackathon/commit/86fe350) [`571d3fa`](https://github.com/Vedu-2011/ihs-hackathon/commit/571d3fa)
- **iPhone.** [Apple only allows this](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) after the page is added to the Home Screen. Safari guests see the three steps, and
  the page says why. If alerts are blocked, the page says so and still chimes while it is open. [`571d3fa`](https://github.com/Vedu-2011/ihs-hackathon/commit/571d3fa)
- **Privacy.** The phone's push address is kept apart from the party, never appears in an answer from the server, and is
  deleted once the alert is sent or the party is gone. [`86fe350`](https://github.com/Vedu-2011/ihs-hackathon/commit/86fe350) [`f7834ec`](https://github.com/Vedu-2011/ihs-hackathon/commit/f7834ec) [`0d39e19`](https://github.com/Vedu-2011/ihs-hackathon/commit/0d39e19)
- **Speed for the host.** The alert goes out after the host's screen has its answer, so the host doesn't wait for it. [`86fe350`](https://github.com/Vedu-2011/ihs-hackathon/commit/86fe350)

**Checked with a real push, Dec 23, 2026.** On a Mac, in Chromium: alert turned on, page closed, then a script sent the
same Notify request the host stand sends. The notification arrived 0.6 seconds later, with the browser running without a window, but that is only one run. In that run, turning the alert on took 31 seconds, because the
browser's first sign-up with Google's push service failed and it tried again by itself. **Real iPhones and Android phones
have not been tested yet.**

**A second one, filmed for the video the same day.** This time a script tapped "Tell them it's ready and hold it" on the host screen. It showed
1.4 seconds after the tap, with every LineLess page closed. Filming also found a bug: Google now gives some browsers a push address on
a second host, `jmt17.google.com`, and the server refused it, so those guests saw the alert fail. Fixed in [`49d5e09`](https://github.com/Vedu-2011/ihs-hackathon/commit/49d5e09).

## 5. New look and a one-tap sample

- **Trying it.** Before: you had to type a name to see anything. After: "Join the sample line" on the home page puts you in
  line at White Crab, the made-up demo restaurant, with one tap. The pages say it is a sample. [`781af54`](https://github.com/Vedu-2011/ihs-hackathon/commit/781af54)
- **Home page.** Before: a headline, a QR card, two buttons and three feature cards. After: one line, one button and the
  same room map the host uses. [`781af54`](https://github.com/Vedu-2011/ihs-hackathon/commit/781af54) [`bcd0cea`](https://github.com/Vedu-2011/ihs-hackathon/commit/bcd0cea)
- **Every other screen.** Before: a mix of pills, pastel cards and capital-letter labels. After: the same colors, type and
  shapes everywhere, from the guest's phone to the owner page. [`781af54`](https://github.com/Vedu-2011/ihs-hackathon/commit/781af54) [`c9abe8c`](https://github.com/Vedu-2011/ihs-hackathon/commit/c9abe8c) [`49629e8`](https://github.com/Vedu-2011/ihs-hackathon/commit/49629e8)
- **Accessibility.** Before: no automatic check. After: a browser test fails on any serious or critical problem it finds, at
  phone and laptop size. [`c9abe8c`](https://github.com/Vedu-2011/ihs-hackathon/commit/c9abe8c)

## 6. Problems found by trying to break it

- **Mix-ups between restaurants.** A script ran 50 made-up restaurants and 400 simulated guests at once on my own computer:
  22,950 requests, and nothing from one restaurant showed up in another. [`15f5f6d`](https://github.com/Vedu-2011/ihs-hackathon/commit/15f5f6d)
- **PIN guessing.** This hole was in the new v2 code. Before the fix: a staff tablet could sign in again and get 10 new
  guesses at the owner PIN. After: signing in again gives none. It gets 10 wrong tries signed in, and at most 10 more signed out,
  every 15 minutes. [`b126f70`](https://github.com/Vedu-2011/ihs-hackathon/commit/b126f70) [`966f79e`](https://github.com/Vedu-2011/ihs-hackathon/commit/966f79e)
- **Joining in a loop.** Before: no limit. After: 60 joins per restaurant and Wi-Fi in 15 minutes. [`b126f70`](https://github.com/Vedu-2011/ihs-hackathon/commit/b126f70)
- **Names.** Before: a name could be invisible or flip the text beside it. After: refused or cleaned. [`b126f70`](https://github.com/Vedu-2011/ihs-hackathon/commit/b126f70) [`966f79e`](https://github.com/Vedu-2011/ihs-hackathon/commit/966f79e)
- **Stuck tables.** Before the fix: a table held for a guest who left could never be removed, and a guest sent to a table
  the owner had just removed could never be seated. After: both work. [`b126f70`](https://github.com/Vedu-2011/ihs-hackathon/commit/b126f70) [`966f79e`](https://github.com/Vedu-2011/ihs-hackathon/commit/966f79e)

Everything that was run, the counts and what was not tested: [TESTING.md](TESTING.md).

## 7. Fixes from three AI reviews

Three AI reviewers used the app as first-time visitors and scored it like judges. These are the problems they agreed on.

- **Waits after a rush.** Before: if six parties sat down in one minute, the next guest was told "about 1 min" in a full
  room. After: the wait never assumes meals shorter than 30 minutes, grows while nobody is being seated, and skips the quiet
  hours between lunch and dinner. It also knows when each table was taken, so a full room with nobody in line no longer
  says "2 min". [`3823a82`](https://github.com/Vedu-2011/ihs-hackathon/commit/3823a82) [`a247edf`](https://github.com/Vedu-2011/ihs-hackathon/commit/a247edf) [`559664b`](https://github.com/Vedu-2011/ihs-hackathon/commit/559664b)
- **Free tables.** Before: an empty restaurant still said "about 5–6 min". After: "A table is free now", but
  only if it fits the party and nobody ahead needs it. A party bigger than the biggest table is told so. [`3823a82`](https://github.com/Vedu-2011/ihs-hackathon/commit/3823a82)
- **End of the sample line.** Before: you waited and nothing happened. After: "Now be the host" opens the host stand,
  shows the sample PIN, and you call yourself. The sample restaurant never runs out of tables to clear. [`3823a82`](https://github.com/Vedu-2011/ihs-hackathon/commit/3823a82) [`0bbff29`](https://github.com/Vedu-2011/ihs-hackathon/commit/0bbff29) [`a247edf`](https://github.com/Vedu-2011/ihs-hackathon/commit/a247edf)
- **Full room.** Before: only the staff screen could clear a table. After: the host can too, when no free table fits someone waiting. [`3823a82`](https://github.com/Vedu-2011/ihs-hackathon/commit/3823a82) [`a247edf`](https://github.com/Vedu-2011/ihs-hackathon/commit/a247edf)
- **Dragging on a phone.** Before: a sideways drag scrolled the list. After: every party has a grip that drags in any direction. [`3823a82`](https://github.com/Vedu-2011/ihs-hackathon/commit/3823a82)
- **Old parties.** Before: a party nobody seated or removed stayed in line forever. After: it leaves the line after 12
  hours and is not counted as a guest who gave up. [`3823a82`](https://github.com/Vedu-2011/ihs-hackathon/commit/3823a82)
- **Tips for owners.** Before: four parties were enough for staffing tips. After: tips and accuracy wait for 10 parties. [`3823a82`](https://github.com/Vedu-2011/ihs-hackathon/commit/3823a82)
- **Old data.** A test loads the line and tables the November version saved, and checks that they still work in v2. [`d4a9ff9`](https://github.com/Vedu-2011/ihs-hackathon/commit/d4a9ff9)

## 8. Security update and alert wording

- **Security update.** Before: Next.js 16.4.3, with seven moderate security notices. After: 16.4.5, which fixes all seven. [`b2ef2e1`](https://github.com/Vedu-2011/ihs-hackathon/commit/b2ef2e1)
- **Alert words.** Before: the page said the alert reaches a locked phone, which was never tested. After: it says the alert can
  reach you with the page closed, and that real phones are not tested yet. [`500a165`](https://github.com/Vedu-2011/ihs-hackathon/commit/500a165)

## 9. After a pretend Friday night and a security check

Dec 23, evening. How each one was found and tested: [SECURITY-CHECK.md](SECURITY-CHECK.md).

- **Less data to load.** Before: every screen read every party a restaurant ever had. After: the last 24 hours and a few older ones. [`8d1b3a7`](https://github.com/Vedu-2011/ihs-hackathon/commit/8d1b3a7)
- **Longer PINs.** Before: 6 digits. After: 8 digits for a new restaurant. Old PINs keep working. [`09d1466`](https://github.com/Vedu-2011/ihs-hackathon/commit/09d1466)
- **Missed alerts.** Before: if the connection dropped right after Notify, the guest was marked as called but got no alert. After: the
  host's second tap sends it, once. [`72d667a`](https://github.com/Vedu-2011/ihs-hackathon/commit/72d667a)
- **Error log.** Guests' names are no longer written to it. [`2fd11f0`](https://github.com/Vedu-2011/ihs-hackathon/commit/2fd11f0) [`05656da`](https://github.com/Vedu-2011/ihs-hackathon/commit/05656da)
- **Frames.** Other sites can't show LineLess inside a frame. [`c7e299a`](https://github.com/Vedu-2011/ihs-hackathon/commit/c7e299a)
- **Reset demo.** Before: it wiped everyone, even a judge in line. After: anyone who joined in the last 10 minutes keeps their spot. [`5d299ca`](https://github.com/Vedu-2011/ihs-hackathon/commit/5d299ca)
- **Names in any language.** Before: 30 emoji or accented letters could be refused as too long. After: the limit counts the characters a person sees, and a
  very long name no longer makes the page scroll sideways. [`7006871`](https://github.com/Vedu-2011/ihs-hackathon/commit/7006871) [`4cfead7`](https://github.com/Vedu-2011/ihs-hackathon/commit/4cfead7) [`04e2d49`](https://github.com/Vedu-2011/ihs-hackathon/commit/04e2d49)
- **Joining at the same moment.** Before: two parties could get the same starting spot. After: each gets its own. [`1f71f7a`](https://github.com/Vedu-2011/ihs-hackathon/commit/1f71f7a)
- **Clock changes.** Before: where the clocks skip midnight, the day started an hour early. After: it starts at the first real minute. [`f42c32b`](https://github.com/Vedu-2011/ihs-hackathon/commit/f42c32b)

## 10. Fixes from one more read-through

Dec 23, late.

- **Sample line refresh.** Before: the public demo filled up with old visitors until someone reset it. After: when nobody is using it, it puts its made-up
  guests back by itself, and the host stand says it is a sample. A visitor who was seated keeps their table while any other can be cleared. [`ead421b`](https://github.com/Vedu-2011/ihs-hackathon/commit/ead421b) [`01ec401`](https://github.com/Vedu-2011/ihs-hackathon/commit/01ec401) [`175d628`](https://github.com/Vedu-2011/ihs-hackathon/commit/175d628)
- **Wrong answers in setup.** Before: a long name was cut at 60 letters without a message, and -30 for spend per guest became 30. After: a plain message says what to fix. [`589a1c4`](https://github.com/Vedu-2011/ihs-hackathon/commit/589a1c4) [`175d628`](https://github.com/Vedu-2011/ihs-hackathon/commit/175d628)
- **Error on `/start`.** Before: the browser's console showed React error #418, because the server and the browser disagreed about the time zone. After: no error. [`589a1c4`](https://github.com/Vedu-2011/ihs-hackathon/commit/589a1c4)
- **Form errors.** Before: one message at the bottom of the form, and a screen reader wasn't told which box was wrong. After: the message is under its box, and the cursor goes there. [`aa23be0`](https://github.com/Vedu-2011/ihs-hackathon/commit/aa23be0)
- **Keyboard and contrast.** Before: no way to skip the menu, and boxes with a very faint edge. After: a "Skip to the page" link first on each page, and a dark line under each box. [`aa23be0`](https://github.com/Vedu-2011/ihs-hackathon/commit/aa23be0)
- **Visitors' tables.** Before: when the demo floor was full, a visitor's table could be cleared before a made-up one. After: made-up tables go first. [`ecdd57e`](https://github.com/Vedu-2011/ihs-hackathon/commit/ecdd57e)
- **Security update.** Before: Next.js 16.4.5, with eight [notices](https://github.com/vercel/next.js/security/advisories) published Dec 15, five of them high. After: 16.5.3, which fixes all eight. The other packages `npm audit` listed were updated too, and it now lists none. [`5f2f557`](https://github.com/Vedu-2011/ihs-hackathon/commit/5f2f557)

## 11. Changes for a first-time visitor

Dec 24.

- **Being called.** Before: a sample guest had to open the host stand, type a PIN, clear a table and pick themselves. After: "Call me to a table" on their own page
  does it in one tap, with the same hold and the same green screen. Only sample guests get the button. A guest who typed a name, or is in a real restaurant's line, never does. [`1881c3c`](https://github.com/Vedu-2011/ihs-hackathon/commit/1881c3c)
- **What LineLess is.** Before: the home page showed a headline and a room, but never said who it was for. After: one sentence says so, and the guest's own phone
  is beside the room. [`d59918e`](https://github.com/Vedu-2011/ihs-hackathon/commit/d59918e)
- **Before and after page.** Before: only the video and these notes showed November. After: `/then-and-now` shows the same link, the same four guests and the same Spanish phone, before and after. [`d59918e`](https://github.com/Vedu-2011/ihs-hackathon/commit/d59918e)
- **The link preview.** Before: a pasted link showed words only. After: it shows the top of the home page, fitted to the shape of a link card. [`47327ee`](https://github.com/Vedu-2011/ihs-hackathon/commit/47327ee)
- **Called at the same moment.** Before: if you were called in the same instant a made-up guest was being seated, they could take your table. After: it stays yours. A test
  checks that exact moment. [`e03a9db`](https://github.com/Vedu-2011/ihs-hackathon/commit/e03a9db)
- **Demo guests and wrong addresses.** Before: a guest who typed a name in the demo waited for a host who doesn't exist, and a wrong address showed a bare 404. After: the guest is
  pointed to the host stand, and a wrong address shows a page with a link home. [`81e1d31`](https://github.com/Vedu-2011/ihs-hackathon/commit/81e1d31)
- **Full sample restaurant.** Before: after eleven people called themselves, every table was held for 10 minutes and the next person got an error. After: when every table is
  promised, whoever has seen the green screen for a minute gives theirs up. Nobody still waiting loses their place. [`93463f7`](https://github.com/Vedu-2011/ihs-hackathon/commit/93463f7)
- **The menu.** Before: on a phone, "Order while you wait" opened behind a big "Total $0.00" bar that covered the first dishes. After: it opens on the dishes, and the total comes once
  you pick something. [`205133f`](https://github.com/Vedu-2011/ihs-hackathon/commit/205133f), [`51d7959`](https://github.com/Vedu-2011/ihs-hackathon/commit/51d7959), [`8b56b8f`](https://github.com/Vedu-2011/ihs-hackathon/commit/8b56b8f)

## 12. Fewer effects

Dec 24. I asked for fewer effects. The home page changed again after this (section 14).

- **Movement.** Before: tables dropped into a tilted room, a phone slid up, and lights pulsed on the home page, the ready screen and the host map. After: one effect is
  left, your page turning green when your table is ready. Everything that pulsed now has a plain ring, a color or a word, like "Loading tables…". [`74470af`](https://github.com/Vedu-2011/ihs-hackathon/commit/74470af)
- **First screen.** Before: two links and a button. After: one sentence and one button, and they fit on one screen with the room and the guest's phone on a 375x812 phone and a 1440x900 laptop.
- **Smaller page.** `tw-animate-css` is gone, and the home page is about 30 KB lighter.

## 13. Fixes for bad Wi-Fi and other problems

Dec 24. This was another round of trying to break it, mostly on bad Wi-Fi. Each fix started with a test that failed. The full list is in [STRICT-REVIEW.md](STRICT-REVIEW.md).

- **Tapping Join twice.** Before: if the first answer got lost on bad Wi-Fi, tapping again put you in line twice. After: the page asks about the same try, so you keep one place,
  even after a reload or a changed party size. The host's "Add walk-in" does the same, also after Cancel. A different name is always a new party. [`c51bfcb`](https://github.com/Vedu-2011/ihs-hackathon/commit/c51bfcb) [`1b37172`](https://github.com/Vedu-2011/ihs-hackathon/commit/1b37172) [`e22cb02`](https://github.com/Vedu-2011/ihs-hackathon/commit/e22cb02) [`a104b00`](https://github.com/Vedu-2011/ihs-hackathon/commit/a104b00)
- **Pretend nights.** Before: two pretend nights with 16 server crashes each left 31 extra spots in line. After: the same two nights left 0, but the guests, the clock and the database are pretend. [How it was scored](STRICT-REVIEW.md)
- **Spot that didn't load.** Before: if your saved spot couldn't load, the page let you join a second time. After: it checks first, and shows your spot when the network is back. Two tabs on one phone share one place. [`1b37172`](https://github.com/Vedu-2011/ihs-hackathon/commit/1b37172) [`e22cb02`](https://github.com/Vedu-2011/ihs-hackathon/commit/e22cb02)
- **Half-saved seats.** Before: if the database failed in the middle, the table stayed taken by a guest who wasn't there. After: it is free again within 30 seconds, and a
  Seated tap that did work no longer shows an error. [`c51bfcb`](https://github.com/Vedu-2011/ihs-hackathon/commit/c51bfcb)
- **Private links.** Before: the staff screen's data held the private link of a called guest, which could take them out of line. After: it holds only the name and party size. [`c51bfcb`](https://github.com/Vedu-2011/ihs-hackathon/commit/c51bfcb)
- **At the host stand.** Before: a slow answer could put an old line back on screen, a dropped connection wiped the PIN you had typed, and one slip on Remove lost a guest's place.
  After: old answers are ignored, the PIN stays, and Remove asks first. The top of the "Add walk-in" box was cut off on a very small phone; now it fits. A big pre-order total like $1,234.50 split over two lines on a phone; now it stays whole. [`1b37172`](https://github.com/Vedu-2011/ihs-hackathon/commit/1b37172) [`e22cb02`](https://github.com/Vedu-2011/ihs-hackathon/commit/e22cb02) [`d42fed2`](https://github.com/Vedu-2011/ihs-hackathon/commit/d42fed2)

## 14. A new front page

Dec 24. Only the home page and the link picture changed. The app behind them is the same.

- **You see it work first.** Before: a flat plan of the room with a phone beside it. After: table 6 comes free, and the phone turns green. It plays once, and stays still if your device asks for less motion. [`3fc4ca7`](https://github.com/Vedu-2011/ihs-hackathon/commit/3fc4ca7) [`a0ea4bf`](https://github.com/Vedu-2011/ihs-hackathon/commit/a0ea4bf) [`b891313`](https://github.com/Vedu-2011/ihs-hackathon/commit/b891313)
- **You can be the host.** Before: pictures of the host stand and the guest page. After: both side by side, and your tap on "Notify Alex" turns the phone green. This one is a copy with nothing behind it. The real ones are a tap away.
- **Old next to new.** After: the November page and today's Spanish page, one behind the other.
- **The limits are on the page.** No real restaurant has used it, only 9% of guests told a range were called inside it (section 15), and nobody who speaks Spanish has checked the Spanish. [`5e35c6f`](https://github.com/Vedu-2011/ihs-hackathon/commit/5e35c6f)

## 15. When the wait is wrong

Dec 24. Dick Larson, who studies waiting in line at MIT, wrote to me: "I like your idea and wish you good luck with implementing it. Key to success is not making any mistakes in system operation."
He hasn't tested LineLess, but his advice made me look at what a guest sees when the wait turns out wrong. The rules for counting were written down before the count: [WRONG-WAIT.md](WRONG-WAIT.md).

- **How often it's wrong.** On ten pretend nights with simulated guests, 954 were told a range: 9% were called inside it, 58% sooner and 26% later. The other 7% are unknown. [`23adcc0`](https://github.com/Vedu-2011/ihs-hackathon/commit/23adcc0)
- **A late guest.** Before: told 15 to 20 minutes and still waiting after 30, a guest just saw a new range. After: the page says "Longer than we said", that we can't tell how much longer, and that they still
  have their place. It gives no new number, because the new one held for only 12% of late guests. [`acc2f60`](https://github.com/Vedu-2011/ihs-hackathon/commit/acc2f60) [`5c7f4db`](https://github.com/Vedu-2011/ihs-hackathon/commit/5c7f4db)
- **The host.** Before: nothing marked a late party. After: "10 min over" is beside the name, with the range they were told. [`acc2f60`](https://github.com/Vedu-2011/ihs-hackathon/commit/acc2f60)
- **Who isn't marked.** Guests who joined before this version, and one-tap visitors in the sample line.

## 16. Small fixes after first-time readers

Dec 24. Three AI readers who had never seen the app went through it. These are the problems they found that I fixed. [`5061e95`](https://github.com/Vedu-2011/ihs-hackathon/commit/5061e95)

- **A party too big for every table.** Before: a party of 8 at a restaurant whose biggest table seats 6 was told "about 16–22 min". After: the page says "Our biggest table seats 6. The host will help you." and gives no time, in English and Spanish. The host's list says no table seats 8.
- **No menu.** Before: a restaurant without a menu still showed "Order while you wait", with nothing inside. After: that box is gone.
- **Seat now.** Before: the "Seat now" switch stayed on from the last walk-in. After: it is off each time the box opens.
- **The demo owner's 91%.** Before: "Estimate accuracy 91%" had no note. After: "Made-up sample data" is right under it.
- **Words about alerts.** The home page, the sign and the link picture no longer say a guest can walk away and be called back, because alerts are switched off on the live site. [`b37da87`](https://github.com/Vedu-2011/ihs-hackathon/commit/b37da87) [`1692b9c`](https://github.com/Vedu-2011/ihs-hackathon/commit/1692b9c) [`3ac7ea2`](https://github.com/Vedu-2011/ihs-hackathon/commit/3ac7ea2)

## 17. Names that delete themselves, PINs you can change

Dec 24. What was checked and how: [SECURITY-CHECK.md](SECURITY-CHECK.md). [`732ddee`](https://github.com/Vedu-2011/ihs-hackathon/commit/732ddee)

- **Guests' names.** Before: kept for good. After: a party's record deletes itself 30 days after joining, on the demo after one day.
- **Made-up parties.** Before: the host removed them one by one. After: "Remove several" lists the newest first and takes them out in one go.
- **A PIN that got out.** Before: it couldn't be changed. After: the owner makes a new one in the settings, and the old one stops at once.
- **Privacy page.** Before: none. After: `/privacy` says what is kept, where and for how long, in English and Spanish. Every page links to it.
- **A quiet month.** Before: a restaurant that never uses the table map looked brand new after 30 days without guests, so the next one was told a table is free. After: that guest gets a normal wait. Not fixed: a place that uses the map for only some parties can still say a table is free after a quiet month. [`8fc341d`](https://github.com/Vedu-2011/ihs-hackathon/commit/8fc341d)

## Still missing

- No real restaurant has used it.
- Longer waits are often wrong. On ten pretend nights, only 9% of guests told a range were called inside it, and most were called sooner. The page now says so when a guest is late, but the ranges are as narrow as before.
- It doesn't send text messages, because they cost money for every guest.
- The closed-page alert is switched off on the live site, so a guest has to keep the page open.
- Alerts on real phones, and heavy traffic on the live site, are untested.
- If the database fails halfway through seating a party, and again while undoing it, that table can show as taken after the guest's record is gone. Staff free it on the table screen: "Guests left?", "Yes, guests left", then "Mark clean".
