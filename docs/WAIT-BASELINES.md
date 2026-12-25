# Is the app's wait number better than a simple rule?

**Every guest here is simulated.** The app is the real build, run on my Mac with a sped-up clock and a stand-in database.
It is not the live site, and no restaurant has used it.

## Result

**No. A simple rule beat the app.** "You'll wait about as long as the last 5 parties did" had a middle miss of 9.0 minutes. The app's was 12.0.
The app beat "6 minutes x your place in line" (23.0). Against a plain LLM it was about even.
That is for the guests who were called. If I also guess a wait for the ones who gave up first, the last 5 waits still has the smaller middle miss,
but it could be chance.

Scored once, on Dec 25, 2026, after the plan below was committed and pushed (commit `49c9f41`). Seeds 11 to 15, once each, nothing run again.
1,101 simulated parties came and 528 saw a range. 57 of those turned away because the app's wait was too long for them, so they have no wait to score
(the middle of the range they saw was 59 minutes, against 22 for the guests scored). 471 joined after a range. 409 of those have a known real wait.
The other 62 left before being called and are counted apart below.

**All 409 guests**

| Guess | Middle miss, minutes (95% range) | Within 5 minutes (95% range) | Waited over 5 min longer than it said | Over 5 min shorter |
|---|---|---|---|---|
| The app | 12.0 (9.0 to 15.0) | 25% (20 to 32) | 75 | 232 |
| 6 minutes x place in line | 23.0 (17.0 to 29.3) | 7% (4 to 14) | 35 | 344 |
| Middle wait of the last 5 called | 9.0 (6.0 to 12.5) | 36% (26 to 47) | 193 | 67 |

- **Last 5 waits beats the app.** The app's middle miss is bigger by 0.8 to 5.5 minutes, and its share within 5 minutes is lower by 3 to 18 points (95% ranges).
- **The app beats 6 minutes a place.** Its middle miss is smaller by 6.0 to 16.0 minutes, and its share is higher by 10 to 23 points.
- They miss in opposite directions. The app mostly says too long. The last 5 waits mostly says too short: 193 guests waited over 5 minutes longer
  than it said, against 75 for the app. I didn't measure which mistake costs a restaurant more.
- The middle the guest saw a moment before joining scores about the same as the app's saved one: 12.5 minutes, 24% within 5.

**The 240 guests the plain LLM was asked about**

| Guess | Middle miss, minutes (95% range) | Within 5 minutes (95% range) |
|---|---|---|
| The app | 12.7 (9.5 to 15.5) | 24% (18 to 33) |
| 6 minutes x place in line | 23.0 (16.5 to 28.5) | 6% (2 to 12) |
| Middle wait of the last 5 called | 9.0 (6.0 to 13.5) | 35% (24 to 47) |
| Plain LLM (`claude-sonnet-5-6`) | 13.0 (8.5 to 16.5) | 22% (15 to 31) |

- The LLM knew less than the app. It didn't get the sizes or join times of the parties ahead, the size of each table, the app's 30-minute shortest meal,
  or the last 5 waits.
- The app and the LLM can't be told apart. The gap runs from 2.5 minutes better for the app to 3.0 minutes better for the LLM.
- On these 240 the last 5 waits still beats the app on the middle miss (by 0.5 to 6.5 minutes). On the share within 5 minutes it could be chance.
- All 240 replies had a number. They took 5.2 seconds in the middle, 6.8 at the 95th percentile and 7.6 at the slowest, and cost $1.73. The practice calls cost $0.06 more.

**The 62 who left before being called.** Nobody knows how long they would have waited. When they left, this many were already more than 5 minutes past the
guess: the app 44, 6 minutes a place 30, the last 5 waits 55. So the tables above flatter every guess that says too short, the last 5 waits most of all.

**Extra looks, not in the plan.** A review asked for these after the result was known (`e2e/long-night/baselines-extra.mjs`).

| Guests | The app: middle miss, within 5 min | Last 5 waits: middle miss, within 5 min | The app minus last 5, minutes (95% range) |
|---|---|---|---|
| All 471, as if the 62 were called the moment they left | 13.0, 23% | 11.0, 32% | -1.0 to 4.0 |
| All 471, as if the 62 were called when it suits the app best | 12.0, 25% | 11.5, 32% | -2.0 to 3.0 |
| Small restaurants (48) | 15.3, 21% | 16.5, 23% | -4.5 to 9.5 |
| Medium restaurants (212) | 14.5, 21% | 10.8, 32% | 0.0 to 7.3 |
| Large restaurants (149) | 9.0, 32% | 6.5, 47% | -1.5 to 4.0 |

- The last 5 waits had the smaller middle miss on 9 of the 15 restaurant-nights, the app on 6. At the small restaurants the app's was smaller.
- 6 of the 409 saw a range, but a table was free by the time they pressed Join, so the server saved 1 minute. Without them the app's middle miss is 12.5, and
  the last 5 waits still 9.0.

**Why the app missed.** It was more than 5 minutes off for 307 of the 409. "Called out of turn" means that more or fewer parties got a table first than
the guest's place in line said. 84 of those 89 were called sooner than the app said. It doesn't have to be a host's mistake: a small party can fit a table that the big party
ahead can't use, and the place also counts parties already called but not sat down yet.

| What would explain it | Guests | One real example from the saved nights |
|---|---|---|
| Called out of turn | 89 | Party of 2, number 4 in line, told 16 to 21 minutes, sat down after 3 |
| Tables came free faster than the last 5 seatings | 68 | Party of 2, number 4, told 18 to 25, called after 6.5 |
| Big party | 55 | Party of 8, number 4, told 19 to 26, called after 3 |
| Tables came free slower than the last 5 seatings | 21 | Party of 3, number 9, told 23 to 31, called after 36 |
| Parties ahead gave up | 11 | Party of 3, number 14, told 36 to 48, called after 32 |
| Too few seatings to go on | 1 | Party of 5, number 2, told 25 to 34, called after 6.5 |
| Other | 62 | Party of 2, number 13, told 40 to 54, called after 24 |

**Request times.** 40,852 answered requests on an Apple M1 with 8 cores, while other jobs kept it busy (`uptime` load between 25 and 70).
This is the test on my Mac with a stand-in database, not the live site. 1,199 of them were refusals, such as a second host calling the same party.
Not timed: signing in, loading pages, waiting for the server to start, and 49 requests that got no answer (the test kills the server once a night on purpose).

| Requests | Middle | 95th percentile | Slowest |
|---|---|---|---|
| All | 23 ms | 130 ms | 1,632 ms |
| Reads (34,051) | 20 ms | 114 ms | 449 ms |
| Writes (6,801) | 41 ms | 193 ms | 1,632 ms |

The app's wait number is unchanged. A fix made after reading these nights can't be scored on them. It needs new ones.

## The plan, frozen before seeds 11 to 15 were run

Written the night of Dec 24, 2026. The commit that adds this section is older than the saved files of seeds 11 to 15.
After that commit the plan, the prompt (`e2e/long-night/wait-prompt.txt`), the scorer (`e2e/long-night/baselines.mjs`)
and the asking script (`e2e/long-night/ask-llm.mjs`) don't change. If one has to, I say so here.

**What I had already seen.** Nights 1 to 10 were run before, and the app's number was off by more than 5 minutes for most guests.
Seed 900 is a throwaway night used to build the scorer and try the prompt. On it the app's middle miss was 9.0 minutes,
6 minutes a place 13.8, and the last 5 waits 9.5. It is not in the result.

**Nights.** Seeds 11, 12, 13, 14 and 15, once each. Each seed is one night at a small, a medium and a large restaurant,
so 15 restaurant-nights. If a night crashes and saves no file, I run it again and say so here.

**Guests.** Every simulated party that was told a range when it joined. Parties told "a table is free now" aren't in it.

**The real wait.** Minutes from joining to being called. A walk-in who was sat straight down: to being seated.
Guests who left before being called have no real wait. They are counted apart, with how many were already more than
5 minutes past each guess when they left. They are never dropped silently.

**The four guesses**, all in minutes, all made with what was known at the moment of joining:

| | Guess | How |
|---|---|---|
| a | The app | The middle of the range, as the server saved it on the party |
| b | 6 minutes x place in line | Place 1 is the front, so place 3 is 18 minutes |
| c | Middle wait of the last 5 called | The last 5 parties called or sat down at that restaurant that night. Fewer than 5: same as b |
| d | Plain LLM | One question, below |

A check line also scores the middle the guest saw a moment before pressing Join. It can differ if the line moved in between.

**The scores.** First: the middle size of the miss, in minutes, too long and too short counted the same. Second: the share of guests
whose guess was within 5 minutes.

**The 95% ranges.** Guests on one night share the same slow tables, so they aren't separate. I redraw whole restaurant-nights
(15 at a time, 10,000 times, fixed seed) and not single guests. Every guess is scored on the same draws, so I also get a range for the gap
between the app and each other guess. I write "beats" only when that gap's range leaves out 0. Otherwise I write that it could be chance.
If a simple rule or the LLM has the smaller middle miss, the first line of the result says so, chance or not.

**The plain LLM.** `claude-sonnet-5-6` through the API, medium effort (its default), at most 3,000 tokens a reply, no tools, no system prompt,
no examples, one call per guest. It gets one plain paragraph: party size, place, parties ahead, tables, how many fit, how many of
those are free, taken or being cleaned or held, how long ago the guests there sat down, and when the last 5 parties were seated. That is what
the app knew too. It does not get the last 5 waits, which rule c uses. The number after the last "ANSWER:" counts. A reply with no number
counts as a miss, never as close.

- It is asked about 240 guests, picked at random with fixed seed 300 from those with a known real wait, because of a $2 limit
  on this whole test. Seed 900 practice cost $0.0072 a call and counts towards the limit. If fewer than 240 have a known wait, all are asked.
  If the money runs out first, the guests asked so far are still a random pick.
- On those same guests a, b and c are scored again, so it is like for like.
- Calls that fail are tried again. A reply is never asked for twice.

**Why the app missed.** For each guest the app missed by more than 5 minutes, the first of these that fits:

1. Too few seatings to go on: fewer than 5 parties seated so far.
2. Big party: 5 or more people.
3. Parties ahead gave up: take them out of the line, keep the app's own minutes per place, and the guess is within 5 minutes.
4. and 5. Tables came free faster, or slower, than the last 5 seatings: with the pace the restaurant really had during the wait,
   the guess is within 5 minutes.
6. Called out of turn: with the number of parties really called before them, the guess is within 5 minutes.
7. Other.

These are worked out from the saved night by a rule, so they say what would explain the miss. They don't prove the cause.
The example for each is the one with the middle-sized miss.

**Request times.** Every request the test makes to the app and gets an answer to, timed from the test's side: the middle, the 95th percentile and
the slowest. They come in bursts, on a Mac that other jobs are using at the same time. The chip and the load are saved with each night.

**What this can't show.** The guests, the meals and the walk-outs are made up by my own simulator. Rule b uses the app's own
starting guess. I won't fix the wait number after reading these nights and then score the fix on them.
The app tested is commit `3d54382`. A change to the wait code made after that isn't in these numbers.

To score it again, offline: `node e2e/long-night/baselines.mjs seed-11 seed-12 seed-13 seed-14 seed-15`
