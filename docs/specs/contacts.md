# Car plate and phone number

Status: done
Date: 2026-12-31

## Problem

A neighbour who is blocked cannot tell whose car it is or reach its owner. The owner asked to let people leave a license
plate and a phone number.

## Behavior

1. A person adds an optional plate to an own car, and can change or clear it. It holds up to 16 letters, digits, spaces
   and hyphens. Members of that yard see it with the car's name.
2. A person saves an optional phone number in the same place. It is hidden until they turn on "Show my number to
   neighbours" for that yard. The switch is off by default.
3. With the switch on, the details of a fresh mark of their car show a "Call" link. Without it, no number is sent to
   neighbours. Since 2027-01-02 the administrators of the yard, and the application administrator, see the numbers of its
   members without this switch, by the owner's decision, and the form says so. See the [cabinet](cabinet.md).
4. Turning the switch off or clearing the number removes it from the next response. A stale mark and an unknown car
   never show a number.
5. A wrong plate or number is refused with a message next to the field, and the typed text stays.
6. A person changes the name, plate and size of an own car in the list, or in the details of their parked car,
   where the own phone and switch are changed too. Forms stay closed until asked for.
7. The details of a car show its space, when it was confirmed, and what neighbours see of its phone. For another
   person's car without a shared number they say that the owner did not share it.
8. A person whose number was saved before administrators could see it gets a dialog on the next visit, on any page: who
   sees the number, "Got it", and a link to change or remove it. Administrators see the number only after "Got it", or
   after the number was saved in a form that says so. Closed in another way, the dialog comes again on the next visit.
   Neighbours who were allowed to see the number keep seeing it.

## Data and access

`PUT /yards/:id/cars/:carId` takes any of `label`, `size` and `plate`, checked as when a car is added. A new size of a
parked car keeps its place; the mark turns stale if the car no longer fits the plan.

A new Knex migration adds `cars.plate`, `users.phone` and `memberships.share_phone` (false), and `schema.prisma` follows.
A person reads and writes only their own phone, switch and cars. The server decides whether a number goes into a
response. Plates and numbers are never written to logs, statistics or fixtures with real values. The threat model must
name both new fields.

`users.phone_told` starts as false for everybody, so a number saved by the previous version during an update waits too.
`PUT /account/phone-notice` names the account that read the notice, and another one is refused. `PUT /yards/:id/contact`
takes `told: true` from a form that names the administrators. `GET /auth/account` carries `phoneNotice` only while the
notice waits.

## Acceptance

- [x] Plate and phone rules, and refusal of wrong values (API tests)
- [x] Another member gets the number only with the switch on and a fresh mark; other yards never (API tests)
- [x] Add, show, hide and call on a phone and a desktop, both themes (browser tests)
- [x] Rename and resize by the owner only (API test); edit from the card and from the list (browser tests)
- [x] The number waits for the notice in the list of members and on the map, and only its owner ends it (API and browser tests)
- [x] `make check`, `make test-api` and `make test-e2e` pass

## Out of scope

Messages and the "Notify" button (they need a notification channel), checking that a number or plate is real, plates
from photos.

## Decisions

The owner chose that nobody sees a number until its owner turns the switch on, and that members see plates. A plate
together with marks can show when someone is away, which is why both fields stay optional.
