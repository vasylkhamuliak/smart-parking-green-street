# Smart Parking Green Street

A map for shared yards where parking spaces belong to nobody. The goal is to let residents
see what is free, how fresh that information is, who is blocking them and how to drive out.

This is a personal learning project, built stage by stage with AI agents.
The interface is in Ukrainian. The code and documentation are in English.

## Status

The first module, the Parking Layout Editor, works:

- draw any yard boundary, with exact coordinates and side lengths, a grid, undo and redo;
- add entrances, fences, barriers, obstacles, and allowed and forbidden parking zones;
- import a JSON plan, save it and continue later;
- invalid geometry is rejected by the same rules in the browser and on the server;
- simultaneous edits are detected instead of silently overwritten.

Accounts, the residents' map with parking sessions, statistics in Python, Telegram notifications,
a 3D view and photo recognition are planned. See the [roadmap](docs/roadmap.html), which opens
in a browser from a local clone, and the [idea and decisions](docs/ideas/parking-map.md).

**Stack:** TypeScript, Next.js, React, NestJS, Prisma, PostgreSQL, Docker Compose, Playwright.

## Start

Docker Desktop is the only requirement.

```sh
make up
```

Open http://localhost:3080. The first start builds images and takes a few minutes.
No `.env` file is needed; copy `.env.example` to `.env` to change the port or the
local database credentials.

| Command | Purpose |
| --- | --- |
| `make up` | Build and start web, API and PostgreSQL, apply migrations |
| `make down` | Stop everything. Saved yards stay in the `db-data` volume |
| `make restart`, `make logs` | Restart the services, follow their logs |
| `make migrate` | Apply database migrations by hand |

Source changes in `apps/web/src`, `apps/api/src` and `packages` reload automatically.
Run `make up` again after changing dependencies or configuration files.

## Checks

These need Node 26 and `make install`, except the Docker ones.

| Command | Purpose |
| --- | --- |
| `make check` | Types, unit tests and fixture validation |
| `make test`, `make typecheck`, `make validate-yard` | The same steps separately |
| `make test-api` | API integration tests with a throwaway database, in Docker |
| `make test-e2e` | Browser tests against a throwaway stack on port 3090. Run `npx playwright install chromium` once |
| `make codegraph`, `make reindex` | Sync or fully rebuild the local code index in `.codegraph/` |
| `make docker-check` | Types, unit and integration tests in containers |
| `make validate-pilot` | Validate the local private draft, if present |

Tests use their own Compose project and never reach the development database.

## Layout

- `apps/web` - Next.js editor. The browser only talks to this origin; `/api` is forwarded.
- `apps/api` - NestJS API with Prisma and PostgreSQL
- `packages/yard` - data model, geometry, editing operations, validation, draft import.
  The web app and the API both use it, so rules exist once.
- `packages/shared` - HTTP contract
- `e2e` - browser tests
- `preview` - the old read-only viewer, kept for diagnostics: `make preview-up`, http://localhost:3081

A yard is stored as two JSON columns, the layout and the parking snapshot, so
geometry does not depend on occupancy. Each save carries the revision it started
from. If someone saved in between, the API answers 409 and the editor asks what to do.

## Working with AI

The owner sets the goals, makes product and design decisions and accepts the result.
Claude Code and Codex write most of the code. Agents work from the same written rules, and
their output has to pass the same checks as any other code.

- [AGENTS.md](AGENTS.md) holds the shared rules: scope, privacy, checks and handovers.
- [.claude/skills](.claude/skills) holds instructions loaded only when a task needs them, such as specs,
  API tests, edge cases, interface design and browser checks. Codex reads the same files through `.agents/skills`.
- CodeGraph indexes the code locally, so an agent finds symbols and callers without reading whole files.
- Real yard plans are kept out of Git, and prompts, tests and examples use fictional ones.

### Orca

[Orca](https://orca.dev) is a desktop app that runs several coding agents side by side. Larger stages follow
the [workflow](docs/orca-workflow.md):

1. The owner describes the stage. A coordinating agent turns it into acceptance criteria and small tasks.
2. The coordinator defines shared contracts first, then starts workers. Each one gets exact paths and
   completion criteria. Parallel workers never own the same files.
3. Independent agents review significant changes, preferably with a model from the other provider.
4. The coordinator fixes or delegates confirmed findings, then runs the type, unit, API and browser checks.
5. Progress and decisions are saved in local notes, so another agent can continue after a pause.

In the editor stage Claude coordinated the work and built the API and browser tests, and Codex built the editor.
The reviews found problems that the first round of tests had missed, and they were fixed before the final checks.

### Choosing and switching models

| Model | Used for |
| --- | --- |
| Claude Sonnet 5.6 | Default choice: coordination, backend, database, tests, integration, debugging |
| Claude Opus 5.6 | Unresolved architecture trade-offs and critical algorithms |
| Claude Haiku 5.5 | Small documentation edits and synthetic test data |
| GPT-6 Sol (Codex) | Ideas, alternative approaches, React, CSS, accessibility |
| GPT-6.3 Astra (Codex) | Geometry, Three.js, complex frontend work, independent review |

These are defaults, and the owner can choose another model for a stage. There are three reasons to switch:

- **Difficulty.** Routine work goes to a cheaper model. A stronger one is used for a specific hard problem.
- **Independent view.** A different model reviews the code, because an author tends to miss its own mistakes.
- **Limits.** `make ai-status` shows the remaining subscription quota before each stage. When one provider runs
  low, state is saved and work moves to the other. This is a rule for the coordinator, not an automatic service.

The full rules, with effort levels and fallbacks, are in the [model selection guide](docs/orca-models.md).

## Coordinates

Coordinates and sizes are in metres. x grows to the right and y grows down.
Headings are degrees clockwise from up (negative y). A vehicle position is the
centre of the vehicle. Polygons do not repeat their first vertex.
Coordinates are limited to 1,000 km from the origin and vehicle sizes start at
1 cm, so that numeric tolerances stay meaningful.

The validator also runs alone:
`node packages/yard/src/cli.ts [--draft] [--optional] <file or directory>...`.
It exits with 1 on errors, 0 on success or warnings only, and 2 on wrong usage.

## Privacy

There are no accounts yet, so the application listens on 127.0.0.1 only. Real yard
plans belong in `private-yard/`, which is ignored by Git and by Docker builds. Import
them through the editor: they are stored only in the local database.
