# Autonomous work through Orca

These rules apply when the user asks for an autonomous implementation through Orca.
Claude is the default coordinator. Use the installed orchestration skill and its current
reference. Involve Codex through Orca workers.

## Roles and order

1. Check the working directory, git status, AGENTS.md and the local skills.
   Work with the current uncommitted files. Create a worktree only when needed and make sure
   it has the required materials. Preserve other people's changes.
2. Run `make ai-status` before the start, every major stage and delegation. Quota is checked at stage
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
