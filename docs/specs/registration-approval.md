# Registration and application approval

Status: superseded by [yard requests](yard-requests.md): accounts need no approval, each yard is reviewed
Date: 2026-12-30

## Problem

A person cannot register without an invitation to a particular yard, and every account can create yards.
Registration must be open, and creating yards must need the explicit approval of an application administrator.

## Roles

Application and yard roles are separate. A guest can open the home page, the demo, sign-in and registration.
An approved account can create yards. Access to an existing yard comes only from membership. An application
administrator decides access requests and has no access to other people's yards. A yard administrator still
manages only that yard.

## Behavior

1. `/register` without an invitation asks for a username and password. It creates an account whose request is
   pending and signs it in. With an invitation the page joins the yard as before and requests nothing.
2. A pending account without a yard sees that its request is waiting. It can sign out, open the home page and the demo.
3. An account invited as a resident can send a request later from its workspace.
4. A rejected account sees the decision and cannot send another request. An administrator can still approve it.
5. A pending, rejected or new account keeps its memberships. Its workspace offers no way to create or import a yard,
   and the server answers `403 approval_required` to yard creation.
6. `/admin` lists requests by status in pages. An application administrator approves or rejects a pending request,
   approves a rejected one and withdraws an approval. Withdrawing keeps the yards the account already has.
7. A guest on `/admin` is sent to sign-in. Other accounts see that the page is not available to them, and the server
   answers `403` to every administration request.
8. A signed-in person can open the home page. It offers their yards, and administration to application administrators.
9. A local operator makes the first application administrator with `make app-admin NAME=<username>`, which creates
   the account or promotes an existing one. No HTTP route grants this role.
10. Registration with a taken username answers `account_conflict`. Registration shares the sign-in rate limit.
    When 100 requests are pending, new requests answer `429`.

## Data and access

`users` gains the application administrator flag, the approval state (`NONE`, `PENDING`, `APPROVED`, `REJECTED`),
the request and decision times and the deciding account. The session answer carries the state and the flag.

The migration approves accounts that administer or created a yard, so they keep what they could do. Invited
residents and accounts without a yard become `NONE` and can send a request. Yards, memberships, invitations and
sessions are unchanged. Accounts made by the operator command are approved.

## Acceptance

- [x] API tests: guest, unapproved and approved creation; administration refused to others; two-yard isolation,
      also from an application administrator; migration of existing accounts; pending limit
- [x] Browser tests: registration, waiting state, decision and the home page in both languages
- [x] The administration page in both languages and themes: `e2e/access.spec.ts`
- [x] `make check`, `make test-api` and `make test-e2e` pass

`make app-admin` itself has no automated test; the provisioning script it runs does.

## Out of scope

Contacts, mail or notifications, password reset, account deletion, more than one level of application role.

## Decisions

- The owner chose a list with status tabs for `/admin`; the waiting tab shows how many requests wait.
- Approval is a state on the account, not a separate request table: one account has one request and no history.
- Residents are not approved by the migration, because nobody approved them explicitly.
- Open registration shows whether a username is taken. The rate limit bounds guessing.

## Open questions

None.
