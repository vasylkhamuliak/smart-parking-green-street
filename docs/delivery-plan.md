# Delivery plan

Date: 2026-12-31. The [roadmap](roadmap.html) holds the tasks and their status. This page holds the order, the limits
and the exit conditions. Each release is one branch, or several small ones, and is merged only with the owner's approval.

## Order

| Release | Result | Starts after | Done when |
|---|---|---|---|
| R1 One-tap parking | A returning driver parks in one tap; the demo behaves the same | Now | The acceptance list of the [spec](specs/one-tap-parking.md) passes |
| R2 My yard | The owner's yard is drawn and every real car can be placed | R1 (the admin limit can start earlier) | All cars of one evening are on the map, checked against the yard |
| R3 Photo analysis | A photo proposes which places are taken; a person confirms | R2 | The measured quality reaches the threshold agreed before integration |
| Hosting | The application opens for others outside this computer | R3 works | A phone outside the home network signs in and parks |
| R4 Telegram | The yard group gets free, taken and unknown counts | R2; R3 is not required | Messages match the map, and the map works with Telegram down |
| Later | Blocked cars, live updates, forecast, catalogue, pilot | Owner's choice | Per stage |

## First steps of each release

- **R1.** A trusted HTTPS origin for phone tests. Session renewal (API). Choice of the place as a pure function with tests in `packages/yard`. Panel in
  `apps/web/src/parking`. Last visited yard, redirect and manifest. Demo data source and in-memory editor save.
- **R2.** Back up the local database. Spec for the yard administrator's mark limit. Draw boundary, buildings and allowed
  zones over a background photo. Place cars.
- **R3.** Write the privacy rules, then a throwaway experiment on a few own photos outside Git. Continue only if the
  numbers are good enough; otherwise change the camera position or the method before building anything.
- **R4.** Spec for linking a group. A bot with long polling. `/free` first, the scheduled report second.

## Rules for every release

- A spec comes before a new route, table, permission or save format.
- The real yard, photos, plates and contacts never enter Git, tests, screenshots or prompts.
- Parking keeps working when the Python service or Telegram is unavailable.

## Risks

| Risk | Effect | Answer |
|---|---|---|
| The application runs only on this computer | Neighbours cannot use it on their phones, and group links do not open | Keep it local until photo analysis works, then move the server, deployment and domain tasks of stage 09 forward; invite neighbours only after that |
| Ground level photos hide far cars | R3 cannot see the whole yard | Experiment first; several viewpoints or a high camera; unseen places stay unknown |
| Marks become unknown after 12 hours | The map empties without confirmations | Measure in R2; photos and group reminders reduce it |
| People other than the owner appear in photos and data | Privacy and consent | Own test data first; written consent before real neighbours |

## Decided

- 2027-01-01: hosting moves forward only once the Python analysis of taken places works.

## Decisions still needed

1. Before R3: photos taken by hand, or a fixed camera later?
2. Before R4: how often the group report may arrive, and the quiet hours?
