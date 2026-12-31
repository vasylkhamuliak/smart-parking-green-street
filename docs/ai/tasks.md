# Task reference

Use only the section needed for the current task.

## Sleep prevention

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

Once verified, run `AWAKE_PID=12345 make ai-brief` with the recorded **awake** PID.
This reads both providers and checks the wrapper, its timed `caffeinate -dims -t` child and
that child's system sleep assertion. The estimated seconds left come from the child timer.
An incomplete window or unverified assertion returns a nonzero status. Check the affected
provider with `make ai-status` or inspect the processes and `pmset -g assertions` directly.
The command never starts, renews or stops a process.

## Handover

- Re-run `make ai-status` before handover and compare providers and reset times. Choose a model with more than 20% in every relevant window.
  In user-authorized autonomous Orca work, hand over automatically through Orca and verify its delivery receipt; otherwise propose
  delegation and wait for the user's choice. Switching models on the same provider may not restore quota.
- Save the objective, branch and SHA, changed paths, decisions, checks, blockers and next action without secrets or transcripts.
  In Orca work update the four checkpoint files from the workflow, with `.orca/handoff.md` last. A worker reports to its coordinator.
- If quota data fails or belongs to another account, retry once and report it as unknown. Save state and pause rather than assuming
  unlimited quota. If neither provider has a reserve, report the reset time. Instructions cannot guarantee automatic recovery after exhaustion.

## Stage completion

- At the end of a stage:
  1. one browser pass with [playwright-check](../../.claude/skills/playwright-check/SKILL.md) after major or important frontend changes, not after every edit;
  2. after major frontend changes `make screenshot`, and `make video` if a shown flow changed. Never use the development database.
     Look at the results, and fix visible defects or add them to the roadmap. Adapt `scripts/screenshot.mjs` when the main screen changes;
  3. follow the [security policy](security.md): inspect the stage diff and relevant existing findings, audit changed
     dependency lockfiles, and run affected tests. A separate model scan is optional and reserved for exceptional unresolved
     risks or an explicit request. Scope it only to functionality and files changed in that stage; do not scan unchanged areas.
     Run `make ai-status` before any scan. Do not start a model scan at 30% or less in any relevant quota window, with unknown
     quota, or without enough reserve to finish above 20%. Record the skipped scan and reason. No routine full-repository scans
     or model comparisons. A stage with a confirmed open critical or high finding is not complete.

## Language

- English: AGENTS.md, CLAUDE.md, code, comments, skills with their files, README and `docs/`. The roadmap also has Ukrainian text: change both together.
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
