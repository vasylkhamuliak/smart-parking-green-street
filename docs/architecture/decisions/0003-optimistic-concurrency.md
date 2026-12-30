# 0003: Detect conflicting saves with a revision

Status: accepted, extended by [0007](0007-layout-revisions.md)

## Context

Two people, or two tabs, can edit the same yard. With a plain update the later save silently erases the earlier one.
Editing can take many minutes.

## Decision

Every yard has a `revision`. A save sends the revision it started from, and the API updates the row only if that revision
is still current. The check and the write are one SQL statement. If no row matches, the API answers 409 with the current
revision, and the editor asks whether to load the newer version or overwrite it.

## Alternatives

- Last write wins loses data without telling anyone.
- A lock held while someone edits needs expiry rules and blocks others when a tab is left open.
- Real-time collaborative editing would remove most conflicts, but its complexity is not justified for a yard
  that rarely changes.

## Consequences

- No long database locks.
- A conflict is resolved for the whole document. Changes are not merged.
- A lost response looks like a conflict on retry. The client has to recognise its own write, as described in the
  [case study](../../ai/case-studies.md).

## Verification

[The integration test](../../../apps/api/test/integration/api.test.ts) sends competing saves ten times and expects exactly one
winner each time. [Browser tests](../../../e2e/save.spec.ts) cover both answers to a conflict.
