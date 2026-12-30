# Architecture

```mermaid
graph LR
    web["apps/web<br/>Next.js editor"] -->|"HTTP /api"| api["apps/api<br/>NestJS"]
    api --> db[("PostgreSQL")]
    web --> yard["packages/yard<br/>model, geometry, validation"]
    api --> yard
    web --> shared["packages/shared<br/>HTTP contract"]
    api --> shared
```

- `apps/web` - Next.js editor. The browser only talks to this origin, and `/api` is forwarded.
- `apps/api` - NestJS API with Prisma and PostgreSQL.
- `packages/yard` - data model, geometry, editing operations, validation, draft import.
- `packages/shared` - HTTP contract.
- `e2e` - browser tests.
- `tools/lint` - ESLint with its own lock file, because it needs TypeScript 6. Everything else uses version 7.
- `preview` - the old read-only viewer, kept for diagnostics: `make preview-up`, http://localhost:3081.

## Decisions

| Decision | Summary |
| --- | --- |
| [0001](decisions/0001-shared-geometry-package.md) | One geometry package for the browser and the server |
| [0002](decisions/0002-yard-as-json.md) | Store a yard as JSONB documents |
| [0003](decisions/0003-optimistic-concurrency.md) | Detect conflicting saves with a revision |
| [0004](decisions/0004-isolated-test-stack.md) | Run database and browser tests in a separate stack |
| [0005](decisions/0005-language-as-client-state.md) | Keep the interface language in client state |
| [0006](decisions/0006-hosting.md) | Host the whole application on AWS and keep the domain where it is |
| [0007](decisions/0007-layout-revisions.md) | Preserve the layout where a parking session started |

The [threat model](threat-model.md) lists what is protected, the entry points and the known gaps.

## Coordinates

Coordinates and sizes are in metres. x grows to the right and y grows down.
Headings are degrees clockwise from up (negative y). A vehicle position is the
centre of the vehicle. Polygons do not repeat their first vertex.
Coordinates are limited to 1,000 km from the origin and vehicle sizes start at
1 cm, so that numeric tolerances stay meaningful.

The validator also runs alone:
`node packages/yard/src/cli.ts [--draft] [--optional] <file or directory>...`.
It exits with 1 on errors, 0 on success or warnings only, and 2 on wrong usage.
