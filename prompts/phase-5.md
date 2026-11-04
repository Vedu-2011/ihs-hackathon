# Phase 5 — Polish + demo-proofing (last phase before FEATURE FREEZE)

Read CLAUDE.md and docs/ARCHITECTURE.md (sections 4 and 11) first. NO new features beyond this list.
Goal: the demo cannot embarrass us on stage, and every screen looks finished.

## Tasks
1. **Names** — set the final product name in `src/lib/brand.ts` (APP_NAME) and the fictional
   restaurant name in `src/lib/restaurants.ts`: PRODUCT = "<PRODUCT>", RESTAURANT = "<RESTAURANT>".
   Update page titles/metadata everywhere. (If still "<PRODUCT>", skip this task and say so.)
2. **Network resilience** — polling must survive Wi-Fi blips: ignore a single failed poll; after
   3 consecutive failures show a small non-blocking "Reconnecting…" pill; recover silently.
   All buttons: friendly error toast on failure, never a stuck loading state.
3. **Fill the line for stage** — host button "Add sample guests" (PIN-protected, confirm dialog)
   that adds 4 waiting parties with obviously fake first names and mixed sizes, joined 2–15 min ago,
   one with a pre-order. Lets the presenter show a realistic line even if few judges join.
4. **Finish details** — favicon + app icon matching the accent color; Open Graph title/description;
   consistent page titles; loading skeletons where data loads; empty states with a helpful line
   (host: "No one waiting — share the QR code to start the line"); no console errors or warnings
   in the browser on any page.
5. **Projector + phone pass** — check every page at 375px, 768px, 1280px and 1920px.
   Host + insights must be readable from the back of a room at 1920px (big numbers, strong contrast).
   Fix anything clipped, cramped, or scrolling sideways.
6. **Accessibility basics** — labels on all inputs, buttons have accessible names, text contrast
   meets WCAG AA, focus states visible, the READY screen is announced (aria-live).
7. **Dry run** — run ARCHITECTURE §4 steps 1–5 end to end on the LIVE site (you do the laptop side;
   tell Vedhanth exactly what to do on his phone) and time it. Target: under 90 seconds.
8. `npm test`, `npm run build`, `npm run lint` pass. Commit "Phase 5: polish + demo-proofing".
   Codex review, fix real findings, push.

## How to test (report each result)
1. Names correct on every page + browser tab titles (or "skipped — names not chosen").
2. Turn Wi-Fi off for ~10s on the status page → "Reconnecting…" appears; Wi-Fi on → recovers, no reload.
3. "Add sample guests" → 4 realistic parties appear; Reset demo clears them.
4. Every page at 375 / 768 / 1280 / 1920: no sideways scroll, nothing clipped (list any fixes).
5. Browser console clean on landing, join, status, host, insights.
6. Keyboard-only: can join the line and use the PIN screen.
7. Live dry run timed: report the time and anything that felt slow or confusing.

Finish with the summary, test results, and the HANDOFF block. After this phase: FEATURE FREEZE.
