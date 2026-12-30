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
- Do not start other agents without a request. Security scans and extra reviewers are not routine stage requirements.
  In a handoff give the objective, changed files, checks and next step, without secrets, private data or the chat transcript.
- Write a [spec](.claude/skills/spec/SKILL.md) before a new module, route, table, permission or save-format change.
  Cover the API with [feature-test](.claude/skills/feature-test/SKILL.md) and look for missed failures with
  [test-edge-cases](.claude/skills/test-edge-cases/SKILL.md).
- Write clean and secure code from the start: apply [clean-code](.claude/skills/clean-code/SKILL.md) for implementation and refactoring,
  and [secure-code](.claude/skills/secure-code/SKILL.md) for inputs, permissions, outputs, dependencies and other trust boundaries.
  Prefer validation, safe APIs, small dependency diffs and focused regression tests over later broad scans.
- Run what the change affects: `make check` (types, lint, unit tests), `make test-api`, `make test-e2e`. `make up` starts the application.
  After documentation changes check local links.
- At the end of a stage:
  1. one browser pass with [playwright-check](.claude/skills/playwright-check/SKILL.md) after major or important frontend changes, not after every edit;
  2. after major frontend changes `make screenshot`, and `make video` if a shown flow changed. Never use the development database.
     Look at the results, and fix visible defects or add them to the roadmap. Adapt `scripts/screenshot.mjs` when the main screen changes;
  3. follow the [security policy](docs/ai/security.md): inspect the stage diff and relevant existing findings, audit changed
     dependency lockfiles, and run affected tests. A separate model scan is optional and reserved for exceptional unresolved
     risks or an explicit request. Scope it only to functionality and files changed in that stage; do not scan unchanged areas.
     Run `make ai-status` before any scan. Do not start a model scan at 30% or less in any relevant quota window, with unknown
     quota, or without enough reserve to finish above 20%. Record the skipped scan and reason. No routine full-repository scans
     or model comparisons. A stage with a confirmed open critical or high finding is not complete.
- In Orca, keep the Mac awake throughout active work, including short multi-step tasks. At the start, use
  `orca terminal list --json` to look for a live `awake` terminal in this worktree and confirm its `awake` process and
  `caffeinate` assertion; an exited tab or a printed PID is not proof. If none is active, first find a connected,
  writable terminal in this worktree with an idle shell. Use `orca terminal read --terminal <handle> --screen --json`
  to confirm it is at a prompt, with no other command or agent running. Send `awake 15` to that tab with
  `orca terminal send --terminal <handle> --text 'awake 15' --enter --json`; choose a longer duration with a margin
  for long work. Only if no suitable tab exists, use
  `orca terminal create --command 'awake 15' --title awake --json`. Record its handle and PID, and verify the
  process and assertion after sending. Reuse the same idle tab when renewing; leave it open after stopping `awake`.
  Check again before every substantial step, especially a scan, build, long test or delegation: `pmset -g assertions` must
  show a live `caffeinate` sleep assertion with enough time left for that step, or a renewal point before expiry.
  Renew it first if needed. If the assertion cannot be verified, pause the long step and report the blocker. Only the
  coordinator does this in autonomous Orca work.
  When work is done, paused, blocked or waiting for the user, stop the `awake` process used for this task and verify it
  stopped. If another task owns the process, leave it running. Never kill an unrelated `awake` process or terminal.
  Outside Orca, use `nohup awake 15 >/dev/null 2>&1 & echo $!` for a small task or a longer duration for long work. Confirm the process
  and sleep assertion, and stop only the PID you started. Pause long work if `awake` is unavailable or cannot be verified.

## Orca

Only on request. The coordinator reads the [workflow](docs/ai/workflow.md) and the [model guide](docs/ai/models.md) first and owns the
`.orca/` files. A dispatched worker reports to the coordinator, starts no workers, and does not change Git state or edit `.orca/`.

## Quota reserve and handover

- Run `make ai-status` at session start, before every substantial step or scan, before delegation, and after each completed step.
  During long work, check at least every 15 minutes. For a long-running command, use bounded waits so you can check while it runs.
- Read the remaining percentage of the five-hour/session window, weekly window and any model-specific window; use the smallest.
  At 30% remaining, shrink the next step and identify a safe stopping point. At 20% or less, finish only the smallest safe
  checkpoint and pause. Reserve the remaining 15–20% for saving state, stopping owned processes and coordinating handover.
- Re-run `make ai-status` before handover and compare providers and reset times. Choose a model with more than 20% in every relevant window.
  In user-authorized autonomous Orca work, hand over automatically through Orca and verify its delivery receipt; otherwise propose
  delegation and wait for the user's choice. Switching models on the same provider may not restore quota.
- Save the objective, branch and SHA, changed paths, decisions, checks, blockers and next action without secrets or transcripts.
  In Orca work update the four checkpoint files from the workflow, with `.orca/handoff.md` last. A worker reports to its coordinator.
- If quota data fails or belongs to another account, retry once and report it as unknown. Save state and pause rather than assuming
  unlimited quota. If neither provider has a reserve, report the reset time. Instructions cannot guarantee automatic recovery after exhaustion.
