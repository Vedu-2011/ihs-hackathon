# Phase 4 — Owner Insights + landing page

Read CLAUDE.md and docs/ARCHITECTURE.md (sections 4 step 5, 5, 6, 9) first. Build on Phases 1–3;
don't restructure working code.

## Why this matters
Insights is the business argument of the pitch: "Last 7 days: 23 walkaways ≈ $1,840 lost revenue."
The landing page is the first thing judges see from the QR code on the final slide.

## Tasks
1. **Sample week** — `src/lib/sample-week.ts`: a DETERMINISTIC generator (fixed seed, no Math.random
   without a seed) that produces realistic parties for the 7 days before "now" for slug `demo`:
   busier Fri/Sat evenings and weekend brunch, quiet weekday afternoons; ~8–12% walkaways
   (mix of self/no_show); ~35% of seated parties pre-ordered; quotedMinutes vs actual wait mostly
   within ±5 min. Computed in memory at request time — NOT written to Redis.
2. **Metrics** — `src/lib/insights.ts`, pure functions over a list of parties:
   lost revenue (walkaways × size × avgCheckPerPerson), walkaway count + rate, average wait
   (joined→seated), average wait by hour of day, parties by day-of-week × hour (for a heatmap),
   pre-order revenue, estimate accuracy (% of seated parties whose actual wait was within ±5 min
   of quotedMinutes). Unit tests (vitest) for each.
3. **API** — `GET /api/r/[slug]/insights` (host-PIN protected) returning all metrics for
   sample week + live parties from Redis (last 7 days), with a `sample=0|1` query param.
4. **Insights page** `/insights/[slug]` — same PIN screen/session as the host page.
   - Headline card, big and red: "Last 7 days: N walkaways ≈ $X lost revenue".
   - Stat cards: avg wait, walkaway rate, pre-order revenue, estimate accuracy.
   - Charts (use `recharts`): avg wait by hour (bar), busiest times heatmap (day × hour grid).
   - One short "What this means" line under each chart in plain English.
   - Toggle "Include sample week" (default ON) with a visible label "Sample data + live data",
     so we are always honest that the history is sample data.
   - Looks great on a projector (laptop) and readable at 375px.
   - Link to it from the host dashboard header ("Insights →") and back.
5. **Landing page** `/` (replace the Phase 0 placeholder):
   - Hero: product name (placeholder constant `APP_NAME = "TableTime"` in one place), one-line pitch
     from ARCHITECTURE §3, primary button "Join the demo line" → `/r/demo/join`.
   - Large QR code to the join page (absolute URL built from the request host) + the URL as text.
   - Three short feature blocks: Honest wait times · Order while you wait · See what waits cost you.
   - Secondary links: Host dashboard, Owner insights.
   - Clean, confident, one accent color, mobile-first.
6. `npm test`, `npm run build`, `npm run lint` pass. Commit "Phase 4: owner insights + landing page".
   Codex review, fix real findings, push.

## How to test (report each result)
1. `npm test` passes; list new test names.
2. Insights with sample ON: headline shows a believable number (roughly 15–30 walkaways, $1,000–$2,500).
   Reload twice → identical numbers (deterministic).
3. Toggle sample OFF → only live data (likely near zero) — no crash, friendly empty states.
4. Create a live walkaway (join + leave) → insights with sample ON increases by size × $24.
5. Insights without PIN → PIN screen; API without header → 401.
6. Charts render with labels; heatmap busiest cells are Fri/Sat evening.
7. Landing page: QR scans on a real phone and opens the join page on the live site.
8. 375px: landing + insights readable, no horizontal scroll.
9. Live site: steps 2, 5 and 7 on ihs-hackathon-alpha.vercel.app.

Finish with the summary, test results, and the HANDOFF block.
