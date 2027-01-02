# The administration desk

Status: done
Date: 2027-01-02

## Problem

The owner: administration must be logical, professional and without errors. An audit confirmed the 11 problems of the
[improvement plan](../ai/improvement-plan.md#first-stage-administration) and found more. The owner chose variant A, agreed
to the plan, and added that the application administrator may also set a password. It replaces the screens of
[administration sections](admin-sections.md), [users](admin-users.md) and [all yards](admin-yards.md), not their rights.

## Behavior

1. Three sections: Review (`/admin`), All yards (`/admin/yards`) and People (`/admin/users`). Each is a list beside one
   record. On a phone the record is a page of its own, and Back returns to the same place. `/admin/requests` leads to `/admin`.
2. Review lists waiting yards, newest first. The record shows the plan, address, creator, spaces and area. Approve acts at
   once, the next yard opens, and "Undo" stands above it. Decline asks for an optional reason, which the creator sees.
3. An approval or a rejection can be taken back later: the yard waits again. Members stay, invitations and the search stop.
4. All yards are searched by name, address, or the name or sign-in of an administrator, and filtered by state or "Without an
   administrator". "Create a yard" stands by the heading.
5. A yard record opens the map and the plan, changes the address, and appoints an administrator by sign-in or from the
   members. The role can be taken away. Deletion is last and weak.
6. People are searched by name or sign-in. A record changes name and email, sets a new password, and lists their yards.
   An account with an email keeps one: an empty field is refused.
7. A new password is generated, shown once and ends every session of that account.
8. Deletion names the record with its email or address, what goes, and which yards stay without an administrator.
9. Typed changes survive closing: the person is asked first. A failed action keeps its dialog, and Retry repeats it.
   A late answer changes only its own record. Lists keep their length and place after an action.
10. Sign-in returns to the requested page, from a fixed set of addresses.

## Screen brief

- Application administrator, mostly on a laptop, several times a week (assumed): up to 100 yards and 500 people.
- Approve: 1 click, 2 taps. Decline: 2 and 3. Open the map of a known yard: 3. Correct an email: 4.
- Next tasks: the following request (opens by itself), undo (supported), appoint after a deletion (supported).
- Decisions stand by the name on a laptop and at the bottom on a phone. List actions stand by the heading. Deletion is last.
- States: loading, empty queue, no match, long list, dirty, pending, failure with retry, success, missing record.

## Data and access

One migration: `yards.review_note` (up to 300 characters), and Ukrainian sorting of `users.name` and `yards.name`.

| Route | Who |
| --- | --- |
| `GET /admin/yards?status&query`, `GET /admin/yards/:id` | Application administrator |
| `PUT /admin/yards/:id` with `status` (also `PENDING`), `note`, and the `from` and `decidedAt` that were on the screen | Application administrator |
| `POST /admin/yards/:id/admins` with `username`, or `userId` of a member, `DELETE /admin/yards/:id/admins/:userId` | Application administrator |
| `GET /admin/users?query`, `GET /admin/users/:id`, `POST /admin/users/:id/password` | Application administrator |
| `GET /yards/:id/members` | Yard administrator or application administrator |

Another application administrator is never changed here. A search text stays out of the address and is kept in this tab.
The list carries a rounded sketch of each plan. A very large plan has none.

## Acceptance table

| Line | How checked | Result | Evidence |
| --- | --- | --- | --- |
| 1, 10 | `e2e/admin.spec.ts` in two sizes and two languages | pass | Sections, Back, the requested page after sign-in |
| 2, 3 | `api.test.ts` and `e2e/admin.spec.ts` | pass | The reason reaches only administrators, a stale decision gets 404 |
| 4, 6 | `api.test.ts` and `e2e/admin.spec.ts` | pass | Search, filters, long lists, equal names |
| 5, 7, 8 | `api.test.ts` and `e2e/admin.spec.ts` | pass | Appointment by id, a password shown once, yards left without an administrator |
| 9 | `e2e/admin.spec.ts` with slow and failed answers | pass | Kept text, retry, a late answer, focus stays in the field |
| Screens | Images at 390 × 844 light and 1440 × 900 dark, also 320 px and English | pass | Viewed one by one, kept outside Git |
| Independent acceptance | Codex `gpt-6.3-astra`, revision `ddced17`, one round | not accepted, then fixed | 8 findings, 5 high and 3 medium, each fixed with a test. No second round |

## Left out

Letters and recovery of a password by the person: no mail service. Actions on several rows, a trash and a log of actions: too
few records. Granting the application role: stays with the operator.

## Decisions

- Undo instead of a question before approval: the decision is frequent and now reversible.
- A decision names the state it was made from, so a stale screen cannot overturn a newer decision.
- Each yard is recognized by its plan, which equal names cannot hide.

## Open questions

None.
