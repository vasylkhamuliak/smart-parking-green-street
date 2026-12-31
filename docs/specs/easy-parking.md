# Easy parking

Status: in progress
Date: 2026-12-31
Roadmap: stage 03.5

## Problem

A resident marks a car on a phone, standing in the yard. The main button takes four taps, the «List» window mixes who is
parked with the person's own cars and phone, and nothing says that a free space can be tapped.

## Behavior

1. **Park in two taps.** A tap on a free space opens a sheet at the bottom with the map still in view. The car used last
   on this device is already chosen; one button parks it. The map says that a space can be tapped.
2. A car that stands on no marked space, and a yard without spaces, keep a secondary way to place the car by hand, and
   keyboard placement keeps working.
3. **Leave in one tap.** The person's parked car and its actions («Still here», «I left») stay on the map screen.
4. **Named places instead of «List».** «Who is parked» and «My cars» (cars and phone) are separate and say what they are.
5. **Adding a car asks for its name.** Plate and size are optional and stay out of the way. While parking, adding a car
   is behind one choice, not a form that is always open.
6. The switch that hides the spaces goes away.
7. Sheets have one main action and a visible close button. A sheet never opens over a sheet.
8. Home, cabinet and administration are designed for a phone first (320 and 390 px), then for a laptop.

## Data and access

No new routes, permissions or stored formats. The last used car is kept in the browser only.

## Acceptance

- [ ] Two taps to park and one to leave, checked in a browser test on a phone
- [ ] «List» and the spaces switch are gone; own cars and phone can still be added, changed and removed
- [ ] Both languages, both themes, 320 px without cut labels, touch targets at least 44 px
- [ ] `make check` and `make test-e2e` pass

## Out of scope

The car catalogue (stage 04.5), live updates (stage 04), tabs for the whole application.

## Decisions

- Sheet over the map, chosen by the owner from three flows: tap the space, one large button, or bottom tabs.
- The statistics privacy threshold stays as it is.
