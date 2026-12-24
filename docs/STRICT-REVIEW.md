# Strict review, Dec 24, 2026

A hostile tester's pass over everything from a80e891 to 5ad269a, before the Friday release.
This part was written before any test was run. Results go below it and don't change it.

## The rule

- A finding counts only if a test fails on 5ad269a because of it. No failing test, no finding.
- Each fix must turn its own failing test green and break no older test.
- Older "TODAY" tests that wrote down a known gap may be flipped only when that gap is fixed.
- Each check is scored once. A miss is written down as a miss.

## What I check, and the target

| # | Try to break | Target |
|---|---|---|
| 1 | A guest joins, the answer is lost, they tap again | One place in line |
| 2 | A host adds a walk-in, the answer is lost, they tap again | One place in line |
| 3 | A guest already in line reopens the join page on a bad network | Never offered a second place |
| 4 | A seat is saved halfway, then the host picks another table | One party never holds two tables |
| 5 | A seat works but its answer is lost, the host taps again | Success, not an error |
| 6 | A staff PIN tries to take a called guest out of the line | The staff screen's data gives no guest id |
| 7 | An old host poll lands after a newer one | The old line never comes back on screen |
| 8 | The connection drops while a PIN is sent | The typed PIN stays |
| 9 | One slip on Remove at the host stand | It asks first |
| 10 | Every screen at 320 px wide | No sideways scroll, nothing cut off |

## Rough nights again (written 10:40 AM, before the run)

The old run killed the server 16 times a night, each time right after a save. It left 31 extra spots in line
(12 on seed 1, 19 on seed 2), because the pretend guests tapped Join again and got a second place.

- Same two nights, same 16 kills. The one change: guests send the retry id the real phone now sends.
- An extra spot is a saved party nobody holds, once its guest has another place or a second copy shows up.
- Target: 0 extra spots on both nights, and no other problem found. Scored once.
- Control: the same nights with the retry id switched off. It must find extra spots again, or the count is blind.

## Score

Rubric before (my own score from the last job): 84.5 of 100.
Progress 31.5/35, Execution 21.5/25, Usefulness 10.5/15, Patch notes 8.5/10, Presentation 12.5/15.
I score it once more at the end.
