# Gallery

The images are in the `gallery` folder on my own computer, not in this repo. All are 1500 x 1000, with the headings
and captions in the middle 75% so Devpost's crop can't cut it. Use these captions. Upload order, alerts on:
01, 02, 04, 03, 06, 07, 05, 09, 10, 08, 11, 12. Alerts off: the same without 07.

| File | Caption |
| --- | --- |
| `thumbnail.jpg` | Project thumbnail |
| `01-38-seconds.jpg` | Opening a new restaurant's waitlist took 38 seconds, but that was a script typing at a person's pace. |
| `02-same-link.jpg` | This is the same link on November 4 and now. Only one made-up restaurant used to work. |
| `03-host-before-after.jpg` | The host used to pick from a list of tables, and now it's a map of the room. |
| `04-drag-to-seat.jpg` | The host can seat a party by dragging it onto a free table, or with a tap or the keyboard. |
| `05-spanish.jpg` | This is the join page on a phone set to Spanish, before and after. It used to be only in English. |
| `06-guest-journey.jpg` | This is what a guest sees while they wait and when the table is ready. |
| `07-alert.jpg` | The table-ready alert took 0.6 seconds with the page closed, but that was one real push on a Mac. |
| `08-sign.jpg` | An owner can print this QR sign. This one is for the demo restaurant, so its code works when scanned. |
| `09-no-mix-ups.jpg` | A script ran 50 made-up restaurants and 400 simulated guests at once, and there were 0 mix-ups. |
| `10-owner.jpg` | The demo's owner page has sample data, but a new restaurant's page starts with none. |
| `11-how-it-works.jpg` | Every change to a table or a party is checked before it is saved. |
| `12-limits-and-next.jpg` | This is what isn't proven yet and what comes next. |

## Do they match the app?

Yes for the version that was live on Dec 23, 2026, with one difference in the version after it: new restaurants now get 8-digit PINs, and card 01 and the
thumbnail show 6-digit ones. No other card shows a part that changed, that I found. Cards 02, 03, 04, 06, 07 and 12 were made again that morning from the code that was live on Dec 23 (app code `500a165`), run
locally. 01, 05, 08, 10, 11 and the thumbnail already matched. Card 09 only changed one word: "my laptop" is now "my own Mac".

Changed again on the evening of Dec 23: 09 now says that 19,600 of the answers were one check, 10 says that its $2,240 and 91% are made up, and 12 has the
final test count. Only their words changed. The app now has darker edges on its text boxes, which the older pictures of forms don't show.

**Cards 06, 07, 11 and 12 mention the alert, and the sign on 08 says "Wait anywhere".** The live site hides the "Alert me" button until its two alert settings are added (`docs/RELEASE.md`).
If they are not added before submitting, leave out 07 and use the 06, 08, 11 and 12 in the `alerts-off/` folder instead. They are ready, with the
same file names and captions. The rest is in [IF-ALERTS-OFF.md](IF-ALERTS-OFF.md).

## What is real in them

- Every app screen is a real screenshot of the code, run locally. Nothing is drawn. Restaurants and guests are made up.
- "November 4" screens on cards 2 and 5 are the live site before v2 went live. The one on card 3 is commit 6d1dd4b, run locally.
- Card 1, card 8 and the thumbnail: the address on the page says getlineless.vercel.app, the address it has on the live site. The local run said localhost.
- Card 7: the "Alert is on" screen used a stand-in for the browser's push service. The 0.6 seconds comes from the real push in the patch notes.
- Card 10: $2,240 and 91% come from the demo's sample week, and the card says so.

To make them again: `scripts/serve.sh`, `scripts/shoot-before.mjs`, `scripts/shoot-after.mjs` and `scripts/cards.mjs` in the
gallery folder. `ALERTS=off node scripts/cards.mjs` makes the four alerts-off cards. The numbers are in one line at the top of `cards.mjs`.
