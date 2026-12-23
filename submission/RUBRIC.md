# Rubric check: checkpoint x lineage, "Unfinished Business"

My own strict scores, not the judges'. The live event page was blocked for this check on Dec 23, so the criteria come from
the planner's copy, read live on Dec 22, 2026 at 8:30 PM PT. **Read the live page again before submitting.**

| Line | Worth | Score now | If the "before submitting" list is done |
| --- | --- | --- | --- |
| Progress | 35 | 29 | 32 |
| Execution | 25 | 17 | 21 |
| Usefulness | 15 | 10 | 11 |
| Presentation | 15 | 8 | 13 |
| Patch notes | 10 | 7 | 9 |
| **Total** | **100** | **71** | **86** |

## Progress, 35

**Evidence.** Started from commit 6d1dd4b, Nov 4. No commits on any branch until Dec 22. Three things the old plan ruled out
now exist: sign-up, many restaurants, a table map. Spanish and closed-page alerts are new too. 200 tests became 431.

**Gaps.** The live link still shows the November app, so a judge can't see the progress yet. The Lineage report isn't made.

## Execution, 25

**Evidence.** 50 made-up restaurants and 400 simulated guests at once with 0 mix-ups. The holes found while trying to break
it were fixed. The old demo flow still passes. Works at phone and laptop size, by touch, mouse and keyboard.

**Gaps.** Alerts are untested on real phones. v2 has never run on the live database. Next.js is on 16.4.5, which
fixes seven known notices. Eight newer ones need 16.5.2, and that choice is open (`docs/RELEASE.md`). Some cards and video shots show older screens.

## Usefulness, 15

**Evidence.** It does a job for three people: the guest leaves the doorway, the host sees the line and the room
together, the owner sees what waits cost. Setup is short and nothing needs an app store.

**Gaps.** No real restaurant has used it, and no owner, host or Spanish speaker has given feedback. This is the weakest line, and only a real person can raise it.

## Presentation, 15

**Evidence.** 12 designed cards and a thumbnail, true before and after pairs, a number first, limits stated plainly.

**Gaps.** The video is cut (2:36, captions, no voice) but not uploaded, and it is required.

## Patch notes, 10

**Evidence.** Grouped by change, each with before, after and commit links. Numbers say how they were measured.

**Gaps.** The repo is private, so every commit link is a dead page for a judge.

## Before submitting, biggest gain first

1. Release v2 to the live link, with the two alert keys set. Then open a line on it with a phone.
2. Make the repo public, or share it with the judges. Open the commit links while signed out.
3. Watch the video, add your voice if you can ([RECORDING.md](RECORDING.md)), upload it.
4. Make the Lineage report.
5. Re-shoot the gallery cards that show the home, join, sample and host screens: they changed on Dec 23.
6. Turn the alert on with one real iPhone and one Android phone. If it works, update the write-up. If not, say so.
7. Ask one Spanish speaker to read the guest pages.
8. Read the live rules and criteria again, line by line.

## Fit with the event

| Needed | Status |
| --- | --- |
| Project started on or before Dec 14 | Yes: Oct 31 to Nov 4 |
| No commits Dec 14 to Dec 21, 4 AM PT | Yes: 0 on any branch |
| Starting commit link | Ready, dead until the repo is public |
| Live link | Works, but shows the old app |
| Patch notes | Done |
| Description: who, where it was, why it stopped, what's next | Done, in DEVPOST.md |
| AI disclosure | Done, in DEVPOST.md |
| 2 to 3 minute video | Made, 2:36. Not uploaded. [VIDEO.md](VIDEO.md) |
| Lineage report | Not made yet |
