# Autonomous work through Orca

These rules apply when the user asks for an autonomous implementation through Orca.
Claude is the default coordinator. Use the installed orchestration skill and its current
reference. Involve Codex through Orca workers.

## Roles and order

1. Check the working directory, git status, AGENTS.md and the local skills.
   Work with the current uncommitted files. Create a worktree only when needed and make sure
   it has the required materials. Preserve other people's changes.
2. Check the quotas of both providers as [AGENTS.md](../../AGENTS.md#start-and-budget) says. Nothing monitors them in the
   background. The CLI reads the system accounts. If Orca uses another account, these numbers do not apply to it.
3. Claude implements the core code and fixes. Involve Codex for ideas when needed,
   frontend tasks and review of significant changes. Small edits need no separate review.
   Only one worker at a time changes files in the current directory, unless the user allows
   parallel workers that own different files. The coordinator does not edit
   a worker's files while it runs. Start a review after the changes are finished.
4. To save tokens, start with one worker and give it exact paths and completion criteria.
   Choose the model and effort by the [selection guide](models.md) and any explicit user
   instructions. Models of one provider may share a quota.
5. At 20% or less start no new implementation or scan. Use the rest for saving state and coordination.
   If the other provider has more than 20% in every relevant window, hand the work over through Orca when autonomous work
   is authorized, otherwise propose it. Orca's delivery receipt does not prove the recipient has read the task.
   If neither provider has a reserve, save the state, pause and report the reset time.
6. Pass the [gates](#gates), go through the review findings and fix the confirmed problems.
   At the end of a stage follow the [security policy](security.md). Report the result, the checks and remaining blockers.

## Gates

These apply to every chat. A gate is passed when its evidence shows a pass on the delivered change. A failed, missing or
outdated result means the work is not done: finish it, or ask the owner to waive that line. After a fix repeat the affected
checks and look again at every screen that changed.

| Gate | Evidence | Small | Standard | Large |
| --- | --- | --- | --- | --- |
| 1. Intake: the request in one sentence and its size | The first reply | yes | yes | yes |
| 2. Scope: what is included, and what this person will want next | **Left out**, in the spec or plan and in the chat | no | yes | yes |
| 3. [Screen brief](../../.claude/skills/spec/SKILL.md#template) for a new screen or a new or moved action | The brief, written before the code | no | yes | yes |
| 4. Options, only for a new visual direction, an open interaction choice or on request | The owner's choice | no | if open | if open |
| 5. Checks | Commands and results, see below | affected | yes | yes |
| 6. [Visual acceptance](../../.claude/skills/playwright-check/SKILL.md#visual-acceptance) by the author | Small: route, state and what was seen. Otherwise the acceptance table with a result in each line and the images the author opened | one look | changed screens | changed screens |
| 7. [Independent acceptance](#review-before-a-pr) | The reviewer's verdict on one revision, before the PR is opened | no | significant change | significant change |
| 8. Delivery: the application answers after the change | HTTP status of the worktree stack, and of port 3080 once the change is there. No yards or lists opened | app code | app code | app code |

Repeat **Left out** to the owner in plain words. It does not stop clear work. Ask first only when the answer changes the
design, the data or the rights. Only the owner makes a spec `agreed`. Clear work may start while it is `draft`.

### When each check runs

| Moment | Run |
| --- | --- |
| While editing | The unit test or type check of what changed |
| Before a commit | `make check`, and `make test-api` if `apps/api` changed. Copy only: both languages and the tests of that label |
| After a batch of edits to a screen or flow | The affected file: `make test-e2e ARGS='e2e/access.spec.ts'` |
| After a failure | Only the failed test: `make test-e2e ARGS='e2e/access.spec.ts:154'`, with the line where the test starts |
| Once per stage | The whole suite: in CI when there is a PR, otherwise `make test-e2e` before the merge question |
| Shared test support, Playwright configuration, shared header or global styles changed | The whole suite locally too, once, on the final batch |
| Once per Large stage with a changed screen | `make test-phones`, on the final batch and not at the same time as another browser suite. It needs the browsers of [README](../../README.md#checks) |

CI skips the repeat in English on pull requests, so run the affected files locally: they cover both languages.
Push fixes in one batch. Watch CI in the background and work on the next gate meanwhile.

## Branches and review

1. Start from a freshly fetched `origin/master`. One branch holds one stage or one independent change.
   Separate the steps with commits that each pass the checks. If work depends on a pending change, wait for its merge.
2. Keep the diff reviewable. Split a stage into several PRs when parts are useful alone. Keep tests with the implementation.
   Leave out unrelated formatting.
3. After the checks, show the branch, SHA, scope, risks and test results. Ask whether to merge or open a PR.
   Recommend a PR for changes spanning components, architecture, data formats or important user flows.
4. The user can merge the PR or authorize the merge explicitly.
5. Before changing `master`, verify the approval for this branch and SHA, the diff against the latest base and green CI.
   Ask again if anything changed. Silence, a timer, an earlier plan or passing checks are not approval.
6. After a merge, or on resume, fetch and verify inclusion in `origin/master` by ancestry or by the merged PR with the exact reviewed
   head SHA. Work only in a clean, idle worktree. Fast-forward local `master`, then delete the
   task branch locally and on the remote if neither copy has extra work and no PR or worktree needs it.
   Never force deletion. Report skipped cleanup and the reason.

In Orca work the coordinator may also push task branches without asking, and records the branch, SHA, checks, decision, PR link
and cleanup in `.orca/progress.md`.

## Review before a PR

This applies to every chat, with or without autonomous work, and is a standing permission to start this one reviewer.

1. Review a significant change: code across components, a trust boundary, permissions, stored data, a script or
   configuration that can reach data or running services, a new screen or a changed path to finish a task.
   Skip documentation, UI copy, test-only and small fixes.
2. Use one Orca worker of the other provider, with the model from the [selection guide](models.md) at medium effort.
   Read-only, one revision, at most 8 findings with a place and a failing case, each marked high, medium or low.
3. For code give it the diff of the branch against `master` and what to look for.
4. For a screen give it the owner's words, the screen brief, the expected outcomes and the image paths, after the author's
   visual acceptance has passed. It judges the images before it reads the author's results: pass or fail for each line,
   and what this person will look for and not find. A failed line is fixed or waived by the owner.
   The lines for review, CI and delivery stay pending until their own step.
5. Check each serious finding yourself. Fix the confirmed high and medium ones, verify the fix with the affected
   tests, and record the reason for anything left open.
   After a confirmed high finding the same reviewer checks the fixes once more, before the PR. Give it only the findings, the
   diff of the fixes and the new revision. It says for each finding: fixed or not, and names new high problems in that diff.
   A finding that is still open after this second round goes to the owner. There is no third round unless the user asks.
6. Write the reviewer, the revision and the verdict of each round in the PR. A review that the owner asked for earlier counts if it covers
   the same work. If quota is at 30% or less, or no reviewer is available, skip it and say in the PR and in the merge question
   that only the author accepted the work. The owner's approval then waives this gate.

This is not a security scan: scans follow the [security policy](security.md).

## Parallel stacks

Each agent works in its own Git worktree with its own application and database.

1. Create a worktree with a task branch. Orca then runs `make wt-up` through `orca.yaml`; elsewhere run it yourself.
2. Open the printed address. The new database holds fictional data; `make seed` replaces it and prints a new password.
3. Use `make wt-stop` while the task waits and `make wt-up` to continue. At most two worktree stacks run at once.
4. After the merge run `make wt-down`, then remove the worktree.

`make wt-up copy=1` copies the running main database instead. It may hold real names, phones and plates, so use it only
on the owner's request and keep them out of prompts, screenshots and Git. A branch that lacks a migration of the main
database cannot use such a copy. Only migrations in the code travel back; data never does.
A first start that fails or is interrupted removes its database. Plain `make up`, `seed` or `migrate` in a worktree are
refused until `make wt-up` has written its `.env`.
Orca removes the stack only with `orca worktree rm --run-hooks` and a running Docker. Remove a leftover with
`docker compose -p <name> --profile '*' down --volumes`; `docker compose ls -a` lists the names.
Run `make wt-down` before moving a worktree: the stack is named after its path, and a new worktree there would take it over.
Host checks in a new worktree need `make install`.

## Saving and resuming

The coordinating chat owns four local files. Keep them private and short, without credentials or personal data:

- `.orca/current-task.md`: objective and acceptance criteria, or a link to the spec.
- `.orca/progress.md`: completed steps, changed paths and actual test results.
- `.orca/decisions.md`: decisions and reasons.
- `.orca/handoff.md`: owner, status, blockers and next action. Update it last.

Create missing files at the start. Give every entry a task ID and an update time.
Save the initial state, then update it after each stage and before a handover, pause or completion.
Mark a finished task as completed. Do not overwrite someone else's unfinished task.

Before resuming, compare the notes with the current branch, git status, git diff, the index and
untracked files. Make sure the previous worker no longer edits files. Check the quotas again.
Give the worker the objective, decisions, paths, check results and next step. For another worktree,
pass the summary explicitly and check that the changes are available there, because the local notes
are not in Git. After the worker replies, update the state and save the check results.

## Limits of the automation

These are instructions for a coordinator, not an independent switching service.
If the coordinator runs out of its own quota, it may be unable to hand work over or process
a worker's reply. Automatic recovery after that has not been tested. The rules do not guarantee
a reserve, completion or recovery after a quota reset. Do not promise that to the user.
