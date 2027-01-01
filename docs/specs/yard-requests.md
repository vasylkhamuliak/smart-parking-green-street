# Yard requests: creating and joining

Status: agreed, point 10 replaced by [all yards in administration](admin-yards.md)
Date: 2027-01-01

## Problem

"An administrator must be able to create a yard. People register themselves. They can ask to join a yard, which its
administrator or the application administrator approves. They can also create their own yard, which the application
administrator must approve for now. Geolocation and address are optional."

## Behavior

1. Anyone registers and signs in without approval. Approval of accounts is removed.
2. The list of yards on the map and the administration pages offer "Create a yard" to every signed-in account.
3. A new yard waits for review. Its creator draws and saves the plan and sees it with a "waiting" mark. It has no
   invitations and no join requests, and does not appear in the search. One account has at most three waiting yards.
4. An application administrator sees waiting yards in Requests, opens the plan and approves or rejects. A rejected
   yard stays visible to its creator, who can change it and send it again.
5. Yards of an application administrator are approved at once.
6. An approved yard is in the search only after its yard administrator turns that on; it is off by default. A signed-in
   person finds it by name and sends a request to join. One account has at most five
   waiting requests. Invitation links keep working without a request.
7. A yard administrator or an application administrator approves or rejects a join request. Approval makes the person
   a resident. After a rejection the person can ask again after a day.
8. A yard may have an address (up to 200 characters) and a point (latitude and longitude). Both are optional. The
   point is typed in or taken with "My location", which asks the browser only after that tap.
9. The search shows the name only. It also shows the address when the yard administrator turns that on; it is off by
   default. The point is never shown in the search.
10. An application administrator sees in any yard what its yard administrator sees, and changes nothing there apart
    from these decisions. A phone number is still shown only when its owner turned sharing on.

## Data and access

| Data | Change |
| --- | --- |
| `yards` | Review state (`PENDING`, `APPROVED`, `REJECTED`), decision time and account, address, latitude, longitude, shown in search, address shown in search |
| `join_requests` | New: yard, account, state, request and decision times, deciding account |
| `users.yard_access` | No longer read. A later migration removes it |

Existing yards become `APPROVED`.

| Route | Who |
| --- | --- |
| `POST /yards` | Any account |
| `GET /yards/directory?query&after` | Any account; yards turned on for search, name and optional address only |
| `POST /yards/:id/join-requests` | Any account that is not a member |
| `GET /yards/:id/join-requests`, `PUT /yards/:id/join-requests/:userId` | Yard or application administrator |
| `GET /admin/yards`, `PUT /admin/yards/:id` | Application administrator |
| `PUT /yards/:id/place` | Yard administrator |
| `POST /yards/:id/review` (send a rejected yard again) | Yard administrator |
| `GET`, `PUT /yards/:id/search` (shown in search, address shown) | Yard administrator |

- A search result also says where the asking account stands with that yard: member, waiting, rejected or nothing.
- Whoever decides a join request sees the name and the email of the person who asks.
- A decision names the time of the request it was made on, so a late one cannot decide a newer request. Joining by
  invitation closes a waiting request.
- Only an approved yard can be turned on for the search, and only a yard in the search takes join requests.
- The map of a yard tells its administrator and an application administrator that requests wait.
- The search reveals that a yard exists. It is paged and rate limited, and asks for at least two characters.
- Reading any yard by an application administrator replaces the earlier rule that administration gives no access to
  other people's yards. It changes the threat model and roadmap stage 03.6.
- A decision is taken on a waiting yard. A rejected one can still be approved; an approved one stays approved.
- At most 100 yards of all accounts wait at once, so open registration cannot flood the queue.
- The browser policy changes from `geolocation=()` to `geolocation=(self)`.
- Address and point are personal data: they are not logged and not part of statistics.

## Delivery

Two pull requests: first creating, review, address and point; then the search and join requests.

## Acceptance

- [x] API tests: review states and limits, join requests, two-yard isolation, read-only access of the application
      administrator, hidden address, refused decisions, migration of existing yards
- [x] Browser tests: create and review a yard, ask to join and approve, both languages and themes, phone width
- [x] `make check`, `make test-api` and `make test-e2e` pass

## Out of scope

A map for choosing the point, search by distance, notifications, several administrators per yard.

## Decisions

- The owner chose that a yard appears in the search only when its administrator turns it on (2027-01-01).

## Open questions

None.
