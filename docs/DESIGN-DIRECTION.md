# LineLess: design direction (v3, Dec 24 2026)

**Artifact:** a dining room seen from above. Tables with chairs, numbers on them, and one that just came free.
**The one memorable thing:** the first screen. Table 6 turns green, and the phone beside it says "Your table is ready!".
The room there is a drawing. The host's screen further down uses the same table component as the real host stand.

## Colors, one job each
| Name | Hex | Job |
|---|---|---|
| Paper | `#f8f5f0` | page |
| Floor | `#ece2d3` | the room, and quiet blocks inside a page |
| Navy | `#0f2a44` | words, taken tables, the app bar |
| Coral | `#ff6b4a` | the accent: your place, and the one thing to press next |
| Green | `#11705f` | only "your table is ready" and "this table is free" |

Pale tints of coral and green are allowed only as the state of a table or a party, never as decoration.

## Type
Bricolage Grotesque 800 for names, headings and big numbers. Hanken Grotesk for everything read or tapped.
No mono face: links and PINs use Hanken with tabular figures. No other project uses this pair.

## Shape and motion
Buttons and inputs 10 px, panels 14 to 22 px, table tops 10 px. No borders. Round only for icon buttons and dots.
In the app there is one effect: your page turning green when your table is ready, a 160 ms fade.
The home page has three, and each plays once per visit to the page: table 6 comes free and the phone turns green (about 2 seconds), your own tap on "Notify Alex" turns the
phone green, and the 31 extra spots fade in the first time you see them. Nothing loops or follows the scroll.
Dialogs and short messages fade in the same 160 ms, and colors change in 150 ms. No glow, slide, pulse, tilt or shrinking buttons.
With `prefers-reduced-motion` every one of these shows its last frame at once.

## The home page (v3)
One 1200 px column and one 12-column grid. Words start on column 1 or column 8. In this order:

1. **First screen.** "Know your wait. Go for a walk.", one sentence, one button, one link, then the room and the phone.
2. **The host taps once.** The host stand and the guest's phone side by side on navy. You press "Notify Alex". Three steps below.
3. **The server crashes. You keep your spot.** 31 extra spots before, 0 now.
4. **Phone in Spanish?** The November page and today's, old behind new, on mint.
5. **No real restaurant has used it yet.** The limits as two order tickets on a kitchen rail: 9% of ranges held, Spanish nobody has checked. An MIT professor's advice is quoted beside them, with a line that he hasn't tested the app.
6. **Open your line tonight.** The sign taped to a glass door, with a code you can scan.

`scripts/link-card.mjs` takes the link preview picture from the first screen.

## Scores before the v2 pass (worst first)
Out of 10 against DESIGN-GUIDE section 5, VEDHANTH-TASTE and premium-ui. Seen at 375 and 1440 in full; 768 and 1920
checked for sideways scroll by script (none).

| Screen | Before | Why |
|---|---|---|
| Home | 3 | text left + white card right on navy, three icon cards, two actions and a QR on the first view |
| Start: PINs | 4 | the PIN card's heading is navy on navy, so it can't be read; mono digits; card in card in card |
| Insights | 5 | ALL-CAPS label, gradient slab, four pastel stat cards, 10 px chart labels |
| Host stand | 5 | on a phone the room starts below a header and four stat tiles; "→" on links, pills, dot strings |
| Settings | 6 | pills and an ALL-CAPS label, otherwise clear |
| QR sign | 6 | ALL-CAPS label, name touches the QR frame, mono link |
| Staff | 6 | clear, but every tile shouts in the same coral |
| Start: steps 1 to 3 | 6 | works; pill inputs, a card around the whole page |
| PIN, not found, left | 6 | clear but empty, card around the form |
| Guest join | 6 | clear; round size buttons and pills, no sign that White Crab is a sample |
| Guest status | 6 | place is big, but the bar says little and every row is a card |
| Table ready | 8 | one message, one color; pill for the table number |

## Scores after the v2 pass
A fresh reviewer who didn't build it scored the screenshots at 375 and 1440, and was told not to raise a score because a screen changed.
Rows marked * were changed again because of that review; that score is my own. 768, 1920 and Spanish were looked at but not scored separately.

| Screen | Before | After | Why |
|---|---|---|---|
| Home | 3 | 8 | the room is memorable and there is one clear action; the lower page repeats itself a little (scored when the room was tilted, before Dec 24) |
| Start: PINs | 4 | 8 | PINs can't be missed; the main button sits at the bottom edge of a phone |
| Insights | 5 | 8 | one huge number leads; the phone header is tall |
| Host stand | 5 | 7 | strong map, but on a phone parties show twice and "Table 6 is ready" is below the first view |
| Settings | 6 | 8 | clear groups, one save |
| QR sign | 6 | 9 | reads from across a room, prints on one page |
| Staff | 6 | 8* | calm tiles, coral only for cleaning (reviewer: 7, before the top bar named the table to clean) |
| Start: name, tables | 6 | 8 | one thing per step, big buttons |
| Start: menu | 6 | 8* | reviewer: 7, before it said you can leave the menu empty |
| PIN | 6 | 8 | one job, done plainly |
| Guest join | 6 | 8 | the wait comes first, then a quick form |
| Guest status | 6 | 8 | place and wait read instantly |
| Guest menu | 6 | 8 | plain rows, clear total |
| Table ready | 8 | 9 | green, table number, next step |
| Seated | 6 | 8* | reviewer: 6, before the order moved up under the thank-you |
| Left the line | 6 | 7 | clear and kind, but plain |
| Restaurant not found | 6 | 6 | clear, but a dead end with an empty page |

**Below 8, on purpose:**
- Host stand on a phone: the "ready" bar stays under the map. Above it, the bar could appear in the middle of a drag and move the room under a finger.
- Left the line, and not found: each says what happened and what to do. They could show the current wait, or a link, later.
