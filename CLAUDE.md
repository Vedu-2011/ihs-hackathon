# CLAUDE.md — IHS Hackathon Project

## Read this first
You are the coding agent. Vedhanth is the architect and makes the product decisions.
Build exactly what docs/ARCHITECTURE.md describes. If something in it looks wrong,
unclear, or impossible, STOP and say so instead of improvising.

## Event context
- Irvington DECA x CS Club Hackathon. Solo entry.
- Coding window: Sat 10/31 – Wed 11/4, 11:59 PM PT.
- Judged Thu 11/5 by a 4–5 minute DECA-style pitch with a live demo.
  The demo flow working flawlessly matters more than the number of features.
- AI-generated code is allowed.

## Project
- Name: TableTime (working name — may change)
- Track: Hospitality & Tourism Tech
- One-line pitch: A no-download restaurant waitlist that gives guests an honest live wait time, lets them order while they wait, and shows owners how much revenue long waits cost them.
- Full spec: docs/ARCHITECTURE.md (source of truth — read it before every phase)
- Demo flow: see section 4 of docs/ARCHITECTURE.md

## Tech stack
- Next.js (App Router) + TypeScript
- Tailwind CSS, shadcn/ui components
- Hosting: Vercel, auto-deployed from the GitHub `main` branch
- Data: local state / localStorage first; add a database only if ARCHITECTURE.md requires it
- Any AI/LLM calls go through a server-side API route; API keys live only in `.env.local`

## Rules for every task
1. Work one phase at a time from `prompts/`. Never start the next phase unless asked.
2. Before writing code, list in 3–5 bullets what you will change and which files.
3. After changes, run `npm run build` and `npm run lint` and fix every error before saying you're done.
4. End every phase with a "How to test" checklist: exact clicks in the browser to prove the
   new work functions AND the demo flow still works.
5. Never break the demo flow. If a change risks it, say so before making it.
6. Don't add npm packages without explaining why; prefer what is already installed.
7. Never commit secrets — `.env*` stays in `.gitignore`.
8. Never put real emails, phone numbers, or real people's names in code or seed data.
   Use obviously fake sample data.
9. Mobile-first: judges will open the live link on phones. Every screen must look right at 375px wide.
10. Every error the user can hit shows a friendly message — never a raw stack trace or blank screen.
11. Keep code simple: small components, clear names, no clever abstractions.
12. After a phase passes its tests, commit with a clear message.
13. PINs are not sensitive; they can be shown and used freely.

## Design
- Clean, modern, confident. One accent color, generous spacing.
- Realistic sample data, never lorem ipsum.
- Every screen has a loading state and an empty state.

## Feature freeze
After Tuesday 11/3 night: bug fixes and polish only. No new features.

## Next.js notes
- This project uses Next.js 16, which differs from older versions. Before writing Next.js code, read AGENTS.md and the docs it points to in `node_modules/next/dist/docs/`.
- UI components come from shadcn/ui (`src/components/ui/`). Add more with `npx shadcn@latest add <name>`.

## Handoff to the planner (required after EVERY task)
I work with a separate planning assistant that cannot see this folder or your output.
At the end of every task, after your summary and "How to test" checklist, write a
handoff for that planner inside ONE fenced code block so I can copy it in one click.
Use exactly this format:

HANDOFF — <phase or task name> — <date and time>
STATUS: <DONE / PARTIAL / BLOCKED>
WHAT I DID:
- <each change, with file paths>
FILES CREATED/CHANGED:
- <path>: <one-line purpose>
TESTS RUN:
- <command or check>: <PASS / FAIL + short detail>
PROBLEMS / DECISIONS I MADE:
- <anything that went wrong, anything I guessed, anything that differs from the prompt>
CURRENT STATE OF THE APP:
- <what works right now, what the user can see>
OPEN QUESTIONS FOR THE PLANNER:
- <questions, or "none">
SUGGESTED NEXT STEP:
- <one line>

Rules for the handoff:
- Be factual. If a test was not run, say "NOT RUN". Never claim something works without checking it.
- Include the exact text of any error you couldn't fix.
- Keep it under 40 lines.
