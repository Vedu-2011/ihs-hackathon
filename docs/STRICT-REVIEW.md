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

---

# Results, added Dec 24 after the runs

## The 10 checks

| # | On 5ad269a | Now |
|---|---|---|
| 1 | Failed: two places | One place, also after a reload or a changed party size |
| 2 | Failed: two places | One place, also after Cancel |
| 3 | Failed: offered a second place | Not offered |
| 4 | Failed: one party held two tables | The half-saved table frees itself, but only after up to 30 seconds |
| 5 | Failed: an error | Success |
| 6 | Failed: the guest id was there | Name and party size only |
| 7 | Failed: the old line came back | Ignored |
| 8 | Failed: the PIN was wiped | The PIN stays |
| 9 | Failed: removed at once | Asks first |
| 10 | Passed my first test, which was too weak | See below |

## What my first pass missed

- **320 px.** My test passed, but the pictures showed the top of the "Add walk-in" box cut off on a short phone, and "11a" broken over two lines. The test now checks both, and both are fixed.
- **320 px, again.** A picture of the finished preview showed the host's pre-order total split in two: "$23.5" with "0" under it. At $1,234.50 it split on a 375 px phone as well.
  Every screen is now checked for a word or price broken in the middle, and there is a test with a busy night's numbers. It failed at both widths, then I fixed it (`d42fed2`).
- **My own fix had holes.** A second reader found that two different walk-ins could be merged into one, that Cancel or a second tab brought the double place back, and that a slow look could undo "Join as a different party". Each got a failing test, then a fix (`e22cb02`).
- **The second fix had one too.** After 2 minutes offline with the box still open, the walk-in was added twice. Failing test, then a fix (`a104b00`).

## Rough nights: target met

| 16 kills a night | Seed 1 | Seed 2 | Together |
|---|---|---|---|
| Before (Dec 23) | 12 | 19 | 31 extra spots |
| **Scored run** | **0** | **0** | **0** |
| Control, fix switched off | 6 | 23 | 29 |

No other problem was found in the scored nights. The guests, the clock and the database are pretend.

- The first try was stopped with no result: the Mac was so busy that it would have hit the 10-minute limit. I raised that limit and changed nothing else.
- `savedAskingAgain` in the scored files (84 and 236) counts looks, not guests. I fixed that counter and ran both nights once more: 28 guests lost their answer and asked again (9 and 19), still 0 extra spots.
  Those are the `recount-` files.

## Real Redis

Redis 8.4.10 on my own computer, made-up data. The save script, the old and new version side by side, going back to the old version (43 of 43 checks) and the half-saved seat all passed.
I also made every single save fail, in three ways. No row failed. 25 rows needed a look by eye: in each one, trying again worked or the action had already counted. The live database was not touched.

## Still open, on purpose

- A guest who loses the answer **and** then corrects their name gets two places. A different name has to count as a different party. The host can remove one.
- Two walk-ins with the same first name, within 2 minutes, after a lost answer **and** a Cancel, count as one party. Rare, but the second one would be missing.
- After a lost answer and Cancel, adding somebody else first and then the same party again adds it twice.
- A retry at the very moment a new version goes live, or is undone, can still give two places.
- None of this ran on a real phone, on the live site or in a real restaurant.

## Score, after

85.5 of 100 (before: 84.5). My own score, not the judges'.
Progress 31.5/35, Execution 22.5/25 (was 21.5), Usefulness 10.5/15, Patch notes 8.5/10, Presentation 12.5/15.
Execution went up because the app no longer doubles a guest on bad Wi-Fi. Nothing else moved: these are fixes, not new uses.
