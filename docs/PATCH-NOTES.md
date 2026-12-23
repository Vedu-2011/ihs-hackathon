# LineLess patch notes

## v2 A — any restaurant can open its own line (Dec 22–23, 2026, branch v2-app)

- **/start** opens a new restaurant in three short steps: name (plus spend per guest and time zone),
  tables counted by seat size, and an optional drinks-and-starters menu. It then shows the join link,
  a printable QR sign, and three PINs (host, staff, owner) once, with an "I wrote down my PINs" step.
- **PINs per restaurant.** Random 6 digits, stored only as salted scrypt hashes, checked per restaurant.
  A PIN from one restaurant never opens another (tested on every protected route). 10 wrong tries from
  one IP lock that restaurant for that IP for 15 minutes. The demo keeps its old PINs and never locks.
- **New restaurants start empty.** Owner insights say "Not enough data yet" until 10 parties.
  "Reset demo", "Add sample guests" and the sample week only exist on the demo.
- **Owner settings** (`/settings/<slug>`, owner PIN): name, spend per guest, time zone, tables and menu.
  A table with guests at it (or held for a party) can't be removed. The demo is read-only.
- **Printable sign** (`/sign/<slug>`): one letter-size page with the name and a QR code.
- **Home page** leads to /start first; the demo is the second link.
- Limit: 10 new restaurants per IP per day.

### Measured setup time (/start → PINs saved)

| Run | 375 px | 1440 px |
| --- | --- | --- |
| Playwright at machine speed (`e2e/new-restaurant.spec.ts`) | 0.6 s | 0.8 s |
| Playwright at a person's pace (`e2e/human-pace.spec.ts`) | 39.4 s | 38.0 s |

"A person's pace" = typing 5 keys a second, 3 s to read each screen, 1 s per extra tap, 15 s to write
down the PINs, a 19-letter name, 3 table taps and 2 menu items. It is an estimate, not a stopwatch on a
real owner. Rerun with `npm run build && HUMAN_PACE=1 npx playwright test human-pace`.
Measured Dec 22, 2026, production build, in-memory store, on a MacBook Pro.

## v2 B: a table map you can drag guests onto (Dec 23, 2026, branch v2-app)

Before: the host saw tables as a plain strip and seated people from a menu.
After: the host sees the room.

- **Live room.** Every table stands where it really is, with chairs, its number and its state in color
  and in words: Free, Seated, Cleaning or "Held: name". It updates with the same 2-second refresh as before.
- **Seat by drag.** Drag a party from the list onto a free table. The app asks "Seat them now" or "Tell
  them it's ready and hold it", because a message to a guest can't be taken back. A party that was
  already told to come is seated right away. Tables that don't fit fade, and a wrong drop says why.
- **Or without dragging.** Tap the party, then the table. On a keyboard, Enter on a party jumps to the
  best free table, Enter puts them there, Escape goes back.
- **Shape your room** (host or owner PIN). Drag tables on a snap grid, or tap one and use the arrow
  buttons or an empty spot, or use the arrow keys. Tables can't overlap. "Tidy rows" starts over.
- **Two hosts at once.** If someone else saved the room first, you choose "Keep my room" or "Use their
  room". If two hosts drop guests on one table, only the first one gets it.
- **Tables change?** A new table gets the next open spot, and a removed one disappears from the map.
- Seating by drag uses the same Seat and Notify checks as the buttons. The server now also remembers
  which table a party sat at, and refuses to seat a party somewhere other than the table they were told.
- "Table N is ready" suggestions now sit under the map, and only show when someone in line fits.
- The host stand's top bar no longer runs off the side of a 375 px phone.
- No new packages. "Reset demo" also puts the demo room back in tidy rows.

## v2 C1 — guest pages in Spanish (Dec 23, 2026, branch v2-guest)

- **Before:** every guest screen was English only, even on a phone set to Spanish.
- **After:** joining, waiting, ordering, "table ready", seated, leaving and every error a guest can hit are in
  English or Spanish. The first language comes from the phone's settings.
- **A switch on every guest screen** ("Español" / "English"). The choice is a session cookie, so it stays for the
  visit. The page's `lang` and title change with it. Host, staff and owner screens are still English only.
- The restaurant's own name and menu show exactly as the restaurant wrote them.
- **The Spanish is machine-translated.** A second AI pass edited it (9 of 91 strings changed). No Spanish
  speaker has checked it yet.
- All the words live in one typed file (`src/lib/i18n/guest-text.ts`): a missing Spanish line fails the type
  check and the tests.
- `e2e/spanish-guest.spec.ts` joins, orders, gets called, is seated and leaves in Spanish at 375 and 1440 px,
  and fails if common English words show up.
- If a guest page crashes, the guest gets a short message in both languages with a retry button (before: the
  framework's default English error page). A menu group with no items no longer shows an empty heading.

## v2 C2 — "table ready" alert on a locked phone (Dec 23, 2026, branch v2-guest)

- **Before:** the guest had to keep the page open to hear the chime.
- **After:** one tap on "Alert me when my table is ready" and the alert arrives with the page closed. The
  browser's permission question only comes after that tap. English and Spanish.
- **iPhone and iPad:** Apple only allows this from the Home Screen, so Safari guests see three short steps first,
  and the page says why. The icon opens that guest's own spot in line,
  in the language they picked.
- **Alerts blocked or not supported:** the page says so, and that it still chimes while it's open.
- **Privacy:** the phone's push address is saved under its own key, never on the party, and no API answer contains
  it. It is deleted when the alert is sent and when the party is seated, leaves, is removed or the demo is reset.
  Anything missed expires after 12 hours. The alert names the restaurant and table, not the guest.
- **Only real push services:** the server refuses any address that isn't Google's, Mozilla's, Apple's or
  Microsoft's push service over https.
- **The host never waits for it.** The alert goes out after the host has their answer. It gets 5 seconds per try and
  one retry. If it fails, the party is still notified and the open page still chimes.
- **Off by default:** without `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` the button is hidden and nothing else changes.

### Checked with a real push

Dec 23, 2026, production build on a MacBook, in-memory store, Playwright's own Chromium (headless): turned the
alert on, closed the page, notified the party from the host API. The notification appeared 0.6 s after the tap,
while no LineLess page was open (one run). Turning the alert on took 31 s in that run, because Chrome's first
sign-up with Google's push service failed and Chrome retried by itself. **Not tested yet: real iPhones and Android phones.**

## v2 D: one look on every screen, and one tap into a sample line (Dec 23, 2026, branch v2-app)

- **Before:** the home page was a headline, a QR card, two buttons and three feature cards. To try the app you
  typed a name. Screens mixed pills, capital-letter labels, pastel cards and a small-code font.
- **After, home page:** one line, one button and the dining room. The room is the same table map the host uses.
- **One tap joins a sample line.** "Join the sample line" puts you in the line at White Crab, a made-up restaurant, and opens
  your own place and wait. No typing, no sign-up. The join and waiting pages say it is a sample.
- **Every other screen** uses the same colors, type and shapes: start, PINs, sign, host stand, staff, insights,
  settings, join and status. The PIN page's heading can be read now (before: navy on navy).
- **Insights** opens with the dollars lost, with no card around it. The numbers are the same as before.
- **Motion** only says what changed, and stops when the phone asks for less motion.
- `e2e/one-tap.spec.ts` checks that one tap shows a place in line within 10 seconds. `e2e/axe.spec.ts` fails on any serious or critical
  accessibility problem. Both run at 375 and 1440 px.
- On a phone-sized screen with the processor slowed 4 times and slow 4G, the main content of four pages (home, start, join,
  sign) showed in 0.4 to 1.3 seconds and nothing jumped (layout shift 0.001 or less). One run on a MacBook, not a real phone.
- No new packages.

## v2 — trying to break it (Dec 23, 2026, branch v2-guest)

- **Checked:** 50 made-up restaurants and 400 simulated guests at once, locally. Nothing crossed over.
- **PIN guesses.** Before: a staff tablet could sign in again and get 10 new guesses at the owner PIN.
  After: 10 per 15 minutes, however often it signs in. A signed-in tablet's own PIN never locks.
- **Joining in a loop.** Before: no limit. After: 60 joins per restaurant and Wi-Fi in 15 minutes. English and Spanish.
- **Names.** Before: a name could be invisible or flip the text next to it. After: refused or cleaned.
- **Tables.** Before: a table held for a guest who left couldn't be removed, and a guest told a table that was
  removed at that moment couldn't be seated. After: both work.
- What was run, the counts and what wasn't tested: `docs/TESTING.md`.
