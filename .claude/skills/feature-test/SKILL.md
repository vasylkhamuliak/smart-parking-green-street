---
name: feature-test
description: User-journey integration tests for the NestJS API over real HTTP and PostgreSQL. Use when a controller, service, request envelope, Prisma schema or a file in apps/api/test is changed, or when the user asks about API tests or coverage. Skip cosmetic changes, pure geometry and browser flows, which use playwright-check.
---

# API feature tests

New or changed endpoint behavior gets a test that follows the user's path through HTTP.
Do not mock project code. Extend existing coverage instead of duplicating it.

## Where tests belong

| Behavior | Location | Command |
| --- | --- | --- |
| Routes, database, conflicts | `apps/api/test/integration` | `make test-api` |
| Request parsing, errors | `apps/api/test/unit` | `npm test -w @spgs/api` |
| Geometry and validation rules | `packages/yard/test` | `make test` |
| Browser flows | `e2e/` | `make test-e2e`, see [playwright-check](../playwright-check/SKILL.md) |

Tests use `node:test` and `node:assert/strict`. Integration tests start the built API and empty their database,
so run them only through `make test-api`. Its disposable stack is separate from the development database.
Reuse the helpers in `apps/api/test/integration/api.test.ts` (`fixture`, `call`, `create`, `assertError`).

## Checks

Choose those that the route contract needs:

1. **Happy path:** status, response body, and the state returned by a following GET.
2. **Validation:** each rule returns the right status and error code, and stored data is unchanged.
3. **Conflict:** a stale revision is rejected and the newer version survives.
4. **Missing or malformed id:** a clear 404 or 400, never a 500.
5. **Errors:** no stack trace, SQL or database details in the response.
6. **Access, once accounts exist:** test allowed and forbidden roles, and that one user cannot read or change another's data.

## Rules

- Assert the contract: URL, status, body and stored result. Do not assert private methods.
- Use the fictional fixtures in `packages/yard/fixtures`. Never use `private-yard/`.
- Keep tests independent of order and avoid fixed delays.
- When a test finds a real bug, fix the code. Never weaken the assertion to pass.
- While working, run the affected tests. Run the full set at the end of the stage.
- Report changed files, actual results and uncovered cases. For missed cases use [test-edge-cases](../test-edge-cases/SKILL.md).
