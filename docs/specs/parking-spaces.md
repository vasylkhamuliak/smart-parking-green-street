# Parking spaces

Status: in progress
Date: 2026-12-30

## Problem

The service will have different parking places, and later analytics and camera recognition for them. Virtual spaces are
computed on every view and have no identity, so nothing can be counted or recognized per space.

## Behavior

1. A plan can hold spaces: a position, a heading, a size, a kind (standard, accessible or electric) and an optional label.
2. A space outside the boundary, on an obstacle or over another space is saved with a warning. It is not offered on the
   map while the car in it would not fit.
3. The parking map shows the spaces of the plan. A plan without spaces shows the virtual ones, as before.
4. A mark records the space it covers most, if it covers one. A car between spaces or in a driveway records none.
5. The editor draws a row of spaces along a line: parallel, at 45° or at 90°. The person sets the width, length and kind,
   flips the side if needed, and drags the ends before adding. Obstacles, forbidden zones and taken places are skipped.
   One space can then be selected, moved, changed and deleted.
6. The same tool fills the allowed zones: it shows the spaces of the chosen size and kind that still fit, and adds them
   in one step that can be undone. Rows follow the longest side of a zone; drive lanes are not planned.
7. Sizes are free within limits, because residential yards and parking lots need different spaces.

## Data and access

`yard.parkingSpaces` is an optional list in the layout document, so no migration is needed and older plans stay valid.
The layout is versioned, and a space keeps its ID between versions. `parking_sessions.space_id` already exists, and a
migration lets it stand next to the position: the position says where the car is, the space says what is taken. Only a
yard administrator saves a plan. The kind describes the space and gives no right to it: parking stays free for all.

## Acceptance

- [x] Plans with and without spaces parse; wrong kinds, sizes and duplicate IDs are refused (`packages/yard/test`)
- [x] Warnings for a space outside, on an obstacle or over another space
- [x] A mark records the space, and none between spaces (`api.test.ts`)
- [x] The map shows stored spaces and their kinds in both themes (`e2e/parking.spec.ts`)
- [x] A row is drawn, saved, and one space deleted, on a phone and a desktop (`e2e/spaces.spec.ts`)
- [x] `make check`, `make test-api` and `make test-e2e` pass

## Out of scope

Statistics (stage 03), photos and video (stage 07), reserved or paid spaces, several parking lots in one yard.

## Later

The three kinds may grow.

## Decisions

The owner chose a row drawn by a line (tool A) and kinds that can be selected from the start.
