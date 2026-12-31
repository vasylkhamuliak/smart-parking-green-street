# Easy parking

Status: implemented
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
9. The public home follows the Address reference with day and evening views of an invented yard, an example car,
   a plan, and real links to the demo, sign-in and registration. The [language menu](languages.md) is shared.

## Data and access

No new routes, permissions or stored formats. The browser remembers only the last selected car ID per signed-in account and yard,
or an empty value for an unnamed car. A saved ID can select only a current, available car returned by the server.
Storage failure leaves the flow usable. The server still checks ownership and placement.

## Tap counts

Count from the map, excluding typing and optional fields. A saved car or an unnamed car takes two taps.
Choosing another saved car takes three. The free count offers a three-tap path with large controls for dense plans.
Confirming or leaving takes one. Opening either list takes one, opening a car or changing yards takes two,
and saving a new car or phone from My cars takes three. Adding a car while parking takes four including confirmation.
Manual placement takes four before optional rotation.

## Acceptance

- [x] Two taps to park and one to leave, checked in a browser test on a phone
- [x] «List» and the spaces switch are gone; own cars and phone can still be added, changed and removed
- [x] Both languages, both themes, 320 px without cut labels, touch targets at least 44 px
- [x] `make check` and `make test-e2e` pass

Browser verification used the isolated test stack, both locales and both themes at 320, 390, 860 and 1440 CSS px.
Controls have 44 px targets. The geometric plan keeps bays and vehicles to scale, including when they are smaller
than a fingertip. The free count and parked list provide equivalent large targets. The keyboard route and the
two-tap phone flow are covered by [parking.spec.ts](../../e2e/parking.spec.ts).

The stage review covered the working tree based on `8012cba`. No lockfiles, privileges or HTTP contracts changed.
The preference never supplies a car ID directly to a request. Only vehicles returned for this member and yard can
be selected. Focused tests cover a deleted vehicle, service refusal and opt-in contact sharing. No separate security
scan was run because the review identified no unresolved high-risk change.

## Out of scope

The car catalogue (stage 04.5), live updates (stage 04), tabs for the whole application.

## Decisions

- Sheet over the map, chosen by the owner from three flows: tap the space, one large button, or bottom tabs.
- The statistics privacy threshold stays as it is.
