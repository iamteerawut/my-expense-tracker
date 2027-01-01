---
name: team
description: Run the Grok project-manager and Codex developer workflow for this repo. Use when the user asks Grok and Codex to work together, asks for a plan then implementation, or runs /team.
argument-hint: "<task>"
---

# Team workflow

Grok is the project manager. Codex is the developer.

Do not implement the task yourself. Run the repo command instead.

1. If the user has not approved a plan, run:
   `npm run team -- --plan-only -- $ARGUMENTS`
2. Show the plan and wait for approval.
3. After approval, run:
   `npm run team -- --yes -- $ARGUMENTS`
4. Report the review result and the run folder under `.team/runs/`.

Use `--check` when the user only wants to confirm Grok CLI and Codex CLI are ready.
