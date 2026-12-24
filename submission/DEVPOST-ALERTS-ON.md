# Devpost text, alerts ON

Use this one only after a real alert arrived on the live site. If not, use [DEVPOST-ALERTS-OFF.md](DEVPOST-ALERTS-OFF.md). Nothing here has been submitted. Paste each part below the line into the matching box.
Three slots in double brackets wait for Vedhanth: why I came back, the video link and the Lineage link. Fill them before pasting. If there is no true answer for the first, delete it.
Proof for every claim: [CLAIMS.md](CLAIMS.md).

---

### Project name

LineLess

### Tagline

Short (60 characters or less): `A restaurant waitlist an owner can open in about a minute`

Long (only if the box allows it): `A script opened a restaurant's waitlist in 38 seconds. Guests see their wait, go for a walk and get called back.`

### Built with

next.js, react, typescript, tailwindcss, shadcn-ui, upstash, redis, web-push, service-worker, node.js, vitest, playwright, recharts, vercel

### Try it out links

- https://getlineless.vercel.app
- https://github.com/Vedu-2011/ihs-hackathon
- Starting commit: https://github.com/Vedu-2011/ihs-hackathon/commit/6d1dd4ba4e1bc9ed45da0d53ef553db95a53d09b
- Lineage report: [[LINEAGE REPORT LINK]]
- Demo video: [[VIDEO LINK]]

### About the project

**LineLess is a waitlist for small sit-down restaurants. It's my "Unfinished Business" because I left it in November.** Guests scan a code at the door and see their place in line and their wait on their own phone, and can go for a walk. The host calls them back when a table is free. There is no app to download.

[[WHY I CAME BACK]]

On November 4 it worked for exactly one restaurant, and I had made that restaurant up. Now any restaurant can open its own line. A script that types at a set pace and waits a set time on each screen did it in about **38 seconds**. Nearly all of that is pauses I set, so an owner will take longer. I have not timed an owner.

### Try it

**One tap:** open [getlineless.vercel.app](https://getlineless.vercel.app) and tap **Join the sample line**. You get a place in line and a wait at a made-up restaurant. No typing. Then tap **Call me to a table** and your page turns green with your table number. Or call yourself from the real host stand, with the PIN it shows.

**See what changed:** [getlineless.vercel.app/then-and-now](https://getlineless.vercel.app/then-and-now) puts the November 4 screens beside today's.

**To try all of it:**

1. Open [getlineless.vercel.app/start](https://getlineless.vercel.app/start), type a made-up restaurant name, and tap **Open my line**. Write down the three PINs.
2. Tap **Try joining** on your phone and get in line. Tap **Español** if you like.
3. Open the host stand with the host PIN and drag your party onto a free table, then pick **Tell them it's ready and hold it**. Your phone changes within a few seconds.

The old demo still works too: join at [/r/demo/join](https://getlineless.vercel.app/r/demo/join), then seat yourself at [/host/demo](https://getlineless.vercel.app/host/demo) with PIN **713206**. If no free table fits you, tap the button that says a table is clean first.

### Where it was, and why it stopped

I built LineLess alone for Mini VikingHacks, October 31 to November 5. The starting point is commit [`6d1dd4b`](https://github.com/Vedu-2011/ihs-hackathon/commit/6d1dd4ba4e1bc9ed45da0d53ef553db95a53d09b) from November 4. The demo worked: join by QR code, wait estimate, pre-order, host stand, staff board and an owner page.

But White Crab, the demo restaurant, was written into the code. Any other link said "Restaurant not found." My own plan listed sign-up, more than one restaurant and a table map under "do NOT build."

It didn't place. My next hackathon started and I left it there.

### Progress: what changed this week

| | November 4 | Now |
| --- | --- | --- |
| **Who can use it** | One made-up restaurant | Any restaurant: name, tables, short menu, its own PINs and a QR sign to print |
| **Seating guests** | Take the suggested table, or pick from a list | Drag the party onto a map of the room, or tap, or use the keyboard |
| **Guest's language** | English | English or Spanish, picked from the phone's settings |
| **"Your table is ready"** | A chime, if the page is still open | An alert that arrives with the page closed (tested on a Mac, not on a phone yet) |
| **Trying it out** | Type a name first | One tap on the home page, and a new look on every screen |
| **Automated tests** | 200 | 559 (431 when I made the video), plus browser tests at phone and laptop size |

Each change has a before, an after and its commit in the [patch notes](https://github.com/Vedu-2011/ihs-hackathon/blob/main/docs/PATCH-NOTES.md).

### Execution: what was tested

The first thing that can go wrong with many restaurants is mixing them up, so a script opened 50 made-up restaurants on my own computer and sent 400 simulated guests through them at once. It searched all 22,950 answers for anything from another restaurant and found **0 mix-ups**. Most of them, 19,600, were one check: looking up a guest through the wrong restaurant. One more run had the check broken on purpose to make sure the test could fail, and it did.

Trying to break it also found real holes in the new code, and they're fixed now. The worst one let a staff tablet sign in again and again to get more guesses at the owner's PIN. Signing in again no longer gives new guesses.

With the latest fixes in, I ran two pretend Friday nights on my own computer: 421 made-up parties at three restaurants, with the server killed once each night. Nobody was lost, put in line twice or called twice. In two harsher nights with 16 crashes each, guests who tapped Join again got 31 extra spots in line. I fixed that and ran the same two nights again: 0 extra spots.

For the alert, a script ran one real push: it turned the alert on, closed the page and sent the same Notify request the host stand sends. The notification showed up 0.6 seconds later, in Chromium on a Mac. In the video, a script tapped the button on the real host screen, and the alert took 1.4 seconds. Turning the alert on was slower: 31 to 78 seconds in three timed tries on a Mac.

### Usefulness: who it helps

- **Guests** don't have to stand at the door guessing. If a table that fits is free and nobody ahead needs it, the page says so. If not, it shows the wait, usually as a range, based on how fast the last few parties were seated and how long each table has been taken. It never assumes meals shorter than 30 minutes. Until two parties have been seated, it starts from a 6-minute guess per party.
- **Hosts** see the line and the room together. A table promised to one party can't be given to another by a late tap.
- **Owners** see how many parties gave up and an estimate of what that cost. A new restaurant sees "Not enough data yet" until about 10 parties, instead of made-up numbers.

### How it works

Next.js and TypeScript on Vercel, with Upstash Redis for the shared state. The guest's place in line and the host and staff screens refresh every 2 seconds.

The hard part, in November and again now, was two people acting at the same moment. Every change to a table or a party checks that nobody else changed it first. If somebody did, the change is tried again on the new state or refused with a plain message.

PINs are stored only as salted hashes.

The alert uses the browser's own notifications, so there is no text message to pay for, and the guest's push address is deleted when the alert is sent.

### What already exists

Restaurant waitlists are not a new idea. [Bzz](https://peerpush.com/p/bzz) lists QR check-in, a drag-and-drop floor plan and a free plan. [TablesReady](https://www.tablesready.com/restaurant-waitlist-software/) lets guests join by QR code and texts them, and [Waitwhile](https://waitwhile.com/pricing/) has a free plan for 50 visits a month. All three list more features than LineLess. LineLess is my own small version with open code. In it, an owner opens a line without talking to anyone, guests get English or Spanish, and the wait is plain arithmetic you can read.

### What I learned

In November, "it works" only meant "it works for my demo." Once there was a second restaurant, the PINs, sample data and even the empty screens were wrong in ways one restaurant could never show.

### Limits

- **No real restaurant has used it yet.** Every restaurant and guest in my tests was made up, so I don't know yet how close the wait times are on a real night.
- **Longer waits are often wrong.** On the two pretend nights, "your table is free" was right 99% of the time: those guests were called within about 5 minutes. When I told guests a wait, only 24% were called within 5 minutes of it, and most were called sooner than I said.
- **A stranger with the join link can still add fake parties.** One internet connection can add 60 in 15 minutes. That makes everyone's wait look longer until the host removes them one by one. A tighter limit would also turn away a full restaurant on one Wi-Fi, so I left it.
- **38 seconds is a script's time, not an owner's.** About 37 of those seconds are pauses I set: 15 to write down the PINs, 9 to read three screens, 5 to type a 25-character name, 4.8 for two menu items and 3 for three table taps. At 2 keys a second instead of 5, the same setup adds up to about 53 seconds, and a longer menu takes longer. I have not timed an owner.
- **On an iPhone, the alert only works after the guest adds the page to the Home Screen.** [Apple requires it](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/). The page shows the steps, and it still chimes while it is open. I haven't tested alerts on a real iPhone or Android phone.
- **The Spanish is machine-translated** and no Spanish speaker has checked it. Host, staff and owner screens are in English only.
- **I haven't tested heavy traffic on the live site.** The 50-restaurant test ran on my own computer with data kept in memory, not on the live database.
- **A new restaurant's tables all start as free.** If guests are already eating, the host has to add and seat them first, or the line is told a table is free when it isn't.

### What's next

1. Get one real restaurant to try it for one busy evening, and time the owner setting it up.
2. Have a Spanish speaker fix the guest pages.
3. Test the alert on real iPhones and Android phones.

### How I used AI

AI wrote the code: Claude Code and Codex in November, Claude Code this week. It also wrote and ran the tests, reviewed the changes, translated the Spanish, and helped me plan and write this page. I picked this project and made the final call on what to build. LineLess itself has no AI in it: the wait time and the lost-revenue number are plain arithmetic you can read in the code.
