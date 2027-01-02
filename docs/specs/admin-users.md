# Users in administration

Status: replaced by the [administration desk](admin-desk.md)
Date: 2027-01-02

## Problem

The owner: "The super administrator also has the right to delete or edit users."

## Behavior

1. In Users an application administrator changes the name and email of an account. The sign-in name of a registered
   account is its email, so it changes with it. Another application administrator is not edited.
2. "Delete" asks first and says what goes. It removes the account with its sessions, memberships, join requests,
   phone and cars. Marks of its cars end, and their history stays without the car and the person. Marks of unknown
   cars that it made stay.
3. A yard where the account was the administrator stays, without an administrator. An application administrator can
   still edit or delete it.
4. An application administrator cannot be deleted, so nobody removes themselves.

## Data and access

| Route | Who |
| --- | --- |
| `PUT /admin/users/:id` with `name` and `email` (or null to keep it) | Application administrator |
| `DELETE /admin/users/:id` | Application administrator |

No schema change. Granting and revoking the application role stays with the operator command.

## Out of scope

Setting the password of another account, giving a yard a new administrator.

## Acceptance

- [x] API tests: who may edit and delete, a taken email, sign-in after the change, what a deletion leaves
- [x] Browser test: edit and delete
- [x] `make check`, `make test-api` and `make test-e2e` pass
