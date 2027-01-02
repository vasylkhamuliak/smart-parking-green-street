# Task reference

Use only the section needed for the current task.

## Sleep prevention

- Start one `awake <minutes>` with a margin for the whole task. In Orca send it to an idle shell of this worktree
  (`orca terminal list --json`, then `orca terminal send --terminal <handle> --text 'awake 120' --enter --json`), or create
  one with `orca terminal create --command 'awake 120' --title awake --json`.
  Outside Orca use `nohup awake 120 >/dev/null 2>&1 & echo $!`.
- Verify it once: `pmset -g assertions` shows a live `caffeinate`. Renew it only before it expires.
  If it cannot be verified, say so and do not start long work.
- When the work is done, paused or waiting for the user, stop the process you started and check that it stopped.
  Never stop an `awake` or a terminal of another task.
- `AWAKE_PID=<pid> make ai-brief` shows both quotas and the remaining time in one line. It is not a routine step.

## Handover

- Run `make ai-status` and compare providers and reset times. Choose a model with more than 20% in every relevant window.
  In authorized autonomous Orca work hand over through Orca and verify its delivery receipt, otherwise propose it and wait.
  Switching models on the same provider may not restore quota.
- Save the objective, branch and SHA, changed paths, decisions, checks, blockers and next action without secrets or transcripts.
  In Orca work update the four checkpoint files from the workflow, with `.orca/handoff.md` last. A worker reports to its coordinator.

## Stage completion

1. Pass the [gates](workflow.md#gates) of the stage.
2. If the screen or flow in the README changed, run `make screenshot`, and `make video` for the flow. Never use the
   development database. Look at the results. Adapt `scripts/screenshot.mjs` when the main screen changes.
3. Follow the [security policy](security.md): inspect the stage diff and existing findings, and audit changed lockfiles.
   A stage with a confirmed open critical or high finding is not complete.

## Language

- English: AGENTS.md, CLAUDE.md, code, comments, skills with their files, README and `docs/`. The roadmap also has Ukrainian text: change both together.
  [Prompts for the owner](prompts.md) are in Ukrainian, because the owner pastes them into a chat.
- The UI is in Ukrainian and English. Its texts live only in `apps/web/src/messages`.
  Browser tests name controls in Ukrainian, and `tr` in `e2e/support.ts` finds the English text.

## Project

- `apps/web` Next.js editor, `apps/api` NestJS with Prisma, Knex migrations and PostgreSQL, `packages/yard` geometry and validation,
  `packages/shared` HTTP contract. Geometry rules live only in `packages/yard`.
- The [roadmap](../roadmap.html) and [delivery plan](../delivery-plan.md) give the order of stages, and the [idea](../ideas/parking-map.md) the product decisions.
  Everything is built and checked locally first. The Telegram group bot (R4) may come before AWS; features must work without those accounts.
  Compare the roadmap with actual files. The application and its data stay independent of other projects.
- Record lasting architecture choices in [docs/architecture](../architecture/README.md) and real problems worth remembering
  in the [case studies](../ai/case-studies.md).
- Build in the real application, not in demo pages. `preview/` is a diagnostic viewer, not a design reference.
- Interview mode only on request. Its guide, `docs/interview.md`, is outside Git and may be missing.
