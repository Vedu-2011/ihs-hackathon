# Release LineLess v2

**Released Dec 23, 2026.** `main` is at `a80e891`, a merge of v2 at `793e994`. The live site shows v2 and the repo is public.

**Still open, in this order:**

1. **Alerts are off on the live site.** Add `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (table below) and deploy again. Until then the "Alert me"
   button is hidden.
   What to change if they stay off, or once they are on: `submission/IF-ALERTS-OFF.md`.
2. **"Sunny Corner Cafe" is not open on the live site.** Its link is in the video and still says "Restaurant not found".
3. Whether the 3-minute check, the demo reset and the Upstash limit were done is not recorded here.

**Next release (built, not live yet):** the tip of `v2-app`. It has 8-digit PINs for new restaurants, five security fixes, a sample line that refills itself,
Next.js 16.5.3, and clearer errors and keyboard use on the forms. What changed: `docs/PATCH-NOTES.md`, section 10.
The branch `release-v3` holds all of it plus the bad Wi-Fi fixes, the new home page and the words for a late guest (sections 11 to 15).
The branch `release-v4` is `release-v3` plus the alerts-off words and the small fixes in section 16. It is the one to ship, and it is not merged yet.
The branch `judge-round-2` adds the first ten seconds on top of it (section 11): the home page's phone, calling yourself, and `/then-and-now`. That page shows Sunny
Corner Cafe working, so open that restaurant on the live site first (point 2).

The rest of this page is the plan the release followed, kept for undo and for the next release.

**Version released:** branch `v2`, app code at commit `500a165af8e98336633c268b4432982afde6019d` (`500a165`). It has the Next.js 16.4.5 update, the softer alert words and
the alert address fix from `49d5e09`. Anything after it on `v2` is documents only. Before it, the live site ran `6d1dd4b` (Nov 4), a direct ancestor.

Before the release, no real Redis and no real phone was used in testing.

## Before you start

1. **Next.js: done.** v2 moved from 16.4.3 to 16.4.5 for seven notices from November (`b2ef2e1`). Eight more came out on Dec 15 (five high,
   three medium). They touch 16.0.0 to 16.5.1, so the version after `a80e891` is on 16.5.3 (`5f2f557`). The live site has 16.4.5 until that version is released.
   If a build ever stops with `SecurityFatalError`, a newer notice is out: update Next.js first. The build on 16.5.3 passes.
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
7. Make the GitHub repo public. Done Dec 23.

## 3-minute check on the live site

This is also the first time v2 meets a real Redis.

1. Home page: tap **Join the sample line**. You get a number.
2. Tap **Call me to a table**: the page turns green with a table number. Then join the sample line again, tap **Or do it from the host stand**, enter the PIN it shows, clear a table if asked, and drag yourself onto it. The first tab says your table is ready. Then seat yourself. Calling and seating use the new save script (`KEEPTTL`), which has never run on the real database: if either shows an error, undo.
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
- **For the version after `a80e891`:** new restaurants get 8-digit PINs, and `a80e891` takes only 6. Rolling back to `a80e891` locks out the staff of
  restaurants opened after this version, until it is back. Their data is kept. Restaurants opened before it keep their 6-digit PINs and are not affected.

## Old saved data

- The demo's parties, orders, held tables and table states keep loading: `src/lib/november-data.test.ts` starts from that
  saved form. A reviewer also wrote data with the real November code and worked it with v2.
- Parties still "waiting" from November show as removed (12-hour rule). Their records are not changed.

## Known limits

- A new restaurant's tables all start as free. If it opens its line with guests already eating, the host has to add and seat
  them first (the sign-up page says so), or the line is told a table is free when it isn't.
- If a database reply is lost after a save, the retry can report "someone else changed this". The save is kept. If it was a Notify, the guest is still alerted when the host taps it again.
- A screen reads the last 24 hours of parties plus a few older ones. Since Dec 24 a party's record, with the guest's name, deletes itself 30 days after joining (one day on the demo). Records from before that get an end date by themselves the first time the new version runs, a week away at the earliest.
- Joins are limited to 60 per connection in 15 minutes and 150 per restaurant in five (300 and 600 on the demo), so a full restaurant on one Wi-Fi still fits. The host can remove several parties at once (`docs/SECURITY-CHECK.md`).
- **Reset demo** keeps everyone who joined in the last 10 minutes, so a judge who just joined keeps their spot, or their table if they were already seated. To clear your own test parties sooner, remove the ones in line and tap **Guests left?** at their tables on `/staff/demo`, then reset.
- For about 10 minutes after this version goes live, a reset can also keep made-up guests the version before it created. Reset once more after that.
- Not tested: the live Upstash database, real iPhones or Android phones, heavy traffic on the live site, the Spanish by a Spanish speaker.
- `npm audit` listed nothing on Dec 23, 2026, after `5f2f557`.

## Right after the release, before the video goes up

Open a line named "Sunny Corner Cafe" on the live site. The video shows its address and a scannable sign, and they should work. Not done as of Dec 23, 6:05 AM PT.
