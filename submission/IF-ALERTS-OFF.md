# If alerts stay off (or go on)

On Dec 23, 2026 the live site had no "Alert me" button, because its two alert settings are missing. The page, the door sign, five cards and the
first video still talk about the alert. Pick one path. The write-up is ready for both: [DEVPOST-ALERTS-OFF.md](DEVPOST-ALERTS-OFF.md) and [DEVPOST-ALERTS-ON.md](DEVPOST-ALERTS-ON.md).

## Path A: alerts go on

The exact edits for step 5, and one command that makes them, are in [ALERTS-ON-STEPS.md](ALERTS-ON-STEPS.md).

1. Add `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in Vercel and deploy again (`docs/RELEASE.md`).
2. On the live site, turn on one alert, close the page, call that party and see it arrive. If it doesn't, use path B.
3. Paste [DEVPOST-ALERTS-ON.md](DEVPOST-ALERTS-ON.md).
4. Use the 12 cards and thumbnail in [GALLERY.md](GALLERY.md), and the video `lineless-v2-voice.mp4` (2:38).
5. These lines then say something old. Change them to "alerts are on", with the date and what you saw arrive: `docs/RELEASE.md` "Still open" 1, `docs/TESTING.md` "Not tested"
   (a real push since the Next.js update), CLAIMS.md "On the live site", RUBRIC.md (Progress, Execution and Presentation gaps, and "Before submitting" 1), GALLERY.md
   "Cards ... mention the alert", and VIDEO.md "Before uploading" 3.

## Path B: alerts stay off

1. Make the text changes below. This does all of them at once and stops if any old text doesn't match. `$LL` is my own folder for the pictures, video and helper scripts. It is not in this repo.
   `node $LL/alerts-off/apply.mjs <repo folder>`
   Run it before writing down that Sunny Corner Cafe is open: change 11 names the cafe, and still says it is not.
   Then paste [DEVPOST-ALERTS-OFF.md](DEVPOST-ALERTS-OFF.md) into Devpost.
2. The home page and door sign changes need a deploy, which means the usual gate and a merge. The link picture shows the home page's headline, so make it again
   (`npm run build`, start the app, `node scripts/link-card.mjs <its address>`).
3. **Cards:** leave out `07-alert.jpg`. Take 06, 08, 11 and 12 from `$LL/gallery/alerts-off/`. That makes 11 cards and the thumbnail. All captions stay as they are.
4. **Video:** upload `lineless-v2-voice-alerts-off.mp4` (2:14), not the first one. The music credit in [VIDEO.md](VIDEO.md) still goes in its description.
5. **Voice:** already in that file. Nothing to record.
6. When the cafe is open and the video is up: [LAST-EDITS.md](LAST-EDITS.md).

### What changed on the cards

| Card | Old | New |
| --- | --- | --- |
| 06 | Know your wait. Go for a walk. | Know your wait. Right on your phone. |
| 06 | When it's time, the whole screen says so and names the table. | Keep the page open. When it's time, the whole screen says so and names the table. |
| 06 | Picture with the "Alert me" button | Picture without it, as the live site shows it |
| 07 | The alert, 0.6 s | Not used |
| 08 | The sign says: Wait anywhere. We'll update your phone when your table is ready. | The sign says: Keep the page open. It tells you when your table is ready. |
| 11 | The alert goes out as a web push. | Cut |
| 12 | Alerts are untested on real phones. Next: try iPhones and Android phones. | The guest's page has to stay open. Next: switch on alerts and try real phones. |

## Path B: exact text

An empty "New" means delete the old text.

### README: `README.md`

**1.** First paragraph.

Old:

```text
Guests scan a code at the door, see their place and their wait, and go for a walk. The host
```

New:

```text
Guests scan a code at the door and see their place and their wait on their own phone. The host
```

**2.** Guest row.

Old:

```text
order a drink, get the alert. English or Spanish
```

New:

```text
order a drink, see when the table is ready. English or Spanish
```

**3.** Limits.

Old:

```text
- The closed-page alert worked in Chromium on a Mac. Real iPhones and Android phones are untested, and an iPhone needs
  the page on its Home Screen first.
```

New:

```text
- A guest has to keep the page open. An alert for a closed page is built and worked in Chromium on a Mac, but it is switched
  off on the live site and untested on real phones.
```

### Patch notes: `docs/PATCH-NOTES.md`

**4.** Table at the top. The work stays listed, and says it is off.

Old:

```text
An alert that arrives with the page closed (tested on a Mac, not on a phone yet) |
```

New:

```text
Built, but switched off on the live site: an alert that arrives with the page closed (tested on a Mac, not on a phone yet) |
```

**5.** Heading of part 4, with one new line under it.

Old:

```text
## 4. An alert when the page is closed
```

New:

```text
## 4. An alert for a closed page (built, switched off on the live site)

The live site hides the "Alert me" button, so guests there have to keep the page open. Everything below was tested on my own Mac.
```

**6.** Still missing.

Old:

```text
- Alerts on real phones, and heavy
```

New:

```text
- The closed-page alert is switched off on the live site, so a guest has to keep the page open.
- Alerts on real phones, and heavy
```

### Home page: `src/app/page.tsx`

**7.** Headline (the home page changed on Dec 24, 2026).

Old:

```text
Go for a walk.
```

New:

```text
Right on your phone.
```

**8.** The second of the three steps.

Old:

```text
so Alex goes for a walk.
```

New:

```text
and Alex keeps the page open.
```

### Door sign: `src/app/sign/[slug]/page.tsx`

**9.** The line under the QR code.

Old:

```text
Wait anywhere. We&apos;ll update your phone when your table is ready. No app needed.
```

New:

```text
Keep the page open. It tells you when your table is ready. No app needed.
```

### Release notes: `docs/RELEASE.md`

**10.** The home page no longer says this once 7 is made.

Old:

```text
button is hidden, but the home page still says "Go for a walk."
```

New:

```text
button is hidden.
```

### Rubric check: `submission/RUBRIC.md`

**11.** The cards and video without alerts don't show the button, and the video is shorter.

Old:

```text
Two things in them can't be tried on the live site yet: the "Alert me" button and the Sunny Corner Cafe link. The video is cut (2:38, captions and my own voice)
```

New:

```text
One thing in them can't be tried on the live site yet: the Sunny Corner Cafe link. The video is cut (2:14, captions and my own voice)
```

**12.** Same, in the table.

Old:

```text
Made, 2:38, with my own voice.
```

New:

```text
Made, 2:14, with my own voice.
```

**13.** One card is left out.

Old:

```text
**Evidence.** 12 designed cards
```

New:

```text
**Evidence.** 11 designed cards
```

**14.** "Before submitting" 1.

Old:

```text
1. Add the two alert settings to the live site, or follow [IF-ALERTS-OFF.md](IF-ALERTS-OFF.md), which has every changed line, four cards and a second video ready.
```

New:

```text
1. Put the new home page and door sign words on the live site, before the video goes up.
```

### Video notes: `submission/VIDEO.md`

**15.** Heading.

Old:

```text
# Video: before and after, 2:38 (or 2:14 without alerts)
```

New:

```text
# Video: before and after, 2:14, without alerts
```

**16.** The file.

Old:

```text
- **File:** `lineless-v2-voice.mp4`,
```

New:

```text
- **File:** `lineless-v2-voice-alerts-off.mp4`,
```

**17.** The story.

Old:

```text
the host drags the party to a
  table, and the alert arrives.
```

New:

```text
the host drags the party to a
  table, and her open page says it is ready.
```

**18.** Which one.

Old:

```text
**Two versions, upload only one.** The first shows the alert. If alerts are still off on the live site, upload
`lineless-v2-voice-alerts-off.mp4` instead: see "The version without alerts" and "The versions with my voice" below.
```

New:

```text
**Two versions, upload only this one.** `lineless-v2-voice.mp4` (2:38) shows the alert, which is switched off on the live site.
See "The version without alerts" and "The versions with my voice" below.
```

**19.** "Before uploading" 3.

Old:

```text
3. Add the two alert settings (`docs/RELEASE.md`). Until then the live site has no "Alert me" button, and shots 10 and 15 show something a judge can't try. If they stay off, use the other version.
```

New:

```text
3. Alerts stay off, so put the new home page and door sign words on the live site. This video shows them.
```

### Link picture's description: `src/app/opengraph-image.alt.txt`

**20.** Same headline as 7.

Old:

```text
Go for a walk.
```

New:

```text
Right on your phone.
```
