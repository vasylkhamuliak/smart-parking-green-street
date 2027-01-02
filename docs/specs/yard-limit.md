# Marks limit of a yard and placing cars in a row

Status: in progress
Date: 2027-01-02
Roadmap: R2, `yard.limit`

## Problem

The owner has to put every car of one evening on the map, 20 or more in a row. A yard administrator can hold
only three fresh marks, as a resident does, and each car takes a dialog.

## Behavior

1. A resident holds at most 3 fresh marks.
2. A yard administrator, also an application administrator who is a member, is limited only by the yard:
   200 standing marks. An application administrator who is not a member parks nothing, as before.
3. Confirming an old mark makes it fresh, so it checks the limit of the person who confirms: a resident with
   3 fresh marks gets `limit_reached` and the mark stays old. Confirming a fresh mark again is never refused.
4. A mark older than 12 hours does not count and stays on the map as unknown.
5. Moving a car is not limited. A move confirms the mark, so a resident whose old mark an administrator moved
   or confirmed can have more than 3 fresh ones. That resident adds none until fewer than 3 are fresh.
6. An old mark is closed only when the yard needs its room: with 200 standing marks the next one closes the
   oldest old mark. Fresh marks are never closed, so a yard with 200 fresh ones refuses. Parking over an old
   mark, parking its car elsewhere and "I left" end it as before.
7. A yard administrator chooses "Place cars". Each tap on a free space or point then stores one unnamed car,
   until "Done". "Undo last" takes back the cars of this row one by one. The turn buttons turn the last one.
   The order is that of the taps, not of the answers. A car stored although its answer was lost belongs to the
   row, and an answer that comes after "Done" adds nothing to a later row. A turn reads the yard again first,
   so it turns the car where another administrator may have moved it meanwhile.
8. In that mode a tap on an old unnamed car stores a car at its place, which ends the old mark. A tap on any
   other car opens its details. A refusal is shown in the panel and the mode stays.
9. Parallel parking and confirming keep both limits.

## Screen brief

- The yard administrator, on a phone in the yard in the evening, at first for the whole yard, then sometimes
  (assumed). Starts on the map. Cars are unnamed: no typing.
- Path: "Place cars", a tap on each car, "Done". Twenty cars take 22 taps.
- Taps per unnamed car. Before: 2, or 4 when the administrator has an own saved car that is not in the yard,
  and the fourth car is refused. After: 1, plus 2 for the whole row. No scrolling and no typing.
- Next: take back a wrong tap (supported), turn a car that stands off the spaces (supported), move it (as
  before, from its details), name the cars (left out).
- "Place cars" is in the map panel under "Place manually", for the administrator only, so the other actions
  stay where they are. In the mode the panel holds the count, the turn buttons, "Undo last" and "Done", and
  keeps its height, so the map does not move between taps.
- States: empty row, saving, refused (taken, does not fit, limit, no connection), a second tap on a place that
  is still being saved is ignored, success is the car on the map and the count.

## Data and access

No new route, table or format, and the answers keep their shape. The server decides the limit by the role of
the membership guard, under the lock of the yard that every change already takes. `MEMBER_MARKS`, `YARD_MARKS`
and both rules live in `packages/yard`, shared with the demo, where the visitor administers the yard.

## Acceptance table

| Line | How checked | Result | Evidence |
| --- | --- | --- | --- |
| 1-6, 9 limits, confirm, move, closing, parallel | API and unit tests | pass | `make test-api` 101/101 (6 of the new tests failed before the change), `limits.test.ts`, `demo.test.ts` |
| 7, 8 row mode, both languages | Browser tests | pass | `e2e/parking.spec.ts`: 20 cars in a row, undo, turn, refusal, slow save, old car, resident. `make test-e2e` 366 passed, 4 skipped |
| 7 late, lost and reordered answers, a move by another administrator | Browser tests | pass | Four tests, each failed on f564506 |
| 8 demo turns the last car | Browser test | pass | The heading of the drawn car changes by 15° |
| Phones, emulated | `make test-phones` | pass | 262 passed, 4 skipped |
| First look | Images | pass | Count is the title of the mode, "Done" is the one filled action, "Undo last" is in the ink colour when it works and dim when it does not, "Place cars" is quieter than the main action |
| Character against the parking panel | Images | fail, waived by the owner | Cars and taps are on the yard's own places. At 1440 the row panel has a wide gap above "Undo last" and "Done"; the turn buttons mix outlined and flat, as in manual placement |
| Layout | `getBoundingClientRect` | fail on one point, waived by the owner | The plan and 3D switcher moves between the usual panel and the row mode (160 px lower at 390, from under the counts to the top of the panel at 1440). The rest passes: edges 14-376 at 390 and 22-366 at 1440, no page scroll, the map keeps its size between taps |
| Access | Measures and tests | fail on one point, waived by the owner | Map spaces on a phone are under 44 px: 40 × 18 in the usual panel, 56 × 26 in the row mode. Fixed later in `yard.fix`. The rest passes: no panel control under 44 px, tokens only, focus goes to the count and back to "Place cars", Tab after Enter reaches the next free space |
| Task | Tests and images | pass | 1 tap per car plus 2, count and map agree, cars stay after reload, a 3D tap stores too |
| Recovery | Tests and images | pass | Empty, saving, refusal, second tap, lost and late answers, 21 cars. Working with no connection at all was not tried |
| Delivery | HTTP of the worktree stack | pass | `/`, `/demo`, `/api/health` answer 200 |
| Independent acceptance | Review of f564506 | pending | Findings 1-6 fixed, 7 and 8 waived by the owner. The coordinator has the fixes checked again |

Images of a fictional yard, outside Git: `/tmp/spgs-shots-ldyrtD/` (`row-empty`, `row-placed`, `row-refused`,
`row-3d`) and, for the unchanged usual panel, `/tmp/spgs-shots-JRHAm6/` (`map`); `-390-light` and `-1440-dark`.

## Left out

- Names, plates and owners for the cars placed in a row. A mark stays unnamed.
- A car placed in a row is drawn and listed as the administrator's own, as any unnamed mark already is.
- "Undo last" does not bring back an old mark that the car replaced.
- Placing in a row by keyboard off the marked spaces: "Place manually" stays for that.
- Statistics: closing an old mark ends its session, as parking over it already does, and the mean session
  length counts the time it stood.
- A job that closes old marks on a schedule (roadmap `live.queue`).
- Map targets of 44 px on a phone (`yard.fix`).
- A move by another administrator in the instant between the read and the turn of a car is still overwritten:
  refusing it needs a new field in the request.

## Decisions

- One tap stores the car in the row mode, with "Undo last" for a wrong one (owner, 2027-01-02). Parking an own
  car stays as approved: a tap selects and a button confirms.
- Moving a car is not limited: only administrators move, and a move adds no mark (owner, 2027-01-02).
- An old mark is closed only when the yard needs room, oldest first: an unknown place never turns free by
  itself, and no scheduled job is needed (owner, 2027-01-02).
- Only a change from old to fresh is checked on confirm, so "Still here" on a fresh mark always works.
- A named old car keeps its name: in the row mode a tap opens its details instead of replacing it.
- The owner accepted as they are the gap above "Undo last" at 1440, the switcher that moves and the small
  map targets on a phone; the targets are fixed later in `yard.fix` (2027-01-02).
