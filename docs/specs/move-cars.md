# Moving cars on the map

Status: agreed
Date: 2027-01-02

## Problem

The editor saves cars inside the plan, the map shows parking marks. A car moved in the editor does not move on the
map. The owner: "The administrator and the yard administrator can move cars around."

## Behavior

1. A yard administrator and an application administrator move any standing car on the map: choose the car, "Move",
   tap the new place or use the arrows and turn buttons, confirm. This also works in a yard the application
   administrator is not a member of.
2. The car has to fit the yard and must not cover another fresh mark. Covered old marks end.
3. A move counts as a confirmation. The mark keeps its car and the account that made it.
4. Residents do not move the cars of others.
5. Once the map of a yard has marks, the editor no longer shows the cars stored in its plan, and the next save
   removes them from the plan. Without marks, and in the demo, the editor works as before.

## Data and access

`POST /yards/:id/parking/:markId/move` with `x`, `y`, `headingDeg`: the yard administrator or an application
administrator. The mark keeps its id, so that a
"I left" already on its way still ends it; the old place is stored as an ended row, so that the history keeps both.
A move is not limited by the three marks of a member, as confirming an old mark is not. A mark in the
answer says with `canMove` whether the account may move it. No schema change.

This extends point 10 of [yard requests](yard-requests.md): an application administrator changes nothing in the yard
of others apart from the decisions and moving cars.

## Out of scope

Dragging, adding cars above the limit of three marks (roadmap task `yard.limit`).
