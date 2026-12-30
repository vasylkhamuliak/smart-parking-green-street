# Threat model

Reviewed: 2026-12-30, stage 00.6. Update it at the end of every stage with new data, roles and entry points.

## What is protected

| Asset | Why it matters |
| --- | --- |
| Yard plans | A real plan shows entrances, fences and a real address |
| Cars and their positions | With license plates, contacts or history they would show when a resident is away |
| Correctness of the plan | A silent change could send a driver into a closed exit |
| The repository and the owner's accounts | A leaked secret or a malicious dependency reaches everything else |

Today the database holds plans and cars without owners, plates or contacts. The real yard lives outside Git in `private-yard/`.

## Who could attack

- A web page open in the same browser as the application.
- The author of a JSON plan that somebody imports.
- The author of a dependency, a base image or a GitHub Action.
- From stage 01, a user of another yard or a resident with fewer rights. From stage 09, anyone on the internet.

## Entry points and trust boundaries

```mermaid
graph LR
    file["JSON file"] --> browser
    browser["Browser"] -->|"1: HTTP"| web["Next.js"]
    web -->|"2: /api"| api["NestJS"]
    api -->|"3: SQL"| db[("PostgreSQL")]
    github["Dependencies, images, Actions"] -->|"4: build"| web
    github --> api
```

1. Only this port is published, and only on `127.0.0.1`.
2. The API trusts nothing from the browser. It repeats every check, because the browser can be bypassed.
3. The database accepts connections only from the Compose network.
4. Versions are fixed in lock files. Actions from other authors are pinned to a commit.

## Threats and answers

| Threat | Answer | Evidence |
| --- | --- | --- |
| A script in a yard name or an imported plan | React escapes text. A content security policy allows only our scripts | `e2e/security.spec.ts` |
| Another site shows the application in a frame | `frame-ancestors 'none'` and `X-Frame-Options` | `e2e/security.spec.ts` |
| Another site sends a change through the browser | The API accepts only `application/json` and allows no other origin | `apps/api/test/integration/api.test.ts` |
| SQL in a name | Prisma sends parameters. The code builds no SQL text | `api.test.ts` |
| Unexpected fields, prototype keys, wrong geometry | Exact envelopes and one validator for both sides | `api.test.ts`, `packages/yard/test` |
| A huge or deeply nested request | A limit of 1 MB, and the validator does not recurse into unknown data | `api.test.ts` |
| Two people save at the same time | A revision check in one statement | `api.test.ts` |
| Internal details in an error | One filter returns codes only. Logs have the error name, not the document | `api.test.ts` |
| A vulnerable dependency or image | `npm audit`, CodeQL and an image scan in CI, on every change and weekly | `.github/workflows/security.yml` |
| Real data in Git or a test | `private-yard/` is ignored by Git and Docker. Tests run only on a marked test stack | `.dockerignore`, `e2e/test-stack.ts` |

## Known gaps

| Gap | Why it is acceptable now | Closed in |
| --- | --- | --- |
| No accounts: everyone who reaches the port may read and change every yard | The port is open only on this computer | 01 |
| A site that points its own domain at `127.0.0.1` could act as the application (DNS rebinding) | It needs a targeted attack on this computer. Sessions bound to the real host close it | 01 |
| No limit on the number of requests and yards | One local user | 01, 09 |
| No HTTPS, and a default database password | Nothing leaves the computer. A server needs its own secrets | 09 |
| The base image has Debian packages with problems that Debian has not fixed | There is no newer package to install. CI reports them once a fix exists | Reviewed at every stage |

## Dependency decisions

- `overrides` in the root `package.json` raise `effect` and `mysql2`, which the Prisma command line tool pins to versions with high
  findings. We never use MySQL or Effect schemas, so the findings did not apply, but a clean audit makes a new one visible.
  Remove the overrides after an update of Prisma that no longer needs them.
- `minimatch` of `@swc/cli` is raised for the same reason. It runs only during a build.
- Prisma stays on version 7. Version 8 is a breaking change and needs its own task, not a security update.
- The production API image has neither the Prisma tool nor npm. Migrations run in the `dev` image.

**Do not open the port to a network or a tunnel before stage 01 is complete.**
