# Alerts on: the steps, ready to run

This is path A from [IF-ALERTS-OFF.md](IF-ALERTS-OFF.md). Alerts on or off is decided by Friday, Dec 25, 12 PM PT. Nothing on this page has been done yet.

**Don't change the text before step 3 worked.** It says an alert arrived on the live site.

1. **Add the two settings in Vercel, Production** (project `ihs-hackathon`): `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. The pair is in `.env.local` of the
   `lineless--guest` folder. Copy them as they are. Never make a new pair and never put the values in the repo.
2. **Deploy to production** the usual way, with the MAIN LOCK. Settings only count from the next deploy.
3. **Test it once on the live site, on a Mac in Chromium.** Join a line, tap "Alert me when my table is ready" and wait until the page says it is on (it took 31 to 78 seconds
   in earlier tries). Close the page. Call that party from the host stand. Write down the date and what you saw.
   - No alert? Stop here and use path B in [IF-ALERTS-OFF.md](IF-ALERTS-OFF.md).
   - Tested on a real phone instead? Stop and tell the planner: the lines that say "not on a phone yet" would need other words.
4. **Make the text changes below.** One command makes all of them, or none if any old text doesn't match. `$LL` is my own folder for the pictures, video and helper scripts. It is not in this repo.

   ```
   node $LL/alerts-on/apply.mjs <repo folder> --date "Dec 24, 2026" --saw "the alert showed up a few seconds later"
   ```

   The date and the words after `--saw` are examples. Put in the real ones. `--saw` follows a colon and gets a period after it, so start small and leave the period off.
   To only see if everything fits, use `--check` in place of `--date` and `--saw`.
5. Read `git diff`, commit, push. Then paste [DEVPOST-ALERTS-ON.md](DEVPOST-ALERTS-ON.md) into Devpost.
6. **Cards and video:** the 12 cards and thumbnail in [GALLERY.md](GALLERY.md), and `lineless-v2-voice.mp4` (2:38).

**Order:** run step 4 before writing down that Sunny Corner Cafe is open. Change 11 also names the cafe, and still says it is not open.
When the cafe is open and the video is up, [LAST-EDITS.md](LAST-EDITS.md) fixes those lines.

Never run this and the path B command on the same copy.

Not changed: the scores in RUBRIC.md. The home page, door sign, README and patch notes already fit alerts being on.

## Path A: exact text

`{{DATE}}` and `{{SAW}}` are filled in by the command. An empty "New" means delete the old text.

### Release notes: `docs/RELEASE.md`

**1.** "Still open" 1.

Old:

```text
1. **Alerts are off on the live site.** Add `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (table below) and deploy again. Until then the "Alert me"
   button is hidden, but the home page still says "Turn on the alert and it can reach you with the page closed."
   What to change if they stay off, or once they are on: `submission/IF-ALERTS-OFF.md`.
```

New:

```text
1. Done {{DATE}}: **alerts work on the live site.** One was turned on there, the page was closed and that party was called: {{SAW}}.
```

**2.** "Known limits".

Old:

```text
- Not tested: the live Upstash database, real iPhones
```

New:

```text
- Not tested: the live Upstash database (beyond one alert check on the live site), real iPhones
```

### Testing: `docs/TESTING.md`

**3.** Top of the page.

Old:

```text
themselves, with the in-memory store. The live site and the live database were never touched.
```

New:

```text
themselves, with the in-memory store. The one exception is the alert check on the live site on {{DATE}}, under "Not tested".
```

**4.** "Not tested", the real push.

Old:

```text
- **A real push since the Next.js update.** The two real ones (0.6 and 1.4 seconds) ran on 16.4.3. The browser tests use a stand-in.
```

New:

```text
- **More than one real push since the Next.js update.** The only one was on the live site on {{DATE}}: {{SAW}}. The two timed ones (0.6 and 1.4 seconds) ran on 16.4.3. The browser tests use a stand-in.
```

**5.** "Not tested", Redis.

Old:

```text
- **The live database, Upstash.** Not tried here.
```

New:

```text
- **The live database, Upstash, beyond the one alert check on the live site.** Not tried here.
```

### Claims: `submission/CLAIMS.md`

**6.** The alert row.

Old:

```text
two real pushes, 0.6 s and 1.4 s (filmed), in `docs/PATCH-NOTES.md` part 4.
```

New:

```text
two timed real pushes, 0.6 s and 1.4 s (filmed), in `docs/PATCH-NOTES.md` part 4, and one on the live site on {{DATE}}. Turning it on took 31 s (`docs/PATCH-NOTES.md` part 4), 61 s and 78 s ([VIDEO.md](VIDEO.md)).
```

**7.** "On the live site".

Old:

```text
Not true there yet (looked again about 11:33 AM PT, same): the alert is off, because its two settings are missing (a guest's Home Screen file answers 404, which happens only then).
```

New:

```text
Alerts are on there since {{DATE}}. One was turned on, the page was closed and that party was called: {{SAW}}.
```

### Rubric check: `submission/RUBRIC.md`

**8.** Progress gaps.

Old:

```text
 The new alert is hidden on the live site until its two settings are added.
```

New:

```text
 The live site has the new alert since {{DATE}}.
```

**9.** Execution gaps.

Old:

```text
Alerts are untested on real phones and switched off on the live site. The full test run was local; no test here has run v2 on the live database.
```

New:

```text
Alerts are untested on real phones. The full test run was local; on the live site, one alert check is recorded ({{DATE}}).
```

**10.** Presentation gaps.

Old:

```text
Two things in them can't be tried on the live site yet: the "Alert me" button and the Sunny Corner Cafe link.
```

New:

```text
One thing in them can't be tried on the live site yet: the Sunny Corner Cafe link.
```

**11.** "Before submitting" 1.

Old:

```text
1. Add the two alert settings to the live site, or follow [IF-ALERTS-OFF.md](IF-ALERTS-OFF.md), which has every changed line, four cards and a second video ready.
```

New:

```text
1. Done {{DATE}}: the live site has alerts, and one arrived there with the page closed.
```

### Gallery notes: `submission/GALLERY.md`

**12.** Which cards.

Old:

```text
**Cards 06, 07, 11 and 12 mention the alert, and the sign on 08 says "Wait anywhere".** The live site hides the "Alert me" button until its two alert settings are added (`docs/RELEASE.md`).
If they are not added before submitting, leave out 07 and use the 06, 08, 11 and 12 in the `alerts-off/` folder instead. They are ready, with the
same file names and captions. The rest is in [IF-ALERTS-OFF.md](IF-ALERTS-OFF.md).
```

New:

```text
**Cards 06, 07, 11 and 12 mention the alert, and the sign on 08 says "Wait anywhere".** That fits the live site: alerts are on there since {{DATE}}.
Use the 12 cards and the thumbnail above, not the `alerts-off/` folder.
```

### Video notes: `submission/VIDEO.md`

**13.** Which video.

Old:

```text
**Two versions, upload only one.** The first shows the alert. If alerts are still off on the live site, upload
`lineless-v2-voice-alerts-off.mp4` instead: see "The version without alerts" and "The versions with my voice" below.
```

New:

```text
**Two versions, upload only one: the first.** It shows the alert, and the live site has alerts since {{DATE}}. `lineless-v2-voice-alerts-off.mp4` is not needed.
```

**14.** "Before uploading" 3.

Old:

```text
3. Add the two alert settings (`docs/RELEASE.md`). Until then the live site has no "Alert me" button, and shots 10 and 15 show something a judge can't try. If they stay off, use the other version.
```

New:

```text
3. Done {{DATE}}: the two alert settings are on the live site, and one alert arrived there with the page closed.
```
