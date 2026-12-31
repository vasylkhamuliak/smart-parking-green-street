# Access and data model

Status: done
Date: 2026-12-30
Issues: #7–11

## Problem

Yards need private membership and independent layout revisions before residents can record parking.

## Behavior

1. Saving the editor creates an immutable geometry revision using the existing revision check. A write to a live parking session leaves the layout revision unchanged. A stale geometry save returns the current revision.
2. A parking session stays open on the layout revision where it was recorded, with its original position or space reference. After an edit it requires review against the current plan. Saving preserves the session’s original position, space reference and active status.
3. A local operator provisions the first account and assigns previously saved yards through an explicit database command. Authenticated users can create yards and become their administrators. Administrators can issue single-use invitations valid for 24 hours. A recipient signs in or creates a local account to join as a resident.
4. Accounts sign in with a local username and password. Sign-in rotates the opaque cookie and revokes any previous session in that browser. Sign-out revokes the session in the database. Sessions expire 60 days after their last use ([one-tap parking](one-tap-parking.md)). Authentication requests are rate limited and browser writes must come from the configured origin.
5. Members can read their yards and view their cars. Only administrators can edit a layout or issue invitations. Foreign and missing yard or car IDs produce the same response. Yard lists have bounded pages in stable ID order. Responses and structured logs carry a server-generated request ID.
6. The editor has sign-in, invitation and sign-out controls in both languages. Object picker rows show a small preview of the actual shape or the type being added, alongside the original label.

7. The public home page links to `/login`, `/register` and an interactive fictional yard at `/demo`. The public demo runs in the editor with local changes only. Signed-in users open their workspace at `/yards`.
8. The registration page asks for an invitation link and credentials. An invitation can also open this page directly, including links issued before the route existed. A person with an account can sign in and redeem the same invitation. An unauthenticated visit to a private yard opens login and returns to that yard after sign-in.

## Data and access

The server assigns new yard IDs and scopes creation retries by account and draft UUID. The migration preserves the current revision, timestamps, geometry and complete optional version 1 editor snapshot. The editor snapshot is a compatibility overlay for imported and authored vehicles. Live parking rows are separate from it and are never rewritten by an editor save. Cars and sessions are yard-scoped; composite foreign keys constrain the session's car and layout to its yard. An existing yard has no access until explicitly assigned. The API exposes no parking history or live session writes in this stage.

## Acceptance

- [x] Migration of fictional saved yards and concurrent layout and session writes checked with PostgreSQL
- [x] HTTP tests cover two-yard isolation, role checks, swapped objects, expired sessions, invitation reuse and cross-site requests
- [x] OpenAPI contract regenerated locally with a reproducibility check in CI
- [x] Public home, guest demo and separate bilingual access pages checked in the browser
- [x] `make check`, `make test-api` and `make test-e2e` pass

## Verification

The [API integration suite](../../apps/api/test/integration/api.test.ts) exercises migration, concurrent plan and session
writes, paging, session rotation and expiry, invitation redemption and yard isolation. The
[browser suite](../../e2e/access.spec.ts) exercises account creation, sign-in, sign-out and shape previews in both
languages at 390 and 1440 CSS pixels. It also verifies navigation between public pages and local edits in a guest demo.
The language suite checks control fit at 320 CSS pixels.

## Decisions

Local passwords with Node's scrypt and random server-side sessions keep repeat access independent of external accounts. Invitation-only passwordless access would require passing another secret on every return or retaining a long-lived bearer link. External identity providers require an account and network access. Invitation secrets travel in a URL fragment and are submitted in a JSON body. Public registration keeps the invitation requirement.

## Out of scope

Live occupancy actions, conflict geometry, freshness, notifications and external identity providers.

## Open questions

None.
