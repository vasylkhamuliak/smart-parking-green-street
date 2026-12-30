# Smart Parking Green Street

A learning project: a yard map with parking spaces that everyone shares.
Reply in Ukrainian unless asked otherwise. Briefly explain important decisions.

## Final answer

- Short and clear: the result first, then what the user must decide or do. Aim for at most 15 lines.
- Say what was verified and what was not. Leave out file lists, command logs and steps that went as expected.
- Put details into the commit, spec or docs, and link them. Ask all questions together, numbered.

## Language

- English: AGENTS.md, CLAUDE.md, code, comments, skills with their files, README and `docs/`. The roadmap also has Ukrainian text: change both together.
- The UI is in Ukrainian and English. Its texts live only in `apps/web/src/messages`.
  Browser tests name controls in Ukrainian, and `tr` in `e2e/support.ts` finds the English text.

## Project

- `apps/web` Next.js editor, `apps/api` NestJS with Prisma and PostgreSQL, `packages/yard` geometry and validation,
  `packages/shared` HTTP contract. Geometry rules live only in `packages/yard`.
- The [roadmap](docs/roadmap.html) gives the order of stages, and the [idea](docs/ideas/parking-map.md) the product decisions.
  Everything is built and checked locally first, then AWS, then Telegram. Features must work without those accounts.
  Compare the roadmap with actual files. The application and its data stay independent of other projects.
- Record lasting architecture choices in [docs/architecture](docs/architecture/README.md) and real problems worth remembering
  in the [case studies](docs/ai/case-studies.md).
- Build in the real application, not in demo pages. `preview/` is a diagnostic viewer, not a design reference.
- Interview mode only on request. Its guide, `docs/interview.md`, is outside Git and may be missing.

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
- Keep one stage in one branch and separate its steps with commits. Push or open a PR when the user asks.
  Only the coordinator of requested autonomous Orca work may push task branches without asking.
- Before **each** merge into `master`, ask whether to merge or open a PR, and wait for approval of that exact revision.
  Green CI, a PR or permission to work autonomously is not approval. Never enable auto-merge or bypass approval by pushing to `master`.
- After a verified merge, delete the task branch locally and on the remote when safe.
  Always follow [branches and review](docs/ai/workflow.md#branches-and-review).
- Do not mention AI, models or agents in commits, and add no attribution or co-author lines. Describe the change and its purpose.

## Work and checks

- Check git status first and preserve other people's changes. Read only the files the task needs.
- For code questions use [CodeGraph](.claude/skills/codegraph/SKILL.md) before grep or reading whole files.
  Run `make codegraph` after a branch switch or large edits.
- Do not start other agents without a request. Security scans are requested, with the agents they start.
  In a handoff give the objective, changed files, checks and next step, without secrets, private data or the chat transcript.
- Write a [spec](.claude/skills/spec/SKILL.md) before a new module, route, table, permission or save-format change.
  Cover the API with [feature-test](.claude/skills/feature-test/SKILL.md) and look for missed failures with
  [test-edge-cases](.claude/skills/test-edge-cases/SKILL.md).
- Run what the change affects: `make check` (types, lint, unit tests), `make test-api`, `make test-e2e`. `make up` starts the application.
  After documentation changes check local links.
- At the end of a stage:
  1. one browser pass with [playwright-check](.claude/skills/playwright-check/SKILL.md) after major or important frontend changes, not after every edit;
  2. after major frontend changes `make screenshot`, and `make video` if a shown flow changed. Never use the development database.
     Look at the results, and fix visible defects or add them to the roadmap. Adapt `scripts/screenshot.mjs` when the main screen changes;
  3. the [security check](docs/ai/security.md). A stage with a confirmed open critical or high finding is not complete.
- For work longer than a few minutes run `nohup awake 2h >/dev/null 2>&1 & echo $!` once, again if it expires.
  Run `kill <PID>; pkill -P <PID>` when the work is done, paused, blocked or waiting for the user. Stop only your own PID.
  In Orca work only the coordinator does this. Continue without it if the command is missing.

## Orca

Only on request. The coordinator reads the [workflow](docs/ai/workflow.md) and the [model guide](docs/ai/models.md) first and owns the
`.orca/` files. A dispatched worker reports to the coordinator, starts no workers, and does not change Git state or edit `.orca/`.
