# Video: before and after, 2:36

For checkpoint x lineage, "Unfinished Business". The video is required and scored. **Not uploaded yet.**

- **File:** `lineless-v2-captions.mp4`, in `~/Hackathons/_data/lineless/video/out/` on the Mac mini (not in git). 1920 x 1080, 30 fps.
- **Sound:** quiet music only. No voice yet, and never an AI voice. To add my own voice, see [RECORDING.md](RECORDING.md).
- **The story:** a made-up cafe opens its line, prints its sign, a guest joins in Spanish, the host drags the party to a
  table, and the alert arrives. The dead end from November is on screen at 0:01, and the same link working is on screen by 0:09.

## Script

The captions and the voice use the same words.

| # | Time | On screen | Caption |
| --- | --- | --- | --- |
| 01 | 0:00.4 to 0:05.2 | Nov 4 live site: "Restaurant not found" | In November, this cafe's link was a dead end. Only one made-up restaurant worked. |
| 02 | 0:05.8 to 0:12.6 | The same address on v2: Alex joins and is #1 | Same link today: a guest types a name, joins the line and sees their place. |
| 03 | 0:13.3 to 0:19.7 | The home page | LineLess is a waitlist for small restaurants. Guests see their wait, go for a walk and get called back. |
| 04 | 0:20.3 to 0:27.7 | My November plan: "Out of scope (do NOT build)" | I built it alone for a hackathon, and it didn't place. My plan ruled out sign-up, more restaurants and a table map. |
| 05 | 0:28.4 to 0:35.4 | Setup on a phone: name, tables, menu | Now any owner can open a line: type a name, count the tables, add a drink. |
| 06 | 0:35.9 to 0:46.6 | The line is open. Big 38 | A script typing at a person's pace did it in 38 seconds. I haven't timed a real owner yet. |
| 07 | 0:47.4 to 0:53.6 | The printed sign with its QR code | Print the sign and tape it to the door. Guests scan it with the phone's camera. |
| 08 | 0:54.4 to 1:00.2 | Nov 4 live site on a phone set to Spanish | Later, the room is full. This guest's phone is set to Spanish. In November, she got English. |
| 09 | 1:00.6 to 1:07.0 | The new join page in Spanish, then #2 | Now the page follows her phone. She sees her place, and a wait of about half an hour. |
| 10 | 1:07.4 to 1:14.6 | "Aviso activado", then the page closes | She turns on the alert, closes the page and goes for a walk. |
| 11 | 1:15.3 to 1:19.3 | Nov 4 host screen: "Which table?" | In November, the host took a suggestion or picked from a list. |
| 12 | 1:19.9 to 1:24.9 | The new host screen: Table 2 is marked clean | Now it's the room itself. A table for two is clean. |
| 13 | 1:25.3 to 1:29.3 | Lucia is dragged onto Table 2 | The host drags Lucia onto it. |
| 14 | 1:29.7 to 1:34.7 | "Tell them it's ready and hold it" | One tap tells her it's ready and holds the table. |
| 15 | 1:35.5 to 1:42.3 | The alert, in its exact words. Big 1.4 s | The alert arrived 1.4 seconds later, with the page closed. |
| 16 | 1:42.8 to 1:48.6 | The green "¡Tu mesa está lista!" screen | She opens it, and her whole screen says her table is ready. |
| 17 | 1:49.4 to 1:58.6 | 50 rooms, 400 dots, big 0 | I ran 50 made-up restaurants and 400 simulated guests at once. Not one answer came from the wrong restaurant. |
| 18 | 1:59.4 to 2:07.4 | November 4 and Now, side by side | The patch notes: one restaurant became any restaurant. A list became the room. English became English or Spanish. |
| 19 | 2:07.8 to 2:15.6 | The last two rows of the same list | A chime on an open page became an alert with the page closed. And 200 tests became 431. |
| 20 | 2:16.4 to 2:21.8 | What's next | No real restaurant has used it yet. Next: one real restaurant, for one busy evening. |
| 21 | 2:22.2 to 2:27.6 | What's next, second half | Then a Spanish speaker to check the words, and alerts on real iPhones and Android phones. |
| 22 | 2:28.4 to 2:35.4 | LineLess, the link, credits | Open your own line at getlineless.vercel.app. AI wrote the code. I chose what to build. |

## What is real, and what is not

| On screen | How it was made |
| --- | --- |
| November 4 pages (01, 08) | Filmed on the live site on Dec 23, 2026, while it still ran commit `6d1dd4b`. View only |
| November 4 host screen (11) | A picture of commit `6d1dd4b` running on my own computer, with its demo guests |
| All "Now" screens | Filmed from v2 at `49d5e09` running on my own computer, with data in memory. The clicks and typing on screen are done by a script. Off screen, the same script filled the other tables, added Marlin and marked Table 2's guests as gone by calling the server directly |
| The web address | The local address is replaced by the live one in the "Guests join here" box, on the sign and in its QR code. The address beside the phones in 01 and 02 is drawn. In 02 the video says the new version was filmed on my own Mac |
| 38 seconds | Middle of six timed runs of a script typing at a person's pace. The clip on screen is a shorter, faster run, and says so |
| The alert (15) | Really sent and really received through Google's push service, with every LineLess page closed. Title and text are copied from what arrived. The phone and card around them are drawn, and the video says so |
| 1.4 seconds | From the script's click on the real host button to the time stamped on the alert. One run, Dec 23, 2026. An earlier run the same day took 0.6 seconds |
| Turning the alert on (10) | The browser signed up with Google's push service before filming, which took 78 seconds on a very busy Mac. The video says so. A first-time guest can wait half a minute or more |
| Between 10 and 14 | About 20 seconds passed in real life. The wait she was told is about half an hour, so a real evening is slower than this |
| 50 rooms and 400 dots (17) | A drawing of the test, not a recording. The numbers are from `docs/TESTING.md` |
| Names | Sunny Corner Cafe, White Crab, Alex, Lucia, Marlin and the rest are all made up |

## Shots that no longer match the app

Checked Dec 23, 2026 against commit `500a165`. Since filming, only the alert words and the Next.js version changed. The captions and the script
make no locked-phone claim, but three shots show the old words on the phone screen:

| Shot | Old words on screen | The app now says |
| --- | --- | --- |
| 02, about 0:09 | "It reaches you with your phone locked." | "It can reach you with this page closed." |
| 09, about 1:05 | "Te llega aunque el teléfono esté bloqueado." | "Puede llegarte con esta página cerrada." |
| 10, about 1:10 | "Puedes bloquear el teléfono. Te avisaremos cuando tu mesa esté lista." | That it works with the page closed, and is not tested on real phones yet |

**Film these three again before uploading**, because that claim was never tested. Filming again also gives a new alert time (see the end).

## Music

"Wholesome" by Kevin MacLeod, from incompetech.com, downloaded Dec 23, 2026. ISRC USUAN1900022. License: Creative Commons
Attribution 4.0. It is cut to length, faded and turned down. The credit is on the last screen. **Also paste this in the video's description:**

```
"Wholesome" Kevin MacLeod (incompetech.com)
Licensed under Creative Commons: By Attribution 4.0
https://creativecommons.org/licenses/by/4.0/
```

YouTube may still show a music notice. If it does, the license above is the answer to it.

## Before uploading

1. Release v2 to the live link first. Until then the links in the video show the November app.
2. Right after the release, open a line named "Sunny Corner Cafe" on the live site. If somebody scans the sign in the video
   or types its address, it should work, not say "Restaurant not found".
3. Read the live rules once more for length and required words. Plan: 2 to 3 minutes, before and after, patch notes.
4. If a number changes, change it in `timeline.js` and `stage.html`, then draw the video again.

## Make it again

From a folder with v2 built (`npm run build`), with `V=~/Hackathons/_data/lineless/video`:

```
bash $V/scripts/serve.sh "$PWD"                     # its own tab: v2 on port 3140, never the live database
PUSH_KEY=$(cat /tmp/ll1-push-key.pub) node $V/scripts/record.mjs $V/clips   # needs a freshly started server
node $V/scripts/cut.mjs video $V/out/picture.mp4   # draws it
bash $V/scripts/sound.sh "" $V/out/lineless-v2-captions.mp4
```

Keep `clips/before-dead`, `clips/before-es` and `gallery/shots/before-host-picker-1440.png`. The first two were filmed on the November site
and can't be filmed again after the release.

Filming again gives a new alert time. Put the new number in `timeline.js` and `stage.html`.
