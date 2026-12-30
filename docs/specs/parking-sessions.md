# 2D map and parking sessions

Status: draft
Date: 2026-12-30

## Problem

A resident cannot see what is free or say where their car stands. The layout and the session table exist, but nothing
writes a session.

## Behavior

1. `/yards/:id` opens the 2D map for every member. A yard administrator opens the editor from it
   (`/yards/:id/edit`).
2. The map shows the current layout and virtual spaces of 2.5 × 5.0 m, computed from the allowed zones. A switch hides
   these dash-dotted markings. A space is free, taken or unknown, each with its own shape and color in both themes.
3. "I parked" puts a car on a space with one tap, or anywhere inside the boundary with its heading. A person chooses one
   of their cars, or marks an unknown car without details.
4. "I left" ends a mark. "Still here" confirms it.
5. Every mark shows its age. Twelve hours after the last confirmation it becomes unknown.
6. A mark that overlaps a fresh one is refused with `space_taken`. One that overlaps a building or leaves the boundary is
   refused. A mark over an unknown one ends the unknown one.
7. A car has one active mark. Parking it again moves it. Repeating a request with the same mark ID changes nothing.
8. After a layout change, a mark that no longer fits the current plan is shown as unknown.
9. The map reloads after an action, when the page gets focus and once a minute. Live events come in stage 04.

## Data and access

`cars` gains the owner. `parking_sessions` gains the reporting account and the time of the last confirmation. The server
checks overlaps in one transaction that locks the yard row. Geometry and expiry rules live in `packages/yard`.

Proposed, see the open questions:

- A member sees every mark with its car label, and which marks are their own. No answer holds history or who reported.
- The person who made a mark and a yard administrator can end or confirm it. Anyone can end an unknown mark.
- A person adds and removes only their own cars. A member can have at most 3 active marks, and a yard 200.

## Acceptance

- [ ] Two simultaneous attempts to park in the same place give one mark and one conflict
- [ ] The 12 hour threshold is tested with a fake clock
- [ ] API tests: two yards, another person's mark and car, repeated requests, limits
- [ ] Browser tests: park, leave, unknown car, expiry, both languages and themes, phone width
- [ ] `make check`, `make test-api` and `make test-e2e` pass

## Out of scope

Blocked cars and notices, departure times, live updates, history, photos, manual rows of spaces (stage 05).

## Open questions

1. What do neighbours see on a taken space: the car label, or only that it is taken?
2. Who may end a fresh mark of another person: only the yard administrator?
3. Which map screen: see the three mockups.
