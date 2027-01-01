# Autonomous work through Orca

These rules apply when the user asks for an autonomous implementation through Orca.
Claude is the default coordinator. Use the installed orchestration skill and its current
reference. Involve Codex through Orca workers.

## Roles and order

1. Check the working directory, git status, AGENTS.md and the local skills.
   Work with the current uncommitted files. Create a worktree only when needed and make sure
   it has the required materials. Preserve other people's changes.
2. Run `make ai-status` before the start, every substantial step, scan and delegation, and after each completed step.
   During long work, check at least every 15 minutes between tool calls. Nothing monitors the quota in the background or interrupts requests.
   Check the short, weekly and any model-specific windows of both providers.
   The CLI reads the system accounts. If Orca uses another account, these numbers do not apply to it.
3. Claude implements the core code and fixes. Involve Codex for ideas when needed,
   frontend tasks and review of significant changes. Small edits need no separate review.
   Only one worker at a time changes files in the current directory, unless the user allows
   parallel workers that own different files. The coordinator does not edit
   a worker's files while it runs. Start a review after the changes are finished.
4. To save tokens, start with one worker and give it exact paths and completion criteria.
   Choose the model and effort by the [selection guide](models.md) and any explicit user
   instructions. Models of one provider may share a quota.
5. Use the smallest remaining percentage among the provider's relevant windows.
   Above 30%, work normally. At 21-30%, shrink the next step and prepare a checkpoint.
   At 20% or less, start no new implementation or scan; finish only the smallest safe checkpoint.
   Use the 15–20% reserve for saving state and coordination, not another stage. Recheck both providers and automatically
   hand work over through Orca if autonomous Orca work is already authorized and the other provider has more than 20%
   in every relevant window. Otherwise propose delegation and wait for the user's choice.
   If neither provider has more than 20%, pause. Verify Orca's delivery receipt; it does not prove the recipient has read the task.
6. If the quota is unknown or the command fails, do not treat it as zero or unlimited.
   Retry once. Without reliable data, report a blocker. If neither provider has a reserve,
   save the state and report the reset time.
7. Run the relevant checks, go through the review findings and fix the confirmed problems.
   At the end of a stage, follow the [security policy](security.md): prevention, relevant dependency audits and tests first.
   Separate model scans are optional and exceptional, cover only changed functionality and files, and require a fresh quota
   check with more than 30% in every relevant window and enough reserve to finish above 20%. Do not start a scan otherwise.
   Report the result, the checks and specific remaining blockers.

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

1. Review a significant change: code across components, a trust boundary, permissions, stored data, or a script or
   configuration that can reach data or running services. Skip documentation, UI copy, test-only and small fixes.
2. Use one Orca worker of the other provider, with the model from the [selection guide](models.md) at medium effort.
3. Keep it cheap: read-only, the diff of the branch against `master` at one revision, what to look for, at most
   8 findings with a file, a line and a failing case. One round.
4. Check each serious finding yourself. Fix the confirmed high and medium ones, verify the fix with the affected
   tests, and record the reason for anything left open. No second review unless the user asks.
5. Write the reviewer, the revision and the result in the PR. If quota is at 30% or less, or no reviewer is
   available, skip the review and say so there.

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
