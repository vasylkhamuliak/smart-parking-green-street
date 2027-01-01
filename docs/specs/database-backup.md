# Backup of the local database

Status: done
Date: 2027-01-01

## Problem

"Back up the local database and check that the copy restores, before real data goes in."

## Behavior

1. `make db-backup` saves the running local database to a new file and restores that file into a throwaway database.
   It prints the number of rows in each table and the path, never a row.
2. The file gets its final name only after it restored. A failed or interrupted backup removes its unfinished file. The
   unfinished file of a killed run has another ending, is never chosen, and is removed by the next backup.
3. `make db-verify` repeats the check for the latest backup of this stack, or for `file=`. It fails for a file that is
   damaged, empty, without applied migrations or without the application tables. It never connects to the working database.
4. `make db-restore file=<backup> confirm=<project>` replaces the working database. Without the exact project name it
   changes nothing. It takes only a finished backup from the folder of the project, copies it, checks the copy and
   restores that same copy. It stops the API, backs up the current data, replaces the database and starts the API, which
   applies newer migrations.
5. When a step before the replacement fails, the working database keeps its data and the API starts again. When the API
   does not start with the restored data, the command fails and names the backup of the data from before.
6. In a worktree without its own stack the targets and the script itself refuse to run.
7. A project folder that is a link is refused. The values of `file=` and `confirm=` are never run as commands.

## Data and access

No schema change. Backups are in `~/spgs-backups/<project>/`, and only the owner of the computer account can read them.
They hold everything in the database: names, phones, plates, photos and password hashes. They are not encrypted.
Errors of PostgreSQL are hidden, because they can quote rows.

A backup is trusted like a program: a restore runs its SQL as the database administrator. Restore only files that
`make db-backup` wrote, and never put a file from someone else into the folder. `make db-verify` accepts any path,
because its container has no network and no access to the working database.

## Acceptance

- [x] Lines 1-7, permissions and hidden rows, with a fake Docker: `scripts/database-backup.test.mjs`
- [x] Lines 6 and 7 through Make: `scripts/worktree.stack.test.mjs`
- [x] Manual run with fictional data in a worktree stack: the data after a restore equals the data before the backup;
  truncated, changed and empty files are refused; a restore blocked by another client changes nothing
- [x] `make check` passes

## Out of scope

A schedule, encryption, copies on another disk or server (stage 09), and automatic removal of old backups.

## Decisions

- Outside the repository: `git clean`, a removed worktree and a Docker build cannot reach the files.
- The check uses a separate container without a network and with its files in memory. It proves that the file is enough
  on its own, and real data disappears with the container.
- A restore fills a second database and then swaps the names in one transaction. Tables that are newer than the backup do
  not stay behind, and a failure leaves the working database as it was.
- The second database and the replaced one have a name of their own in each run, and only they are dropped. A restore that
  was killed can leave a `<database>_restoring_<number>`, which is removed by hand.
- After a failed start of the API the restored data stays, and the saved data can be restored with the same command,
  followed by `make up`.

## Open questions

None.
