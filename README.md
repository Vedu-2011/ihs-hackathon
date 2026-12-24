# LineLess

A waitlist for small sit-down restaurants. Guests scan a code at the door and see their place and their wait on their own phone. The host
drags them onto a free table, and their phone tells them it's ready. No app to download, no text messages to pay for.

**Try it:** [getlineless.vercel.app](https://getlineless.vercel.app). Tap **Join the sample line**, then **Call me to a table**.
[/then-and-now](https://getlineless.vercel.app/then-and-now) puts November's screens beside today's. The sample restaurant's PINs are on its sign-in screens. To open a line for your own restaurant,
go to [/start](https://getlineless.vercel.app/start).

## Where it started

On November 4, 2026 this worked for one made-up restaurant: commit
[`6d1dd4b`](https://github.com/Vedu-2011/ihs-hackathon/commit/6d1dd4ba4e1bc9ed45da0d53ef553db95a53d09b). Everything since then,
before and after, is in the [patch notes](docs/PATCH-NOTES.md).

## The screens

| Who | Where | What it does |
| --- | --- | --- |
| Owner | `/start`, `/settings/<name>`, `/insights/<name>` | Open a line, change tables and menu, see what long waits cost |
| Guest | `/r/<name>/join` | Join, see the wait, order a drink, see when the table is ready. English or Spanish |
| Host | `/host/<name>` | The line and a map of the room. Seat people by drag, tap or keyboard |
| Staff | `/staff/<name>` | Mark tables empty and clean, see the orders |
| Door | `/sign/<name>` | A one-page QR sign to print |

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer in version 22, or version 24 or newer.

```bash
git clone https://github.com/Vedu-2011/ihs-hackathon.git
cd ihs-hackathon
npm ci
npm run dev
```

Then open [localhost:3000](http://localhost:3000). It needs no accounts: without a database it keeps everything in memory and
forgets it when it stops. The sample restaurant's staff screens need `HOST_PIN`, `STAFF_PIN` and `OWNER_PIN` in `.env.local`. Every setting is listed in
[docs/RELEASE.md](docs/RELEASE.md).

```bash
npm test                                  # unit and route tests
npx playwright install chromium           # once: the browser the next line uses
npm run build && npx playwright test      # browser tests, phone and laptop size
```

## How it works

Next.js and TypeScript, with Upstash Redis for the shared state. The guest, host and staff screens refresh every 2 seconds, the join page every 5. Every change to a party or
a table is saved only if nobody else changed it first, so two hosts can't give one table to two parties. The wait is plain
arithmetic you can read in [`src/lib/wait.ts`](src/lib/wait.ts) and [`src/lib/estimate.ts`](src/lib/estimate.ts). There is no AI in the app.

## Limits

- No real restaurant has used it yet.
- A guest has to keep the page open. An alert for a closed page is built and worked in Chromium on a Mac, but it is switched
  off on the live site and untested on real phones.
- The Spanish is machine-translated and not checked by a Spanish speaker.
- Heavy traffic on the live site is untested. What was tested: [docs/TESTING.md](docs/TESTING.md).

I built this alone. AI (Claude Code, and Codex in November) wrote the code and tests; the write-up says how.

## License

My code is under the [MIT License](LICENSE). The packages it uses keep their own licenses, listed in [docs/CREDITS.md](docs/CREDITS.md). The fonts,
Bricolage Grotesque and Hanken Grotesk, are under the SIL Open Font License.
