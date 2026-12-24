# Rubric check: checkpoint x lineage, "Unfinished Business"

My own strict scores, not the judges'. The live event page was blocked for this check on Dec 23, so the criteria come from
the planner's copy, read live on Dec 22, 2026 at 8:30 PM PT. **Read the live page again before submitting.**

| Line | Worth | Score now | If the "before submitting" list is done |
| --- | --- | --- | --- |
| Progress | 35 | 32 | 32 |
| Execution | 25 | 18 | 21 |
| Usefulness | 15 | 10 | 11 |
| Presentation | 15 | 9 | 13 |
| Patch notes | 10 | 9 | 9 |
| **Total** | **100** | **78** | **86** |

## Progress, 35

**Evidence.** Started from commit 6d1dd4b, Nov 4. No commits on any branch until Dec 22. Three things the old plan ruled out
now exist: sign-up, many restaurants, a table map. Spanish and closed-page alerts are new too. 200 tests became 568 (431 when the video was made).

v2 is on the live link since Dec 23, so a judge can try it.

**Gaps.** The Lineage report comes last, after the final commit. The new alert is hidden on the live site until its two settings are added.

## Execution, 25

**Evidence.** 50 made-up restaurants and 400 simulated guests at once with 0 mix-ups. The holes found while trying to break
it were fixed. The old demo flow still passes. Works at phone and laptop size, by touch, mouse and keyboard.

**Gaps.** Alerts are untested on real phones and switched off on the live site. The full test run was local; no test here has run v2 on the live database. When the waits were checked on ten pretend
nights, only 9% of guests told a range were called inside it.

## Usefulness, 15

**Evidence.** It does a job for three people: the guest leaves the doorway, the host sees the line and the room
together, the owner sees what waits cost. Setup is short and nothing needs an app store.

**Gaps.** No real restaurant has used it, and no owner, host or Spanish speaker has given feedback. One professor gave advice on the idea. This is the weakest line, and only a real person can raise it.

## Presentation, 15

**Evidence.** 12 designed cards and a thumbnail, true before and after pairs, a number first, limits stated plainly. Every "now" card and video shot is the real app, with the small differences listed in [GALLERY.md](GALLERY.md) and [VIDEO.md](VIDEO.md).

**Gaps.** Two things in them can't be tried on the live site yet: the "Alert me" button and the Sunny Corner Cafe link. The video is cut (2:38, captions and my own voice) but not uploaded, and it is required.

## Patch notes, 10

**Evidence.** Grouped by change, each with before, after and commit links. Numbers say how they were measured.

The repo is public, and the links open while signed out.

**Gaps.** None that I know of.

## Before submitting, biggest gain first

1. Add the two alert settings to the live site, or follow [IF-ALERTS-OFF.md](IF-ALERTS-OFF.md), which has every changed line, four cards and a second video ready.
2. Open "Sunny Corner Cafe" on the live site, so the link in the video works. On Dec 23 it said "Restaurant not found".
3. Listen to the voice video, then upload it.
4. Make the Lineage report.
5. Turn the alert on with one real iPhone and one Android phone. If it works, update the write-up. If not, say so.
6. Ask one Spanish speaker to read the guest pages.
7. Read the live rules and criteria again, line by line.

## Fit with the event

| Needed | Status |
| --- | --- |
| Project started on or before Dec 14 | Yes: Oct 31 to Nov 4 |
| No commits Dec 14 to Dec 21, 4 AM PT | Yes: 0 on any branch |
| Starting commit link | Ready. The repo is public and the link opens |
| Live link | Works, and shows v2 since Dec 23 |
| Patch notes | Done |
| Description: who, where it was, why it stopped, what's next | Done, in [DEVPOST.md](DEVPOST.md). One line, why I came back, is mine to write |
| AI disclosure | Done, in DEVPOST.md |
| 2 to 3 minute video | Made, 2:38, with my own voice. Not uploaded. [VIDEO.md](VIDEO.md) |
| Lineage report | Made last, after the final commit. Its link goes on the Devpost page |
