# Is the app's wait number better than a simple rule?

**Every guest here is simulated.** The app is the real build, run on my Mac with a sped-up clock and a stand-in database.
It is not the live site, and no restaurant has used it.

## Result

Not run yet. The plan below was committed and pushed first.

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
