# 0004: Run database and browser tests in a separate stack

Status: accepted

## Context

API and browser tests write and delete yards. The development database can hold a private plan of a real yard,
so a test must never reach it.

## Decision

`compose.test.yaml` defines a separate Compose project with its own database in memory. It reads no environment variables.
The Makefile passes the project name explicitly, because an exported `COMPOSE_PROJECT_NAME` would override the name in
the file. The test stack sets `SPGS_ENV=test`, and `/api/health` reports it. Integration tests, browser tests and the
screenshot script write data only after they see this marker. Playwright has no default address.

## Alternatives

- A second database in the development stack is faster to start, but one wrong variable is enough to reach real data.
- Mocking the database would not test the conditional update that conflict detection depends on.

## Consequences

- Tests build images, so the first run is slow.
- The same commands work locally and in CI.
- A manual run with a custom address stops before the first test, unless that stack carries the marker.
  Never set `SPGS_ENV=test` for a stack with data worth keeping.
