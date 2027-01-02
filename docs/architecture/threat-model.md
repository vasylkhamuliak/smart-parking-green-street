# Threat model

Reviewed: 2027-01-01, release R1 (one-tap parking). Update it at the end of every stage with new data, roles and entry points.

## What is protected

| Asset | Why it matters |
| --- | --- |
| Yard plans | A real plan shows entrances, fences and a real address |
| Yard scene and underlay photo | A top-down photo of a real yard shows its address, neighbours and parked cars |
| Address and point of a yard | They tell where the residents live. Members of the yard and the application administrator see them; they are not logged and not part of statistics |
| Cars and their positions | With license plates, contacts or history they would show when a resident is away |
| Parking history | Even counts can identify a resident in a small yard or at a single space |
| Correctness of the plan | A silent change could send a driver into a closed exit |
| The repository and the owner's accounts | A leaked secret or a malicious dependency reaches everything else |

The database holds plans, local accounts, yard memberships, cars and parking session records. A car may hold a license plate, which members of its yard see. An account may hold a phone number; the server sends it to the administrators of the yards of this person, and to another member only when the owner turned sharing on for that yard, and only with a fresh mark of the owner's car. Neither is logged. The real yard lives outside Git in `private-yard/`.

## Who could attack

- A web page open in the same browser as the application.
- The author of a JSON plan or scene that somebody imports, including an outside AI that wrote it.
- The author of a dependency, a base image or a GitHub Action.
- A user of another yard or a resident with fewer rights. From stage 09, anyone on the internet.
- Another device in the home network, only while `make phone-up` runs.

## Entry points and trust boundaries

```mermaid
graph LR
    file["JSON file"] --> browser
    browser["Browser"] -->|"1: HTTP"| web["Next.js"]
    phone["Phone in the home network"] -->|"6: HTTPS"| caddy["Caddy, only with phone-up"]
    caddy --> web
    web -->|"2: /api"| api["NestJS"]
    api -->|"3: SQL"| db[("PostgreSQL")]
    api -->|"5: anonymous intervals"| analytics["Private FastAPI"]
    github["Dependencies, images, Actions"] -->|"4: build"| web
    github --> api
```

1. This port is published only on `127.0.0.1`. The one exception is 6.
2. The API trusts nothing from the browser. It repeats every check, because the browser can be bypassed.
3. The database accepts connections only from the Compose network.
4. Versions are fixed in lock files. GitHub Actions are pinned to commits.
5. Analytics has no published port. NestJS checks the yard role and privacy threshold before sending opaque space tokens and time intervals. It sends no person, vehicle, mark or yard ID, label, plate or contact.

6. `make phone-up` publishes port 3443 on every network interface until `make phone-down`. It serves the development build. The API then accepts writes only from that HTTPS origin and uses a `Secure` cookie with the `__Host-` prefix.

The browser keeps the last place of each car and the last visited yard in `localStorage`, by account ID. They are untrusted suggestions: the server checks ownership, fit and overlap again. The demo keeps its data in memory only.

## Threats and answers

| Threat | Answer | Evidence |
| --- | --- | --- |
| A script in a yard name or an imported plan | React escapes text. A content security policy allows only our scripts | `e2e/security.spec.ts` |
| A harmful or huge yard scene | The API repeats the validator: known fields and materials only, counted objects, simple outlines, 256 KB. The scene is data and never markup | `scene.test.ts`, `api.test.ts` |
| A photo that carries location, hidden content or too much data | The browser redraws it, and the server keeps only the JPEG parts it knows, within byte and pixel limits | `jpeg.test.ts`, `api.test.ts` |
| Another user reads or replaces the scene or the photo | Only members of the yard read, only its administrator writes. Others get 404 | `api.test.ts` |
| An AI prompt that leaks the yard | The application calls no AI. The prompt holds geometry only, without names or cars, and the administrator decides whether to send it | `scene-prompt.ts` |
| Another site shows the application in a frame | `frame-ancestors 'none'` and `X-Frame-Options` | `e2e/security.spec.ts` |
| Another site sends a change through the browser | Writes require JSON and an explicitly allowed Origin. The session cookie is host-only and SameSite=Strict | `apps/api/test/integration/api.test.ts` |
| SQL in a name | Prisma sends parameters. The code builds no SQL text | `api.test.ts` |
| Unexpected fields, prototype keys, wrong geometry | Exact envelopes and one validator for both sides | `api.test.ts`, `packages/yard/test` |
| A huge or deeply nested request | A limit of 1 MB, and the validator does not recurse into unknown data | `api.test.ts` |
| Two people save at the same time | A conditional revision update and insertion of the next layout run atomically | `api.test.ts` |
| A resident swaps yard or car IDs | Membership and role guards authorize yard routes. Composite keys scope car reads and parking session relations | `api.test.ts` |
| A resident ends or moves a neighbour's car | Only the maker and a yard administrator change a fresh mark. Cars are read and removed by their owner | `api.test.ts` |
| Marks tell who is away or fill the map | Members see car labels only, no names, reporters or history. A member holds 3 fresh marks and 5 cars, a yard 200 marks | `api.test.ts` |
| A statistics route exposes another yard or a resident's history | Yard membership and administrator role guard every request. Five spaces and five distinct reporters are required before any summary is returned | `api.test.ts` |
| Analytics receives identifying data or becomes a public endpoint | The API maps space IDs to per-request tokens; a test inspects its outbound payload. Compose gives FastAPI no host port | `api.test.ts`, `compose.yaml` |
| Analytics is slow, broken or absent | NestJS aborts after 1500 ms and returns `unavailable`. Parking operations never call analytics | `api.test.ts` |
| A Python package has a known vulnerability | `uv.lock` fixes every transitive version; CI runs `pip-audit` and Python tests | `.github/workflows/ci.yml` |
| Two cars are marked on one place | Each change locks the yard row and checks the outlines in the same transaction | `api.test.ts` |
| Session fixation, replay after sign-out or guessed invitations | Opaque random tokens are stored as digests. Sign-in revokes the previous cookie session. Redemption claims one unexpired invite in a transaction. An administrator of the yard sees the links that still work, without their tokens, and revokes one in a single statement | `api.test.ts` |
| A long session outlives its use or its sign-out | It ends 59 to 60 days after the last use: a use renews it to 60 days, but only when a day has passed since the last renewal. The renewal is one conditional update, so it does not match an expired or deleted session | `api.test.ts` moves the expiry in the database instead of the clock, and races sign-out with renewals ten times |
| A damaged, huge or foreign value in the browser storage | Only finite coordinates and turns that the server accepts, and only a yard ID, are read. Anything else counts as none. The server refuses a bad place itself | `memory.test.ts`, `api.test.ts`, `e2e/parking.spec.ts`, `e2e/recent.spec.ts` |
| The demo changes real data | Its parking and editor work on a source in memory, and saving is off for a guest. No write request and no stored value, also for a signed-in visitor | `e2e/demo.spec.ts` |
| A tap in the 3D view parks somewhere unintended | A tap only chooses a target by the same rules as the plan. A button confirms, and the server checks the place | `tap3d.test.ts`, `e2e/scene.spec.ts` |
| A device in the home network uses the phone mode | Data still needs sign-in. Caddy answers 404 for the tools of the development server. The certificate fits one name, and the key of its authority is deleted | `api.test.ts` for origin and cookie, `phone-entry.docker.mjs` for Caddy and the certificate |
| The phone entry stays open after the work | `phone-down`, `down`, `wt-stop` and `wt-down` stop it, and it does not restart by itself. The last two miss it after the worktree was moved, see the gaps | `worktree.stack.test.mjs` |
| Anyone registers and creates yards | A new yard waits for an application administrator and cannot invite until approved. One account has at most 3 waiting yards, all accounts 100 | `api.test.ts` |
| The application administrator changes or deletes a yard of others | This is its job: it has the rights of the yard administrator everywhere, deletes a yard after a dialog that says what goes, and appoints or dismisses its administrators. The role comes only from the operator command. Parking and cars stay with members. A deletion is undone only from a backup | `api.test.ts`, `e2e/admin.spec.ts` |
| The application administrator changes or deletes an account, and so could take it over | Accepted: it may set a new password for a person who lost theirs, so it can enter any ordinary account. The password is generated, shown once, stored as a hash and never logged, and every session of the account ends, so the person notices. Another application administrator gets no new password, is not edited and not deleted. A deletion takes the phone and cars and unnames the history | `api.test.ts`, `e2e/admin.spec.ts` |
| A yard administrator collects the phone numbers of residents | Accepted by the owner, for a car that blocks others. Only administrators of a yard of this person, and application administrators, get the number, and the form says so before it is saved. Numbers saved before 2 January 2027 were entered under a stricter promise | `api.test.ts`, `e2e/cabinet.spec.ts` |
| Somebody at an open session takes over the account or deletes it | A new email, a new password and the deletion each need the current password, ten checks a minute for an account. A new password signs out the other devices. An application administrator does not delete the own account | `api.test.ts`, `e2e/cabinet.spec.ts` |
| A yard administrator removes another administrator, or a person leaves a yard and keeps access | Only a resident is removed in a yard. Leaving and removal delete the cars and end the marks, and the next request answers 404 | `api.test.ts`, `e2e/cabinet.spec.ts` |
| Searches for people in administration leak through addresses, logs or a shared computer | The text of a search is not in the address of the page. It stays in the storage of one tab until sign-out. The address holds only the random ID of the open record | `e2e/admin.spec.ts` |
| Sign-in sends the person to a foreign page | `next` is compared with a fixed list of pages of the application, and anything else is ignored | `return-path.test.ts` |
| A resident moves a neighbour's car | Only a yard or application administrator moves; the old and new place stay in the history | `api.test.ts` |
| The search lists private yards or their addresses | A yard is found only after its administrator turns the search on, the address after a second choice, the point never. Two characters at least, LIKE wildcards are escaped, pages of 20, 30 searches a minute for an account. A hidden yard takes no requests and answers 404 | `api.test.ts` |
| A stranger gets into a yard or floods its administrator | A request gives no access until the yard or an application administrator accepts it. An account has at most 5 waiting, and asks again a day after a refusal | `api.test.ts`, `e2e/access.spec.ts` |
| A page reads the location of the visitor | `Permissions-Policy` allows geolocation only to our origin, and the application asks only after a tap on “My location” | `e2e/access.spec.ts` |
| An ordinary account or yard administrator decides requests | Administration routes need the application role, which only the operator command grants. It gives the rights of a yard administrator in every yard, and deleting yards | `api.test.ts` |
| Registration fills the database | The shared authentication rate limit only | `api.test.ts` |
| Internal details in an error | One filter returns codes only. Logs have the error name, not the document | `api.test.ts` |
| A vulnerable dependency or image | `npm audit`, CodeQL and an image scan in CI, on every change and weekly | `.github/workflows/security.yml` |
| Real data in Git or a test | `private-yard/` is ignored by Git and Docker. Tests run only on a marked test stack | `.dockerignore`, `e2e/test-stack.ts` |
| Real data leaks through a database backup | Backups are outside the repository with owner-only permissions. Only row counts are printed | `scripts/database-backup.test.mjs` |

## Known gaps

| Gap | Why it is acceptable now | Closed in |
| --- | --- | --- |
| Open registration shows whether a username is taken, one sender can create accounts and fill the queue of waiting yards | Only the local computer reaches the application, or the home network during a phone test | 09 |
| Public deployment needs a shared abuse budget and retention policy for expired access records | The local API limits authentication attempts per process and enforces expiration on every lookup | 09 |
| No HTTPS outside the phone mode, and a default database password | The database is not published. A server needs its own secrets | 09 |
| The phone mode serves the development build to the whole home network, with its source and hot reload socket, and plain `make up` does not close it | The owner starts it for a short test in a trusted network. It is not for public or guest Wi-Fi | 09 |
| A worktree stack is named after the path of the worktree. After a move, `wt-stop` and `wt-down` miss the old stack, also an open phone entry, and a new worktree at the old path takes over its database and can remove it | Worktrees are not moved in our workflow. Run `make wt-down` before a move, or remove the old stack by its name, see the [workflow](../ai/workflow.md) | Not planned |
| A session in regular use has no final end, and there is no list of devices to sign out | The owner accepted a longer risk with a lost phone for fewer sign-ins | 09 |
| The last places stay in the browser after sign-out | They hold coordinates and IDs without names. Whoever shares the browser profile can read them | 09 |
| The base image has Debian packages with problems that Debian has not fixed | There is no newer package to install. CI reports them once a fix exists | Reviewed at every stage |

## Dependency decisions

- FastAPI 0.165.2 supports Starlette 1.11.2. The initial older Starlette resolution had seven known advisories; the updated lockfile passed the local `pip-audit` check. CI repeats the audit on the frozen production dependency export.
- `overrides` in the root `package.json` raise `effect` and `mysql2`, which the Prisma command line tool pins to versions with high
  findings. We never use MySQL or Effect schemas, so the findings did not apply, but a clean audit makes a new one visible.
  Remove the overrides after an update of Prisma that no longer needs them.
- `minimatch` of `@swc/cli` is raised for the same reason. It runs only during a build.
- Nest CLI's pinned `minimatch` 11.0.10 had the moderate
  [GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr) advisory (fixed upstream in 11.0.25).
  A scoped override selects 11.0.31, already used by our build tools, rather than accepting npm's suggested CLI downgrade.
  This is a development-tool dependency, not an HTTP request handler. Keep the override until the parent pins a fixed version.
- Nest CLI permits `@nestjs/schematics` 12.1.0, whose nested Angular devkit 22.3.0 requests optional `chokidar` 6 while the
  installed CLI uses 5. Pin schematics to 12.0.13, within the CLI's declared range and using Angular devkit 22.2.x.
  This fixes the observed invalid peer tree without forcing a major watcher upgrade. Recheck the pin on a CLI update.
- Prisma stays on version 7. Version 8 is a breaking change and needs its own task, not a security update.
- The production API image has neither the Prisma tool nor npm. Migrations run in the `dev` image.

## Existing scanner findings, stage 00.6

The owner replaced the unfinished full scan and model comparison with dependency checks and triage on 30 December 2026.
This is a bounded closeout, not evidence of complete repository coverage. No new discovery scan was run for it.

| Existing evidence | Assessment and action | Recheck |
| --- | --- | --- |
| npm: two moderate entries (`minimatch` and its parent Nest CLI) | One underlying advisory; scoped override above removes the vulnerable version | Each relevant lockfile change |
| Semgrep: ten mutable GitHub Action tag references | Valid supply-chain hardening opportunity, no evidence of a compromised action. Pin all three official actions to commits resolved from their existing v7 tags | Dependabot Action updates |
| Semgrep: four missing Dependabot cooldown entries | No current vulnerability established. [GitHub documents a default three-day cooldown](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference#cooldown) for version updates even without this key; security updates are exempt. Keep the monthly schedule | Next dependency-policy change |
| Semgrep: three parser notifications | Tool coverage gaps in existing shell/workflow syntax, not confirmed application defects. Preserve the caveat; do not change working code to satisfy the parser | If a later focused scan needs these changed files |
| Gitleaks: no findings in scanned ancestry | No reported secret to triage; this does not cover uncommitted files or all branches | Relevant secret-handling changes |
| Fallback report from the planted-error branch | Excluded from application findings: deliberately altered code, no completed blinded comparison | Only if the owner explicitly restarts the benchmark |

No confirmed critical or high finding is open in these supplied results. Unknown coverage remains unknown. Follow
[secure coding and focused checks](../ai/security.md) for future stages rather than scheduling another full scan.

**Keep the local stack on loopback, except for a short phone test in a trusted network. Public deployment needs HTTPS and its own secrets.**
