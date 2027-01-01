# Smart Parking Green Street

Shared yard parking map. Reply in Ukrainian. Explain important decisions briefly.
Lead with results, checks, gaps and any decision needed. Aim for 15 lines or fewer.
Link details instead of listing files or logs. Number questions together.

## Start and budget

- Check Git status first. Preserve local changes. No other agents without a user request, except the
  [review before a PR](docs/ai/workflow.md#review-before-a-pr).
- Run `make ai-status` at session start. Keep the Mac awake throughout active work.
  Follow [sleep prevention](docs/ai/tasks.md#sleep-prevention) on setup, renewal or failure.
  Stop and verify only your own process when done, paused, blocked or waiting. Only the coordinator handles this in autonomous Orca work.
- Use `AWAKE_PID=12345 make ai-brief` with the recorded PID before substantial steps and after each completed step.
  One fresh result covers adjacent boundaries. Use bounded waits and check at least every 15 minutes.
  Use full `make ai-status` before scans, delegation and handover.
- Use the lowest relevant session, weekly and model quota. At 30% or less shrink scope.
  At 20% or less save the smallest safe checkpoint and pause. Retry missing or mismatched quota once,
  then report unknown and pause. Follow [handover](docs/ai/tasks.md#handover) when saving or transferring work.

## Scope

Read only relevant sections. Load each applicable skill once from `.claude/skills/<name>/SKILL.md`.
Follow skill references only when their trigger applies. Explicitly requested skills always apply.

- **Small** (question, copy, docs, configuration). Inspect the target and verify the answer,
  changed links or command. Use `codegraph` before code searches or reading whole source files.
  Run `make codegraph` after switching branches or large edits.
- **Standard** (fix or feature). Add `clean-code` for implementation or refactoring,
  `secure-code` for trust boundaries and dependencies, `feature-test` for API coverage and
  `test-edge-cases` for failure paths. Run affected checks (`make check`, `make test-api`, `make test-e2e`).
- **Large** (stage or cross-component change). Also check the [roadmap](docs/roadmap.html)
  against the code and [project decisions](docs/ai/tasks.md#project). Follow
  [stage completion](docs/ai/tasks.md#stage-completion) at the end of a stage.
- After changing `AGENTS.md`, `CLAUDE.md`, a skill or `docs/ai/`, update
  [Working with AI](README.md#working-with-ai) if the behavior it describes changed.
- At any size, write a `spec` first for a new module, route, table, permission or save format.
  Apply [security policy](docs/ai/security.md) before any scan. No routine scans. No extra reviewers beyond the one before a PR.

## Project

English for code, comments, docs, instructions and skills. Update both roadmap languages together.
UI copy only in `apps/web/src/messages` (Ukrainian and English). See [language](docs/ai/tasks.md#language) for browser tests.
Next.js in `apps/web`, NestJS and Prisma in `apps/api` (migrations with Knex), geometry only in `packages/yard`,
HTTP types in `packages/shared`. Build in the real app locally first, independent of AWS and Telegram.
Use [project guidance](docs/ai/tasks.md#project) for architecture, case studies and planning.

## Privacy

- Use only fictional yards, cars and contacts in examples, tests, screenshots and prompts. Never publish real layouts, addresses,
  photos, plates, phone numbers, secrets or activity history.
- `private-yard/` holds the real yard, and the development database may contain it. Never change the files or copy
  their contents into Git, Docker images, fixtures, seeds or screenshots.

## Interface

- Before UI work apply [natural-ui](.claude/skills/natural-ui/SKILL.md). It names the other design skills to use.
- Colors, type, radii and spacing come only from the tokens in [DESIGN.md](DESIGN.md). Every screen works in both themes.
- For a new design compare two or three options and wait for the user's choice. For reviews and local fixes keep the style.

## Git

- Commit to a task branch at any time, without asking. Never commit to `master`.
- Before a PR with a significant change, get one [quick review](docs/ai/workflow.md#review-before-a-pr) from the other provider.
- Keep one stage in one branch and separate its steps with commits. Push or open a PR when the user asks.
  Only the coordinator of requested autonomous Orca work may push task branches without asking.
- Before **each** merge into `master`, ask whether to merge or open a PR, and wait for approval of that exact revision.
  Green CI, a PR or permission to work autonomously is not approval. Never enable auto-merge or bypass approval by pushing to `master`.
- After a verified merge, delete the task branch locally and on the remote when safe.
  Always follow [branches and review](docs/ai/workflow.md#branches-and-review).
- Do not mention AI, models or agents in commits, and add no attribution or co-author lines. Describe the change and its purpose.

## Orca

Only on request, except the [review before a PR](docs/ai/workflow.md#review-before-a-pr). The coordinator reads the
[workflow](docs/ai/workflow.md) and the [model guide](docs/ai/models.md) first and owns the `.orca/` files. A dispatched worker reports to the coordinator, starts no workers, and does not change Git state or edit `.orca/`.
