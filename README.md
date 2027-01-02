# Smart Parking Green Street

[![CI](https://github.com/vasylkhamuliak/smart-parking-green-street/actions/workflows/ci.yml/badge.svg)](https://github.com/vasylkhamuliak/smart-parking-green-street/actions/workflows/ci.yml)

A map for shared yards where parking spaces belong to nobody. The goal is to let residents
see what is free, how fresh that information is, who is blocking them and how to drive out.

This is a personal learning project, built stage by stage with AI agents.
The interface is in Ukrainian and English. The code and documentation are in English.

<a href="docs/assets/demo.mp4">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/editor-dark.png">
    <img alt="The layout editor with a fictional yard: buildings, trees, parking zones, cars and side lengths" src="docs/assets/editor.png">
  </picture>
</a>

[Watch the video](docs/assets/demo.mp4) (one minute, with captions): drawing a yard, saving it, an explained mistake,
switching the language and the demo yard.

## Status

The residents' map works: who stands where, which spaces are free, and “I parked” in two taps.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/parking-dark.png">
  <img alt="The parking map of a fictional yard on a phone: free spaces, standing cars and the own car" src="docs/assets/parking.png" width="360">
</picture>

- virtual spaces computed from the allowed zones, and free placement with a heading;
- two cars can never be marked on one place, and a mark older than 12 hours is shown as unknown;
- neighbours see the car name its owner wrote, never a person or a history.

The Parking Layout Editor:

- draw any yard boundary, with exact coordinates and side lengths, a grid, undo and redo;
- add entrances, fences, barriers, obstacles, and allowed and forbidden parking zones;
- import a JSON plan, save it and continue later;
- invalid geometry is rejected by the same rules in the browser and on the server;
- simultaneous edits are detected instead of silently overwritten;
- the interface works in Ukrainian and English, and switching keeps unsaved edits;
- a light and a dark theme follow the system setting or the user's choice.

The yard can look like the real one, and an administrator sees how full it was:

- an imported description gives the plan and a 3D view the yard's surfaces, buildings, trees and lamps;
- a top-down photo can be laid under the plan and traced over;
- hourly statistics, computed in Python, keep unknown time apart from free time.

Planned: live updates and photo recognition. All of this is built and checked locally first. A server on AWS follows, and Telegram notifications come last.
Every stage applies [secure coding and focused checks](docs/ai/security.md); separate model scans are optional and limited to stage changes. See the [roadmap](docs/roadmap.html), which opens
in a browser from a local clone in Ukrainian or English, the [milestones](https://github.com/vasylkhamuliak/smart-parking-green-street/milestones) and the [idea and decisions](docs/ideas/parking-map.md).

**Stack:** TypeScript, Next.js, React, Three.js, NestJS, Prisma, Knex, PostgreSQL, Python, FastAPI, Pandas,
Docker Compose, Playwright.

## Engineering highlights

- **One set of geometry rules.** The browser explains a mistake while you draw, and the server rejects the same
  mistake on save. Both use [packages/yard](packages/yard/src/validate.ts).
- **No silent overwrites.** Of two simultaneous saves exactly one wins, in
  [one conditional update](apps/api/src/yards.service.ts). The other user chooses what to do.
- **Recovery from a lost response.** If the server saved a yard but the reply never arrived, the editor
  [recognises its own write](apps/web/src/editor/save.ts) instead of reporting a false conflict.
- **Tests against real parts.** API tests use PostgreSQL, and browser tests run production builds in a
  [separate stack](docs/architecture/decisions/0004-isolated-test-stack.md) that cannot touch development data.

## Architecture

```mermaid
graph LR
    web["Next.js editor"] -->|HTTP| api["NestJS API"]
    api --> db[("PostgreSQL")]
    web --> yard["Shared geometry and validation"]
    api --> yard
```

The [architecture notes](docs/architecture/README.md) describe the modules, the coordinate system and
the reasons behind the main decisions.

## Working with AI

The owner sets the goals, makes product and design decisions and accepts the result.
Claude Code and Codex write most of the code, and it has to pass the same checks as any other code.

`AGENTS.md` holds the shared project rules. Claude Code also reads `CLAUDE.md`, which imports those rules.

| Step | What a new chat does |
| --- | --- |
| Start | Check Git status and `make ai-status`. Keep the Mac awake. Preserve local changes and private data. Size the task: small, standard or large. |
| Find and plan | Use CodeGraph before code searches and apply the relevant [task skills](.claude/skills). A new screen, route, table, permission or save format gets a spec first. It says who uses the screen, for what, and what is left out. |
| Build | Work in the real app on a task branch. A new visual direction starts with two or three options for the owner to choose from. |
| Verify | Pass the [gates](docs/ai/workflow.md#gates) of the task size. Run the affected tests while working and the whole suite once per stage. The author looks at every changed screen. Before a PR with a significant change, a model of the other provider [reviews](docs/ai/workflow.md#review-before-a-pr) the code and the screens, and checks the fixes of serious findings once more. A large stage also runs the tests on emulated phones. Model security scans are not routine. |
| Parallel work | Each worktree runs its own application and database: [parallel stacks](docs/ai/workflow.md#parallel-stacks). |
| Finish | Work without evidence is not done, unless the owner waives a check. Report the result and what was left out. Merging into `master` needs the owner's approval. |

Quotas are checked at the start, before a worker, a scan or a large stage, and about once an hour. At 30% remaining the scope shrinks; at 20% or less the
chat saves a safe checkpoint and pauses.

[Orca](https://orca.dev), a desktop app that runs several coding agents side by side, is used on request. A
coordinating agent turns the goal into acceptance criteria and shared contracts, then gives workers separate files.
In the editor stage independent reviews found failures that the first tests had missed. The
[case studies](docs/ai/case-studies.md) describe two of them.

| Model | Used for |
| --- | --- |
| Claude Opus 5.6 | Coordination, shared contracts, architecture trade-offs |
| Claude Sonnet 5.6 | Backend, database, tests, debugging |
| Claude Haiku 5.5 | Small documentation edits and synthetic test data |
| GPT-6 Sol (Codex) | Ideas, React, CSS, accessibility |
| GPT-6.3 Astra (Codex) | Geometry, complex frontend work, independent review |

Models are switched for three reasons: the difficulty of the task, a second opinion from a model that did not write
the code, and the remaining subscription limits, which `make ai-status` shows.

More: [shared rules](AGENTS.md) · [workflow](docs/ai/workflow.md) · [prompts for the owner](docs/ai/prompts.md) ·
[improvement plan](docs/ai/improvement-plan.md) · [model selection](docs/ai/models.md) ·
[security checks](docs/ai/security.md) · [task skills](.claude/skills)

## Start

Docker Desktop is the only requirement.

```sh
make up
```

Open http://localhost:3080 and choose **Open the demo** (**Відкрити демо**) to see the parking screen of a fictional yard. The demo and its editor
stay in the browser: nothing is saved, and a reload starts over. The first start builds images and takes a few minutes.
http://localhost:3080/api/health answers `ok` when the API reaches the database.
No `.env` file is needed; copy `.env.example` to `.env` to change the port or the
local database credentials.

| Command | Purpose |
| --- | --- |
| `make up` | Build and start web, API and PostgreSQL, apply migrations |
| `make down` | Stop everything. Saved yards stay in the `db-data` volume |
| `make restart`, `make logs` | Restart the services, follow their logs |
| `make migrate` | Apply database migrations by hand |
| `make migration name=add_color_to_cars` | Create a migration with `up` and `down` in `apps/api/migrations` |
| `make migrate-status`, `make migrate-rollback` | List migrations, undo the last batch |

Source changes in `apps/web/src`, `apps/api/src` and `packages` reload automatically.
### Local accounts

Run `make up`, then create the first application administrator. It asks for a password of at least 10 characters.

```bash
make app-admin NAME=<username>
```

For an account that exists, leave the password empty: the account is promoted and keeps its password.

`make seed` fills the running local application with fictional accounts, four yards (one waiting for review, one declined), cars and a month
of parking history, and prints their shared password (set it with `PASSWORD=`). Running it again replaces only the
seeded data.

Anyone who reaches the local application can register at `/register` with a name, an email and a password.
The email is not verified. Any account can create a yard, with an optional
address and location. It waits until an application administrator approves it; that administrator has the
rights of a yard administrator in every yard. The administration has three sections. **To review** holds waiting yards, and
a decision there can be taken back. **All yards** searches and filters the yards, appoints their administrators and deletes
a yard. **People** changes a name or email, makes a new password and deletes an account. A yard administrator opens **Manage the yard** from the map or the account menu. It holds the
people and their requests, one-time invitation links that work for 24 hours, the address with the search by name, and statistics.
A signed-in person finds a yard at `/yards/find` and asks to join; the map tells its administrator.

Every person has **My yards**, **My cars** and **Profile** in the account menu: leave a yard, keep cars and a phone number,
change the name, email or password, and delete the account. The application itself opens at the map, `/open`.

To assign yards saved before accounts existed, pipe a password to the provisioning command and list their UUIDs:

```bash
bash -c 'read -rsp "Password: " password; printf "\n" >&2; printf "%s" "$password" |
  docker compose exec -T api node dist/src/members/provision.js yard-admin <yard-uuid>'
```

See the [access spec](docs/specs/stage-01-access.md), the [yard requests spec](docs/specs/yard-requests.md),
the [registration form spec](docs/specs/registration-form.md),
the [administration spec](docs/specs/admin-desk.md), the [cabinet spec](docs/specs/cabinet.md) and the
[OpenAPI contract](docs/openapi.json).

Run `make up` again after changing dependencies or configuration files, also after a pull that changes them.
Otherwise the running container lacks the new packages and shows `Module not found`.

### Backups

| Command | Purpose |
| --- | --- |
| `make db-backup` | Save the running database to a new file and check that it restores |
| `make db-verify` | Check the latest backup again, or another one with `file=<backup>` |
| `make db-restore file=<backup> confirm=spgs` | Replace the working database. The current data is backed up first |

The check restores into a throwaway database and prints only the number of rows in each table. In a worktree, `confirm`
is the name of its own stack.

A restore runs the SQL of the backup as the database administrator. It therefore takes only files from the folder of the
project: never put a file there that `make db-backup` did not write for you.

Backups are in `~/spgs-backups/<project>/`, outside the repository, readable only by you. They are not encrypted and may hold
real names, phones and plates: do not send them or put them in a shared folder. They share a disk with the database, so
keep another copy on an encrypted external disk. Old files are never removed automatically. See the
[backup spec](docs/specs/database-backup.md).

### On a phone

A phone needs HTTPS. `make phone-up` (macOS) serves the application at `https://<computer name>.local:3443` to the home
network. The first time:

1. Send `.phone/ca.crt` to the iPhone with AirDrop and install the profile in Settings.
2. Turn it on in Settings → General → About → Certificate Trust Settings.
3. Open the printed address in Safari on the same Wi-Fi.

Until `make phone-down`, other devices in the network can reach the sign-in page, and `localhost` refuses changes. Use
only a network you trust. The certificate works for this one name, and the key that signed it is not kept. Remove the
profile from the phone when the tests are over.

## Checks

These need Node 26 and `make install`, except the Docker ones.

| Command | Purpose |
| --- | --- |
| `make check` | Types, linter, formatting, unit tests and fixture validation |
| `make lint`, `make format` | Run ESLint, format the code with Prettier |
| `make test`, `make typecheck`, `make validate-yard` | The same steps separately |
| `make test-all` | API and browser tests at the same time |
| `make test-api` | API integration tests with a throwaway database, in Docker |
| `make test-e2e` | The HTTPS entry for a phone, then browser tests against a throwaway stack on a free port; parallel runs share nothing. Run `npx playwright install chromium` once. CI skips the repeat in English on pull requests |
| `make screenshot`, `make video` | Update the screenshots and the video above with fictional yards from the test stack |
| `make codegraph`, `make reindex` | Sync or fully rebuild the local code index in `.codegraph/` |
| `make docker-check` | Types, unit and integration tests in containers |
| `make validate-pilot` | Validate the local private draft, if present |

Tests use their own Compose project. They write data only to a stack that reports itself as a test environment.

`make test-phones` repeats the phone tests with an iPhone profile in WebKit and a Pixel profile in Chromium, after one
`npx playwright install webkit chromium`. This is an emulation: it does not check Safari itself, its bars, the keyboard
of the phone or a real finger.

## Privacy

The application listens on 127.0.0.1 only. Real yard
plans belong in `private-yard/`, which is ignored by Git and by Docker builds. Import
them through the editor: they are stored only in the local database.

## License

[MIT](LICENSE). Bundled skills and design references keep their own licenses, see [third-party materials](THIRD_PARTY.md).
