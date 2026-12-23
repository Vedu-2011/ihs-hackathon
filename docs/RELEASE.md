# Release LineLess v2

**Verdict: GO, once the three checks in "Before you start" are done.** They need the Vercel and Upstash accounts, so I could not do them.

**Version to release:** branch `v2`, app code at commit `49d5e09` (it adds the alert address fix; without it some guests cannot turn alerts on); anything after it on `v2` is documents only. The live site runs `6d1dd4b` (Nov 4), which is a direct ancestor, so
nothing on `main` can conflict.

Not done here: nothing was deployed, `main` was not touched, and no real Redis or real phone was used.

## Before you start

1. **Decide the Next.js version.** v2 is on 16.4.3, which has 7 moderate security notices. One is about shared page caches on
   addresses like `/r/<name>`, a setup this app uses. I did not check whether it can be exploited here. `next build` on this Mac also sometimes stops
   with `SecurityFatalError`; running it again passes. The smallest fixed version is 16.4.6. I tried it in a throwaway copy:
   the 418 tests of that hour, the build (no stop) and 11 phone browser tests passed, the old demo flow included. **My pick: yes.** Run
   `npm install next@16.4.6 eslint-config-next@16.4.6` as its own commit, then the full gate.
2. **Settings in Vercel, Production** (project `ihs-hackathon`). Names only; never put the values in the repo.

| Name | Needed? | Note |
| --- | --- | --- |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Yes | Already used by the November app. `UPSTASH_REDIS_REST_URL` and `_TOKEN` work too. Without them every visitor sees different data |
| `HOST_PIN`, `STAFF_PIN`, `OWNER_PIN` | Yes | For the sample restaurant only. **Must be 713206, 482915 and 359148**: the sign-in screen now shows those |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Yes, new | Without both, the "Alert me" button is hidden. The pair is in `.env.local` of the `lineless--guest` folder. Set once and keep: a new pair breaks alerts already turned on |
| `VAPID_SUBJECT` | No | Defaults to the live address |
| `LINELESS_KEY_PREFIX` | **Must not be set** | It would hide all saved data |

   I could not read which ones are set (the Vercel command hung), so check with `vercel env ls production`.
3. **Check the Upstash plan's daily limit.** Every open host screen makes about 12,600 database commands an hour and every
   waiting guest about 7,200. They pause while the tab is hidden. Close spare host tabs during judging.

## Steps

1. Note the current production deployment in Vercel, for undo.
2. Add the settings above. They only take effect on the next deploy.
3. In a clean checkout of the tip of `v2`: `rm -rf .next && npm ci && npm test && npm run build`.
4. Take the MAIN LOCK. `git merge --no-ff v2` into `main` and push. One merge commit makes undo one step. Vercel deploys `main` by itself.
5. When it is live, do the 3-minute check below. Then release the lock.
6. On `/host/demo`, tap **Reset demo** once, so judges start with a fresh line.
7. Make the GitHub repo public, or share it with the judges. It is private today, so every commit link is a dead page for them.

## 3-minute check on the live site

This is also the first time v2 meets a real Redis.

1. Home page: tap **Join the sample line**. You get a number.
2. Tap **Open the host stand**, enter the PIN it shows, clear a table if asked, and drag yourself onto it. The first tab says your table is ready.
3. `/start`: open a line with a made-up name. Open its host page with its own PIN. The demo's PIN must be refused there.
4. On a phone: turn on the alert, lock it, and call that party from a laptop. If nothing arrives, the page must still chime when open.
5. `/insights/demo` with the owner PIN shows the sample week.

If 1, 2 or 3 fails, undo.

## Undo

- **Fast, under a minute:** in Vercel, open the old production deployment and choose Instant Rollback. The
  free plan can only go back one deployment, so roll back before deploying anything else. After a rollback Vercel
  stops putting new pushes live by itself until you promote a deployment again.
- **In git:** `git revert -m 1 <the merge commit>` and push. Never reset or force-push `main`.
- **Data:** nothing to undo. v2 keeps the November keys and adds new ones beside them (restaurants, layouts, PIN counters, push addresses).
  The November app ignores those, so lines opened at `/start` show "Restaurant not found" until v2 is back.

## Old saved data

- The demo's parties, orders, held tables and table states keep loading: `src/lib/november-data.test.ts` starts from that
  saved form. A reviewer also wrote data with the real November code and worked it with v2.
- Parties still "waiting" from November show as removed (12-hour rule). Their records are not changed.

## Known limits

- A new restaurant's tables all start as free. If it opens its line with guests already eating, the host has to add and seat
  them first (the sign-up page says so), or the line is told a table is free when it isn't.
- If a database reply is lost after a save, the retry can report "someone else changed this". The save is kept, but that guest's alert may not be sent.
- Every refresh reads every party a restaurant has had, so a very busy restaurant gets slower over weeks. Fine for judging.
- Not tested: real Redis, real iPhones or Android phones, heavy traffic on the live site, the Spanish by a Spanish speaker.
- Gallery cards showing the home, join, sample and host screens are from before the last fixes.

## Right after the release, before the video goes up

Open a line named "Sunny Corner Cafe" on the live site. The video shows its address and a scannable sign, and they should work.
