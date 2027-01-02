# All yards in administration

Status: replaced by the [administration desk](admin-desk.md)
Date: 2027-01-02

## Problem

The owner: "The administration also has to show the whole list of yards, and the super administrator can delete or
edit them."

## Behavior

1. Administration has a Yards section with every yard: name, creator, review state and number of members, with
   "Open", "Edit plan" and "Delete".
2. An application administrator has the rights of the yard administrator in every yard: plan, look, address, search,
   invitations, join requests and statistics.
3. Parking stays with members: a non-member parks, leaves and confirms nothing, and keeps moving standing cars
   ([move cars](move-cars.md)).
4. Deleting asks first and says what goes. It removes the yard with its plan, look, cars, marks and their history,
   members, invitations and join requests. Accounts stay. It cannot be undone, apart from a database backup.
5. A yard administrator does not delete a yard.

## Data and access

| Route | Who |
| --- | --- |
| `GET /admin/yards?status=ALL` | Application administrator |
| `DELETE /admin/yards/:id` | Application administrator |
| Routes of a yard administrator under `/yards/:id` | Also an application administrator |

This replaces the read-only access of point 10 of [yard requests](yard-requests.md). No schema change. A mark keeps
the layout revision and the car, so a deletion removes the marks first, in one transaction that locks the yard.

## Out of scope

An archive or a trash for deleted yards, changing the administrator of a yard, deleting accounts.

## Acceptance

- [x] API tests: editing a yard of others, who may delete, everything of the yard is gone and other yards stay
- [x] Browser test: list, edit, delete
- [x] `make check`, `make test-api` and `make test-e2e` pass
