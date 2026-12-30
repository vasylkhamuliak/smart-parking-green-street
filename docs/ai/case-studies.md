# Case studies

Real problems from development, how they were found and what changed. Add an entry only for something that happened.

## A lost response turned a successful save into a conflict

Stage: Parking Layout Editor, December 2026.

**First implementation.** The server created the yard ID, and each save carried a revision. All tests passed.

**How it was found.** The browser tests and an independent review of the editor both simulated a request that reaches
the server while its response is lost. Two failures appeared:

- Repeating the first save created a second yard.
- Repeating a later save reported that someone else had a newer version, although it was the user's own save.
  Choosing "load newer" then discarded everything edited since.

**Options.** An idempotency key needs storage and expiry on the server. Treating every identical document as success on the
server handles a plain retry, but not a retry after further edits.

**Change.** The client now chooses the yard ID, so a repeated create cannot make a duplicate. After a 409 the editor
reads the stored document. If it matches what was sent, the save succeeded. If it matches an earlier attempt with an unknown
result, the editor continues from that revision. Anything else is a real conflict, and the user decides.
Stage 01 keeps this retry behavior while allocating stored yard IDs on the server. The client UUID becomes a creation
key scoped to the account. A repeated create returns the account's stored ID, and the editor compares the documents
with that ID before retrying. See [save.ts](../../apps/web/src/editor/save.ts).

**Regression tests.** "A write succeeds but its response is lost" in [save.spec.ts](../../e2e/save.spec.ts) and the unit tests in
[save.test.ts](../../apps/web/test/save.test.ts).

**Lesson.** Tests written from the same specification as the code share its blind spots. Reviewers now get a list of
failures to provoke, not only the code to read.

## Test cleanup could remove development containers

Stage: Parking Layout Editor, December 2026.

**First implementation.** The test stack had its own project name inside `compose.test.yaml`.

**How it was found.** A reviewer from the other AI provider exported `COMPOSE_PROJECT_NAME` in a disposable copy of the
repository and ran the API tests. The variable took priority over the file. Compose replaced the development database container,
and the cleanup removed the other development containers. The data volume survived.

**Change.** The Makefile passes the project name with `-p`, which has the highest priority.
See [decision 0004](../architecture/decisions/0004-isolated-test-stack.md).

**Lesson.** Isolation has to be tested with a hostile environment, not only read in the configuration.

## A printed awake PID did not keep a long task awake

Stage: Security scan recovery, December 2026.

**What happened.** The owner reported that the laptop slept during work. A background `awake` command launched from
a short-lived shell printed a PID, but that process was no longer running when checked. A separate persistent Orca
terminal later had a live `awake` process and a macOS `caffeinate` sleep assertion.

**Change.** Orca work now checks for a live `awake` terminal in the current worktree, starts one there when absent,
verifies the sleep assertion, renews it before expiry and stops the task's process when work ends.

**Lesson.** Starting a background command is not evidence that it survived the shell or that sleep prevention is active.
