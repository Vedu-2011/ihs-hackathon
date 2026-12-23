# LineLess: design direction (v2, Dec 23 2026)

**Artifact:** a dining room seen from above. Tables with chairs, numbers on them, one table lit up: yours.
**The one memorable thing:** the room plan tilted like a tabletop on the home page. It is the same table
component the host drags parties onto, not a drawing of it.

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
One orchestrated moment: the tables settle into the room on the home page, then yours lights up.
Elsewhere motion only says what changed: press, a dialog opening, your place moving up, a new pre-order.
All of it stops with `prefers-reduced-motion`.

## First screen (375 and 1440)
```
[ LineLess ]
Know your wait.
Then go for a walk.
[ Join the sample line ]
Sample restaurant. No sign-up.
   / 1 /  / 2 /  / 3 /
  /  5  / [ 6 ]  /  7  /     <- tilted room, table 6 in coral
------------------------------ scroll
QR for a phone, what guests get, what owners get, open your own line
```

## Scores before this pass (worst first)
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
