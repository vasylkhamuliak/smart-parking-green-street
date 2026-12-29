# Autonomous work through Orca

These rules apply when the user asks for an autonomous implementation through Orca.
Claude is the default coordinator. Use the installed orchestration skill and its current
reference. Involve Codex through Orca workers.

## Roles and order

1. Check the working directory, git status, AGENTS.md and the local skills.
   Work with the current uncommitted files. Create a worktree only when needed and make sure
   it has the required materials. Preserve other people's changes.
2. Run `make ai-status` before the start and before every major stage. Quota is checked at stage
   boundaries only. Nothing monitors it in the background or interrupts requests.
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
   From 40%, work normally. At 20-39%, save state after every small step.
   At 10-19%, hand the implementation to the other provider if it has at least 20%.
   Below 10%, use the rest only for saving state and coordination.
   If both are below 20%, pause. Wait for Orca's receipt when handing work over.
6. If the quota is unknown or the command fails, do not treat it as zero or unlimited.
   Retry once. Without reliable data, report a blocker. If neither provider has a reserve,
   save the state and report the reset time.
7. Run the relevant checks, go through the review findings and fix the confirmed problems.
   At the end of a stage, run the [security check](security.md).
   Report the result, the checks and specific remaining blockers.

## Branches and review

1. Start each independent change from a freshly fetched `origin/master`.
   Keep related small fixes together. If work depends on a pending change,
   wait for its merge or isolate the dependent diff for review.
2. Keep one reviewable outcome per branch. Check the diff against the intended
   base with `git diff --stat origin/master...HEAD`. Aim for fewer than ten files
   and a short diff. Split large work before opening a PR. Separate unrelated
   formatting and generated changes. Keep necessary tests with the implementation.
   If a larger change must stay together, explain why and agree on scope first.
3. After checks, show the branch, commit SHA, scope, file and line counts, risks
   and test results. Ask in chat whether to merge this revision into `master`
   or open a PR for review. Recommend a PR for changes spanning components,
   architecture, data formats or important user flows. Avoid a PR per minor fix.
4. Wait for the choice. If the user chooses review, open a focused PR with
   verification steps, share its link and leave it open. The user can merge it
   or explicitly authorize the coordinator to merge it later. If repository
   rules require a PR, explain that and follow them.
5. Before updating local or remote `master`, verify explicit merge approval
   for this branch and SHA, recheck the diff against the latest base and require
   passing relevant checks, including required CI. Ask again if the head or
   reviewed changes differ. Never treat an earlier stage plan, silence, a timer
   or successful checks as approval. Never schedule automatic merges.
6. After a merge, or on resume after a manual merge, fetch and verify inclusion
   in `origin/master` by ancestry or the merged PR and its exact head SHA.
   Fast-forward local `master` when safe. Delete only the task branch locally
   and on the remote after confirming neither copy has extra work and no
   dependent PR or active worktree needs it. Switch away only in a clean,
   idle worktree. Never force deletion. Report skipped cleanup and the reason.
7. Record the branch, SHA, checks, user decision, PR link if any, merge and
   cleanup status in `.orca/progress.md`. Put pending decisions in the handoff.

## Saving and resuming

The coordinator keeps four local files as described in [AGENTS.md](../../AGENTS.md).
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
