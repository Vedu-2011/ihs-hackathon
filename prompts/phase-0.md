# Phase 0 — App skeleton (idea-independent)

> STATUS: Scaffolding DONE (Sat 10/31) — Next.js 16 + Tailwind + shadcn/ui (button, card) + placeholder page; build and lint pass. Remaining on the Mac: npm install, git init + first commit.

Goal: an empty but working Next.js app in this folder, committed to git, ready to deploy.
Do NOT build any product features yet — the idea is not chosen.

## Tasks
1. Scaffold the latest Next.js app INTO THIS EXISTING FOLDER with:
   TypeScript, Tailwind CSS, ESLint, App Router, `src/` directory, npm, import alias `@/*`.
   This folder already contains CLAUDE.md, docs/ and prompts/ — these must survive untouched.
   Recommended approach: scaffold into a temporary sibling folder, then move the generated
   files in here, then delete the temp folder.
   If the scaffolder generates its own CLAUDE.md or AGENTS.md, do NOT overwrite ours:
   append its content to the bottom of our CLAUDE.md under a heading "## Next.js notes".
2. Initialize shadcn/ui with default settings (neutral base color). Add only the `button`
   and `card` components for now.
3. Replace the default home page with a simple centered placeholder:
   a heading "IHS Hackathon", a subtitle "Something great is coming", and one shadcn Button.
   It must look clean at 375px wide (phone) and on desktop.
4. Make sure `.gitignore` ignores `node_modules`, `.next`, and all `.env*` files.
5. Run `npm run build` and `npm run lint`. Fix every error.
6. `git init` (if not already a repo), set the branch to `main`, and commit everything with
   the message "Phase 0: Next.js skeleton".

## When finished, give me
- A 3–5 bullet summary of what was created.
- The "How to test" checklist below, confirmed.

## How to test
1. `npm run dev` starts with no errors.
2. http://localhost:3000 shows the placeholder page.
3. In the browser dev tools phone view (375px), the page still looks centered and clean.
4. `git log --oneline` shows the Phase 0 commit.
5. CLAUDE.md still starts with "# CLAUDE.md — IHS Hackathon Project", and docs/ and prompts/ are unchanged.
