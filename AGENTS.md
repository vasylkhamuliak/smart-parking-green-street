# Smart Parking Green Street

Shared yard parking map. Reply in Ukrainian. Explain important decisions briefly.
Lead with results, then what was left out and any decision needed. Aim for 15 lines or fewer.
Link details instead of listing files or logs. Number questions together.

## Start and budget

- Check Git status first. Preserve local changes. No other agents without a user request, except the
  [review before a PR](docs/ai/workflow.md#review-before-a-pr).
- Run `make ai-status` at session start, before a worker, a scan or a Large stage, and about once an hour in long work.
  Above 30% skip it between steps. At 21-30% prepare the checkpoint at once and check again before each next step.
  Use the lowest relevant session, weekly and model quota. At 30% or less shrink scope. At 20% or less save the smallest
  safe checkpoint and pause. Retry missing or mismatched quota once, then report unknown and pause.
  Follow [handover](docs/ai/tasks.md#handover) when saving or transferring work.
- Keep the Mac awake with one process for the whole task, see [sleep prevention](docs/ai/tasks.md#sleep-prevention).
  Stop only your own when done, blocked or waiting. In autonomous Orca work only the coordinator handles quota and sleep.

## Scope

An empty `<placeholder>` in a request: write your assumption and go on. Ask first if the goal or the target is missing, or if
the answer changes the design, data, rights or publication. An empty placeholder never means approval.
Read only relevant sections. Load each applicable skill from `.claude/skills/<name>/SKILL.md`.
Follow skill references only when their trigger applies. Explicitly requested skills always apply.
After the context was compacted load them again, and reopen the plan or spec with its brief, acceptance table and open questions.
Use `codegraph` before code searches or reading whole source files, and `make codegraph` after switching branches or large edits.

Take the highest size that applies. A change that needs a [review before a PR](docs/ai/workflow.md#review-before-a-pr) is never Small.

- **Small** (question, copy, docs, configuration that reaches no data or services, a local fix that keeps behavior, placement
  of actions and access). Verify the answer, changed links or command.
  After a visible change look at the changed screen once.
- **Standard** (fix or feature, and always a new screen or a new or moved action on one). Add `clean-code` for
  implementation, `secure-code` for trust boundaries and dependencies, `feature-test` for API coverage and
  `test-edge-cases` for failure paths.
- **Large** (stage or cross-component change). Also check the [roadmap](docs/roadmap.html) against the code and
  [project decisions](docs/ai/tasks.md#project), and follow [stage completion](docs/ai/tasks.md#stage-completion).
- Work is done when it passed the [gates](docs/ai/workflow.md#gates) of its size. Missing evidence means **not done**:
  finish it, or ask the owner to waive that line. Never report it as a gap of finished work.
- Write a `spec` first for a new screen, module, route, table, permission or save format.
- Apply [security policy](docs/ai/security.md) before any scan. No routine scans. No extra reviewers beyond the one before a PR.
- After changing these rules, a skill or `docs/ai/`, update [Working with AI](README.md#working-with-ai) if it describes them.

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
- For a new visual direction or an open interaction choice compare two or three options and wait for the user's choice.
  A page in an approved style needs a [screen brief](.claude/skills/spec/SKILL.md#template) instead.

## Git

- Commit to a task branch at any time, without asking. Never commit to `master`.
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
