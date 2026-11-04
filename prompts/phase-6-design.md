# Phase 6 — Visual redesign (look only, NO behavior changes)

Vedhanth's feedback: the app looks plain and the thin gray border lines everywhere make it look worse.
Goal: a colorful, confident, polished look that makes judges say "this looks like a real product."
Feature freeze still applies: do NOT change any behavior, API, data or test logic — styling and markup only.

## Direction — "coastal, warm, bold"
LineLess serves restaurants; the demo restaurant is White Crab (seafood). Use this palette everywhere
(define it once as Tailwind theme tokens / CSS variables and use the tokens, no stray hex values):
- Navy (primary dark, headings, host header): #0F2A44
- Coral (brand accent, primary buttons, highlights): #FF6B4A  (dark text #0F2A44 on coral if contrast needs it)
- Sea foam (secondary accent, success/"ready"): #2BB39A
- Sand (page background): #FBF7F2
- Foam tint (cards/sections on sand): #EEF7F5
- Soft coral tint (highlights, pre-order glow): #FFE8E1
- Body text: #3D4B5C
Keep WCAG AA contrast; check every text/background pair you use.

## Rules
1. **Remove the thin border lines.** No 1px gray borders on cards, rows, inputs, sections or dividers
   (`border`, `divide-*`, `hr`, outline-variant buttons). Separate things with: tinted backgrounds,
   soft shadows (e.g. `0 8px 24px rgba(15,42,68,0.08)`), rounded corners (16–24px) and spacing.
   Inputs: filled (foam tint) with a coral focus ring instead of a border. Keep visible focus rings.
2. **Typography:** load a display face for headings (e.g. "Bricolage Grotesque" or "Space Grotesk"
   via next/font) and keep a clean sans for body. Big, bold numbers (position #, wait range, stats).
3. **Landing:** navy-to-deeper-navy gradient hero with the LineLess wordmark in coral, big headline,
   coral primary button, QR on a white rounded card with shadow; feature blocks as colored cards
   (coral tint / foam tint / sand) each with a lucide icon in a colored circle.
4. **Join page:** "White Crab" header band (navy) with a small crab-ish accent (lucide `Fish`/`Shell`
   icon, no copyrighted art), party-size picker as big round pills (selected = coral filled).
5. **Status page:** huge coral position number in a soft circle, wait range in a pill, progress bar
   in coral on a foam track. READY screen: full-bleed sea-foam gradient, white text, gentle pulse.
   Pre-order menu: item cards on foam tint, coral +/– buttons, sticky coral total bar.
6. **Host dashboard:** navy top bar with white stats in rounded chips; party cards white with shadow
   on sand; status badges as colored pills (waiting = navy tint, notified = sea foam, etc. — with
   text labels, never color alone); action buttons solid colored, not outlined. Pre-order glow uses
   coral tint + shadow (not an outline line). Must still read well at 1920px on a projector.
7. **Insights:** headline card coral gradient with white big number; stat cards in tints; charts use
   navy/coral/sea-foam, light gridlines only where needed (or none), no chart borders.
8. Consistent spacing scale, consistent radius, smooth 150–200ms hover/press transitions.

## How to test (report each)
1. `npm test`, `npm run build`, `npm run lint` pass (no logic changed).
2. Screenshots in your browser pane of landing, join, status (waiting + READY), host (with sample
   guests + a pre-order glow), insights — at 375px and 1920px. Describe them; list any page that still
   has thin border lines (target: none).
3. Contrast check of each text/background pair used (list them with ratios).
4. Live: full demo flow still works on getlineless.vercel.app (join → pre-order glow → Notify → READY).
Commit "Phase 6: coastal visual redesign", Codex review, push. Then HANDOFF.
