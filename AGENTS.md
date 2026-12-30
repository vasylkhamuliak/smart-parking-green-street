# Smart Parking Green Street

Respond in Ukrainian unless the user requests another language. This is a learning project.
Briefly explain important decisions and how to verify them.

## Language conventions

- Write AGENTS.md, CLAUDE.md, skills and their supporting materials, code comments and docstrings in English.
- Write the README and everything in `docs/` in English. The roadmap also has a Ukrainian translation: change both texts together.
- The product UI is in Ukrainian and English. Texts live in `apps/web/src/messages`, never in components.
  Browser tests name controls in Ukrainian, and `tr` in `e2e/support.ts` finds the English text.

## Project scope

- The [idea and decisions](docs/ideas/parking-map.md) describe a standalone application
  with its own data. Keep it independent of other projects.
- The first mobile scenario is viewing the yard map and the freshness of its status,
  then recording the start and end of a parking session. Spaces are available to everyone.
  Cars may park outside marked spaces. Stale observations become unknown.
- Built: Next.js editor in `apps/web`, NestJS API with Prisma and PostgreSQL in `apps/api`,
  geometry and validation in `packages/yard`, HTTP contract in `packages/shared`.
  Three.js and a separate Python recognition service come later.
- The [roadmap](docs/roadmap.html) gives the order of stages. Compare it with actual files.
  All features are built and checked locally first. AWS comes after that, and Telegram is the last stage.
  Until then, features must work without AWS or Telegram accounts.
- Record lasting architecture choices in [docs/architecture](docs/architecture/README.md) and real problems worth
  remembering in the [case studies](docs/ai/case-studies.md). Do not invent examples.
- Keep geometry rules only in `packages/yard`. The web app and the API both import them.
- Build features in the real application, not in separate demo pages. `preview/` is
  a diagnostic viewer and not a design reference.
- Use interview mode only when the user requests an interview. Its guide, `docs/interview.md`,
  is a personal file outside Git and may be missing.

## Privacy

- Use fictional yards, cars and contacts in examples, tests and model prompts.
  Do not publish real layouts, addresses, photos, license plates, phone numbers,
  secrets or residents' activity history.
- `private-yard/` holds the real yard. Never change its files or copy their contents
  into Git, Docker images, fixtures, seeds or screenshots.

## Interface

Before creating, changing or reviewing UI, apply [natural-ui](.claude/skills/natural-ui/SKILL.md).
It routes to the other design skills and references. If the agent does not support skills, read the file.
For a new design, compare two or three options and wait for the user's selection before approving the style.
Preserve the current style for reviews and local fixes.
Use the root [DESIGN.md](DESIGN.md) for colors, typography, radii and spacing.
Every new screen must work in the light and dark themes. Take colors only from the tokens.

## Git and review

- During requested autonomous Orca work, the coordinator may create task branches,
  commit and push scoped changes to those branches. Workers leave Git operations to
  the coordinator. Otherwise commit or push only when the user asks.
- Before **each** merge into `master`, ask the user in chat whether to merge the
  reviewed changes now or open a PR for their review. Recommend a small PR for
  significant changes. Wait for explicit approval of the specific revision.
  Opening or reviewing a PR, green CI and permission to work autonomously do not
  authorize a merge. Never enable auto-merge or bypass approval by pushing to `master`.
- Follow the [branch and review workflow](docs/ai/workflow.md#branches-and-review).
  After a verified merge, clean up the merged task branch locally and on the remote
  when safe, including after the user merges a PR.
- Do not mention AI, AI tools, models or agents in commit subjects or bodies.
  Do not add AI attribution, generated-by signatures or AI co-author trailers.
  Describe the actual changes and their purpose.

## Work and verification

- Check the current worktree and git status. Preserve other people's changes.
- Start with files needed for the task. Use local tools for search and formatting.
- For code questions use [CodeGraph](.claude/skills/codegraph/SKILL.md) before grep or reading whole files:
  `codegraph explore "<question>"`, or the MCP tools. Run `make codegraph` after a branch switch or large edits.
  During ordinary work, do not start other agents without a request.
- Before a new module, route, table, permission or save-format change, write
  a [spec](.claude/skills/spec/SKILL.md). Cover API behavior with [feature-test](.claude/skills/feature-test/SKILL.md)
  and look for missed failures with [test-edge-cases](.claude/skills/test-edge-cases/SKILL.md).
- Run checks relevant to the changed area: `make check` for types and unit tests,
  `make test-api` for the API with a database, `make test-e2e` for browser flows.
  `make up` starts the application. See the [README](README.md) for the rest.
- From stage 00.6, end every stage with the [security check](docs/ai/security.md). Do not call a stage complete while a confirmed
  critical or high finding is open. The user has requested these scans, including the agents that the scanning tools start.
- For documentation, check local links. Report what was verified and what remains unverified.
- Run browser checks once, at the end of a stage with major or important frontend changes,
  not after every edit. Follow [playwright-check](.claude/skills/playwright-check/SKILL.md).
- After each major stage of frontend changes, update the README screenshot and, when a shown flow changed, the video: run `make screenshot` and `make video`, look at the result and
  fix visible defects or add them to the roadmap. When the main screen changes, adapt `scripts/screenshot.mjs`
  to show the most useful new feature. Use fictional data only, never the development database.
- Keep the laptop awake during a task or stage expected to take more than a few minutes.
  Skip this for questions and small edits. In Orca work only the coordinator does it.
  - Start once: `nohup awake 2h >/dev/null 2>&1 & echo $!`. Remember the printed PID.
    Always set a duration, so a forgotten process ends by itself. Start again if the work outlasts it.
  - Stop when the work is completed, paused, blocked or waiting for the user:
    `kill <PID>; pkill -P <PID>`. Both are needed for an immediate stop.
  - Stop only your own PID: the user or another agent may run `awake` too.
    If the command is missing, continue without it.
- When handing work to another agent, briefly state the objective, changed files,
  checks and next step. Exclude secrets, private data and the full chat transcript.

## Autonomous Orca work

Only when the user requests it. Read the [workflow](docs/ai/workflow.md) for roles, quota limits
and recovery, and the [model selection guide](docs/ai/models.md) before choosing agents, models or effort.
A dispatched worker reports to the coordinator, starts no workers and does not edit `.orca/`.

The coordinating chat owns the local checkpoint files. Check for an unfinished task before writing:

- `.orca/current-task.md`: objective and acceptance criteria, or a link to the spec.
- `.orca/progress.md`: completed steps, changed paths and actual test results.
- `.orca/decisions.md`: decisions and reasons.
- `.orca/handoff.md`: owner, status, blockers and next action. Update it last.

Run `make ai-status` at the start and before major stages or delegation. Save checkpoints
after milestones, before transfers and on pause or completion. On resume, verify the task, worktree,
Git changes and worker status before editing. Keep checkpoints private and concise.
Exclude credentials and personal data.
