# Expert section for the write-up

Ready to paste. The same text goes in both versions, [alerts on](DEVPOST-ALERTS-ON.md) and [alerts off](DEVPOST-ALERTS-OFF.md). It doesn't mention alerts.

**Where:** a new section right after the last paragraph of "What already exists" and before "### What I learned".

**Only paste it if this change is live.** Until then the site still shows a late guest a new number.

**Permission:** he agreed to be quoted on Dec 24, 2026. Keep both sentences together, word for word, with this credit. It is praise for the idea and advice, not a check of the app, so never say he tested or approved it.

---

### What an expert told me, and what I changed

I wrote to Dick Larson, a professor at MIT who studies waiting in line, and he answered:

> "I like your idea and wish you good luck with implementing it. Key to success is not making any mistakes in system operation."
> Dick Larson, MIT

He hasn't tested LineLess. But his advice made me look at the mistake a guest would notice first, which is a wait that turns out wrong.

On ten pretend nights with simulated guests, 954 were told a range like "15–20 min". Only 9% were called inside it. Most were called sooner, but 26% waited longer than the range said, with a middle overrun of about 9 minutes and a worst of 59. When a table was already free, the page was right 99% of the time.

Before this, a guest who had waited too long just saw a new number, and nothing said the first one was wrong. I tested that new number too, and it held for only 12% of late guests on five new pretend nights. So now the page says the wait is longer than we said, that we can't tell how much longer, and that they still have their place. The host sees who is over and by how many minutes.

This makes the page honest about a wrong wait, but it doesn't make the wait right. For that I need real nights at a real restaurant, because fitting it to guests I made up would prove nothing.

---

## If there is room for one line in "Limits"

Replace the "Longer waits are often wrong" bullet with this, so the page doesn't give two different measures of the same thing:

- **Longer waits are often wrong.** On ten pretend nights, only 9% of simulated guests who were told a range were called inside it. 58% were called sooner and 26% later. "A table is free now" was right 99% of the time.

## Proof for each number

| Claim | Where it comes from |
|---|---|
| 954 told a range, 9% inside, 58% sooner, 26% over, middle overrun 9.2 min, worst 59.0 | `node e2e/long-night/range.mjs seed-1 seed-2 seed-3 seed-4 seed-5 seed-6 seed-7 seed-8 seed-9 seed-10`. The other 7% left first or weren't recorded |
| "A table is free now" right 99% | Same command: 1,081 of 1,093, called within 5 minutes |
| The new number held for 12% of late guests | Same command with seeds 6 to 10 only: 15 of 129, with a minute of slack. The older nights didn't save it |
| What a late guest and the host see | `e2e/wrong-wait.spec.ts`, pictures in `docs/screenshots/wrong-wait/` |

The rules for counting were written down before the count was run: [docs/WRONG-WAIT.md](../docs/WRONG-WAIT.md).
