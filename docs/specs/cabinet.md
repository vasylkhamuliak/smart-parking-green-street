# The cabinet of a person and of a yard administrator

Status: done
Date: 2027-01-02

## Problem

The owner: the cabinet must be logical, professional and without errors. An audit found that a person has no list of
yards, no profile and no way out of a yard, and that a yard administrator looks for people, invitations and the address
in the menu of the plan editor. The owner agreed to the plan and chose variant A. It uses the patterns of the
[administration desk](admin-desk.md).

## Behavior

1. Three sections: My yards (`/yards`), My cars (`/cars`) and Profile (`/profile`). The application still opens on the
   map: of the yard visited last on this device, else of the yard where an own car stands, else of the one saved last.
2. My yards shows one yard large, chosen the same way: plan with cars, free spaces, own car, Open the map. Below are the
   other yards, and the requests with their state. A waiting request can be cancelled.
3. Without a yard and a request the page asks "Where do you park?": find a yard, use an invitation, create one, or the demo.
4. Find a yard searches while typing. Join sends the request. Create and invitation stand below the results.
5. My cars groups cars by yard, adds, changes and removes them. It holds the phone, and per yard the consent to show it.
6. Profile changes the name, the email (with the password), the password (with the old one, and other devices are signed
   out), signs out, and deletes the account (with the password). Yards that lose their only administrator are named first.
7. A person leaves a yard: the cars go, and marks end. An only administrator is told that nobody is left to manage it.
8. Manage the yard (`/yards/:id/manage`) has People, [Invitations](invitations.md), Address and Statistics. People holds the waiting requests
   and the members with phone numbers. An administrator removes a resident, never another administrator. An application administrator has
   the same pages for every yard.
9. One account menu on every page, the map and the editor included: My yards, My cars, Profile, Manage the yard with the
   count of requests, Administration, Sign out. In the editor a link asks before unsaved changes are lost.
10. The map of an administrator links to Manage the yard instead of Statistics, and the requests button opens People.
11. Statistics shows no hour that has not begun, and says plainly when there is no finished stay.

## Screen brief

- Resident on a phone, daily, outdoors: opens the map without this cabinet. Yards, cars and profile a few times a year.
- Yard administrator on a phone or a laptop, weekly: accepts people, sends an invitation (assumed up to 100 members).
- Accept a request from the map: 2 taps. Send an invitation: 4. Add a car: 3 and typing. Cancel a request: 1.
- Next tasks: invite after accepting (supported), open the map after a change (supported), park a new car (on the map).
- The main action of a page stands by its heading, an action on a row in the row, leaving and deletion last and weak.
- On a phone the plan stands above the facts, actions go under the name, and dialogs hold every form with typing.
- States: loading, first visit, waiting only, no match, long names, dirty, pending, failure with retry, refused password.

## Data and access

No migration. Everything under `/account` belongs to the signed-in account and takes no other id of a person.

| Route | Result |
| --- | --- |
| `GET /account/yards` | Own yards with plan, counts and own cars, and requests. At most 50 yards |
| `GET /account/managed` | Yards this account administers, with the count of waiting requests |
| `DELETE /account/yards/:yardId`, `DELETE /account/requests/:yardId` | Leave a yard, cancel a waiting request |
| `GET /account/cars`, `PUT /account/phone`, `PUT /account/yards/:yardId/share` | Cars by yard, the number, the consent |
| `GET /account/profile`, `PUT /account/profile`, `PUT /account/password`, `DELETE /account` | The profile |
| `GET /yards/:id/members` now with `phone`, `DELETE /yards/:id/members/:userId` | Administrators of the yard |

Ten password checks a minute for an account, then 429. An application administrator does not delete the own account here.
The phone is shown to the administrators of every yard of the person, and the field says so. A number saved before
this change is hidden from them until its owner has read a [notice](contacts.md).

## Acceptance table

| Line | How checked | Result | Evidence |
| --- | --- | --- | --- |
| 1, 2, 3 | Browser tests on phone and laptop in both languages, API tests | pass | `e2e/cabinet.spec.ts`, `the own cabinet` in `api.test.ts` |
| 4 | Browser test with a late answer to an earlier search | pass | `e2e/cabinet.spec.ts` |
| 5 | API tests of the consent, also against a number removed at the same moment, and browser tests | pass | both files |
| 6, 7 | API tests, also of a password changed at the same moment, and browser tests | pass | both files |
| 8, 10 | API and browser tests | pass | both files, `e2e/access.spec.ts` |
| 9 | One test compares the menu on four pages, one leaves an unsaved plan | pass | `e2e/cabinet.spec.ts` |
| 11 | Unit and browser tests | pass | `make check`, `e2e/` |
| Screens | Images at 390 × 844 light, 1440 × 900 dark and light, 320 px dark in English, opened and read | pass | Report of the stage |
| Independent acceptance | `gpt-6.3-astra` on `19eb8dc`: not accepted, 3 high and 5 medium findings. All confirmed and fixed with tests, no second round | fixed | `eb7d805` |

## Left out

Recovery of a forgotten password by letter: no mail service, the application administrator sets a new one. One car in several
yards: a car belongs to a yard in the data. Appointing an administrator stays with the application administrator.

## Decisions

- A yard administrator sees phone numbers: the owner's decision of 2027-01-02, for the case when a car blocks others.
- The consent to show a number goes with the number, in every yard, also when the map removes it.
- Everything outside an open dialog is blurred: the owner's request of 2027-01-02.
- Cancel in a form closes it at once, as the person chose it. Escape and a tap outside ask about typed text first.
- A change of the email asks for the password, because the email is the sign-in name.

## Open questions

None. People whose number was saved earlier are told by a notice, see [contacts](contacts.md).
