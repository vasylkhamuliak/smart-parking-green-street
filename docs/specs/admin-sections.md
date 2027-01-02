# Administration sections

Status: replaced by the [administration desk](admin-desk.md)
Date: 2026-12-30

## Problem

Administration is one list without navigation. An administrator cannot see the state of requests at a glance or who
has an account.

## Behavior

1. Administration has a section row under the header: Overview (`/admin`), Requests (`/admin/requests`) and Users
   (`/admin/users`). The waiting count stands next to Requests.
2. Overview shows how many requests wait, are approved and are rejected, the number of accounts, and the first
   waiting requests with their decisions.
3. Users lists every account in pages: name, sign-in name and yard approval, and marks application administrators.
   It changes nothing. Decisions stay in Requests.
4. The pages outside a yard share one header: language, theme and either sign-in and registration or the account menu
   with Home, Yards, Administration and Sign out.

## Data and access

No schema change. Two new routes, for application administrators only, under the same guards as the requests:

- `GET /admin/summary` answers the four counts. Administrators are not counted as requests.
- `GET /admin/users?limit&after` answers accounts with the fields of `Account`, ordered by ID.

An application administrator now sees the name and email of **every** account, also of invited residents who never
sent a request. Passwords, sessions, memberships and yards are not part of the answer.

## Acceptance

- [x] API tests: both routes refused to guests and other accounts, counts, pages of users without secrets
- [x] Browser tests: sections, account menu, decisions from the overview, users list
- [x] `make check`, `make test-api` and `make test-e2e` pass

## Out of scope

Editing or deleting accounts, search, access to yards from administration.

## Open questions

None.
