# Parallel development stacks

Status: in progress
Date: 2027-01-01

## Problem

"Each new agent gets a copy of the database and the project in Docker on a new port, like a new site. When the work is
done, that stack is stopped."

## Behavior

1. `make wt-up` in a Git worktree starts its own stack: own project name, port, database volume and session cookie.
   The values are stored in `.env` and reused. It refuses to run in the main checkout.
2. A new database gets fictional data. With `copy=1` it gets a copy of the running main database instead. Copying into
   an existing database is refused. A first start that fails or is interrupted leaves no database; one that was killed
   is replaced by the next run. In a worktree without its own stack the Make targets of the main stack are refused.
3. At most two worktree stacks run at once. A third is refused unless `force=1`. Starts wait for each other.
4. `make wt-stop` stops the stack and keeps its database. `make wt-down` removes its containers, database and images.
   Neither can reach the main stack, whatever `.env` says. The name comes from the path, so a moved worktree loses its
   stack: run `make wt-down` before a move.
5. Orca runs `wt-up` for a new worktree and `wt-down` before it removes one.

## Data and access

No schema change. A copy contains whatever the main database holds, possibly real people and cars, so it is never the
default. The copy goes from one local container to the other and is not written to a file. The cookie suffix comes only
from the environment of the API and is empty for the main and test stacks.

## Acceptance

- [x] Port, name and `.env` rules: `scripts/worktree.test.mjs`
- [x] Failed and refused starts, flags, guarded targets, error messages: `scripts/worktree.stack.test.mjs`
- [x] Two stacks side by side: manual run of lines 1-4, sign-in in one keeps the other signed in
- [ ] Orca runs both hooks: manual check after the merge
- [x] `make check` passes

## Out of scope

Remote hosting, a shared database server, moving data from a copy back to the main database.

## Decisions

- One PostgreSQL container per stack: about 50 MB, and no shared state between branches.
- The cookie name gets the port as a suffix, because browsers do not separate cookies by port.

## Open questions

