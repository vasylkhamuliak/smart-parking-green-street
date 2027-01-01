# One-tap parking

Status: agreed
Date: 2026-12-31
Roadmap: R1
Mockups: [one-tap-parking.html](../design/one-tap-parking.html)

## Problem

"A driver needs too many moves to say the car is parked. It has to work like Uber, in a few taps, for different yards,
also without markings."

## Behavior

1. Opening the application signed in leads to the map of the yard visited last. The home screen icon does the same.
   Links back to the start page from inside the application stay on it.
2. The offer is for a saved car of the driver. When the chosen car has no mark, the panel offers a place and one button "Park here". One tap stores the mark.
   Opening a page never stores a mark by itself.
3. The car is the one used last on this device. Other own cars are one tap away. While the car used last stands
   in the yard, another one is offered only after the driver chooses it. With no saved car, the panel asks once for a
   car name. An unnamed mark is an observation of somebody's car: it stays a secondary action, never counts as the
   driver's parked car, and is ended on the map by its own mark.
4. The offered place is chosen in this order: the last place of this car if no fresh mark overlaps it and the car still
   fits the plan; else the free space nearest to it (drawn spaces, or virtual ones from allowed zones); else no offer.
   An accessible or electric space is offered only as the last place of this car.
   A place under an old (unknown) mark is never offered. If the driver taps it, the panel says that the old mark will
   be removed before the confirmation.
5. With no offer (first time, another device, blocked storage, or no free place near a yard without spaces) the panel
   asks to tap the place on the map. The tap selects it and the same button confirms.
6. A yard without spaces or zones offers the last position and heading. A car placed by hand takes the heading of the
   zone under it, else the last heading, and turns in steps of 90°, with 15° as a second control.
7. The offered place is highlighted on the map. Another free space or point can be tapped before confirming.
8. After parking, the panel shows the mark with "I left", and "Undo" for a few seconds. Undo ends that mark.
9. When the server refuses (`space_taken`, `does_not_fit`, a limit, no connection), the reason is shown, the state is
   reloaded and the next offer is made. Nothing is retried without a tap.
10. `/demo` shows the same parking screen, and `/demo/edit` the same editor, on an invented yard. Actions work in memory only, a label
    says that nothing is saved, and a reload resets it. No request writes to the server.
11. The session ends 59 to 60 days after the last use, because it is renewed at most once a day. Sign-out still ends it at once.

## Data and access

- No new table or parking route. The last place (position and heading per account, yard and car) and the last visited
  yard are kept in the browser. A blocked or damaged value is ignored.
- The server keeps checking car ownership, fit and overlap. A stored place is only a suggestion.
- Session: the expiry and the cookie are renewed on use, at most once a day. Today the session is read without the
  response, so every authenticated and optional read must pass it on. The renewal is one conditional update, so it
  never revives an expired or revoked session, also when it races with sign-out.
- `crypto.randomUUID` and secure cookies need HTTPS or localhost, so a phone test needs a trusted local origin.
- The demo reuses the screens with a local data source that implements the same actions and `packages/yard` checks.
  The editor is read-only for a guest today, so it needs an in-memory save.

## Acceptance

- [ ] Browser test at 390 px: from the home page a returning driver parks in one tap and leaves in one
- [ ] Unit tests for the choice of place: last place free, taken, not fitting, nearest space, no spaces, no history
- [ ] Browser tests: first visit, yard without zones, conflict, two cars, blocked storage, undo, several unnamed marks
- [x] API tests that move the expiry in the database, without a fake clock: renewal, once a day, expired, signed out, parallel requests racing sign-out
- [x] Browser test: in the demo, edit the yard, park and reload; no write request, nothing kept, real account unchanged
- [x] Both languages and themes, 320 px, keyboard; on emulated iPhone and Android (`make test-phones`) a returning driver
      parks in one tap and leaves in one. The owner accepted emulation on 2027-01-01; a physical phone is checked later
- [x] `make check`, `make test-api` and `make test-e2e` pass

## Out of scope

GPS, Bluetooth automation, QR or NFC marks, photos, Telegram, history shared between devices.

## Decisions

- The owner chose a ready suggestion over a grid of numbers and marks in the yard (2026-12-31).
- A 60 day session, accepting that a lost phone stays signed in longer (owner, 2026-12-31).
- The place is remembered in the browser: no server change, and movements of a person are not collected for it.

## Open questions

- None that block the work.
