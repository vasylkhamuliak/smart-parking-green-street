# Invitation links of a yard

Status: done
Date: 2027-01-02

## Problem

The owner: an administrator of a yard cannot see the links that already exist and cannot stop one that went to the wrong
person. Agreed in the chat on 2027-01-02 together with two corrections of the [cabinet](cabinet.md): the content stood
about 190 px to the right of its menu on a laptop, and two links of the first visit were 35 px high.

## Behavior

1. Invitations lists the links that still work, newest first, with the time of creation to the second and the end, so two links of one minute differ. A used or expired link
   is not listed. The link itself is shown only once, right after creation, because the server keeps only its digest.
2. "Revoke…" on a row asks first and names the link by its times. Afterwards nobody can join with it. Members stay.
3. A link that was used or ended in the meantime cannot be revoked: the page says so, drops the link and reads the list again.
4. Revoking the link that is shown above also takes it, with its Copy button, off the page.
5. A list that did not load is named and can be read again. A revoked link is not shown even then. Creating a link works meanwhile.
6. The pages of a person and of one yard share one width with their menu. It does not move between sections.

## Screen brief

- Yard administrator on a phone or a laptop, rarely: a link went to the wrong chat. Usually one to five links (assumed).
- Revoke from People: 3 taps or clicks with the confirmation, Invitations, Revoke and the confirmation.
- Next: create another link (the button above the list), or remove a person who already joined (People, supported).
- Creation stays first, because it is the frequent job. Revoke stands weak in its row, the same place as Remove in People.
- States: loading, none (no heading), long list, pending, failure with retry, already used, success.

## Data and access

No migration. The digest of a token names an invitation: a token has 256 random bits, so it cannot be found from the digest.

| Route | Who |
| --- | --- |
| `GET /yards/:id/invitations` | Yard administrator or application administrator. Total and the newest 100 |
| `DELETE /yards/:id/invitations/:invitationId` | The same. 404 for a used, expired, unknown or foreign link |
| `POST /yards/:id/invitations` now also returns `id` and `createdAt` | As before |

## Acceptance table

| Line | How checked | Result | Evidence |
| --- | --- | --- | --- |
| 1, 2, 3 | API tests, also of a join at the same moment | pass | `api.test.ts` |
| 1 to 5 | Browser tests in two sizes and two languages | pass | `e2e/cabinet.spec.ts` |
| 6 and the height of links | Browser test that measures edges and heights | pass | `e2e/cabinet.spec.ts` |
| Screens | Images at 390 × 844 light and 1440 × 900 dark, opened beside Review | pass | Report of the change |
| Independent acceptance | `gpt-6.3-astra`, two rounds. `99e54c4`: 2 high, 4 medium, 2 low. `b4605b7`: seven fixed, no new high | one low left open | See Decisions |

## Left out

A note for whom a link is, and who created it: both need a new column. One button for all links: a few links at most.

## Decisions

- One width for the menu and the content, 1000 px, instead of moving the content to the left: both edges stay equal.
- Left open: with more than 100 links, one used between the two reads of the list makes the total wrong until the next read.
  Nothing else depends on that number.
- The row is deleted instead of marked: a used link already leaves no history either.

## Open questions

None.
