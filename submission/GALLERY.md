# Gallery

The images are in `~/Hackathons/_data/lineless/gallery/` on the build Mac, not in git. All are 1500 x 1000, with the headings
and captions in the middle 75% so Devpost's crop can't cut it. Upload them in this order with these captions.

| File | Caption |
| --- | --- |
| `thumbnail.jpg` | Project thumbnail |
| `01-38-seconds.jpg` | Opening a new restaurant's waitlist took 38 seconds, timed with a script typing at a person's pace. |
| `02-same-link.jpg` | The same link on November 4 and now. Only one made-up restaurant used to work. |
| `03-host-before-after.jpg` | The host stand, before and after: from a list of tables to a map of the room. |
| `04-drag-to-seat.jpg` | Seating a party by dragging it onto a free table. Tap and keyboard work too. |
| `05-spanish.jpg` | The join page on a phone set to Spanish, before and after. |
| `06-guest-journey.jpg` | What a guest sees while waiting, and when the table is ready. |
| `07-alert.jpg` | The table-ready alert took 0.6 seconds in one real push on a MacBook, with the page closed. |
| `08-sign.jpg` | The printable QR sign. This one is the demo restaurant's, so its code works when scanned. |
| `09-no-mix-ups.jpg` | 50 made-up restaurants and 400 simulated guests at once: 0 mix-ups. |
| `10-owner.jpg` | The owner page: the demo with sample data, and a new restaurant with none. |
| `11-how-it-works.jpg` | How it works: every change to a table or a party is checked before it is saved. |
| `12-limits-and-next.jpg` | What isn't proven yet, and what comes next. |

## What is real in them

- Every app screen is a real screenshot of the code, run locally. Nothing is drawn. Restaurants and guests are made up.
- "November 4" screens on cards 2 and 5 are the live site before v2. The one on card 3 is commit 6d1dd4b, run locally.
- Card 1, card 8 and the thumbnail: the address on the page says getlineless.vercel.app, the address it has when live. The local run said localhost.
- Card 7: the "Alert is on" screen used a stand-in for the browser's push service. The 0.6 seconds comes from the real push in the patch notes.
- Card 10: $2,240 is the demo's sample week, and the card says so.

To make them again: `scripts/serve.sh`, `scripts/shoot-before.mjs`, `scripts/shoot-after.mjs` and `scripts/cards.mjs` in the
gallery folder. The numbers are in one line at the top of `cards.mjs`.
