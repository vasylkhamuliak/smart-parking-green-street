---
name: test-edge-cases
description: Hunt logic, data and API failure modes that the happy path missed, such as yard geometry, saves, imports, conflicts and parking status. Use when tests for a feature are written or extended, when validation, a route or the save format changes, when the user asks "what else could break" or "is this enough", or when triaging a server error. Produces a short classified list and does not write tests. For visual stress tests use break-ui.
---

# Edge cases

## Process

1. Read the changed code and its existing tests. Do not list cases already covered.
2. Walk the checklist. Skip categories that do not apply, including features that do not exist yet.
3. Output a table: case with concrete input, expected result, class
   (`test-now` | `fix-code` | `spec-first` | `out-of-scope`).
4. Hand `test-now` rows to [feature-test](../feature-test/SKILL.md) for API behavior,
   or to unit tests in `packages/yard` and `apps/web` for geometry and editor state.

## Checklist

**Yard geometry**
- Self-intersecting contour, fewer than three vertices, repeated or collinear vertices, zero area.
- Object outside the contour, on its edge, or touching another object; an entrance away from the boundary.
- NaN, infinity, negative or tiny sizes, coordinates at the 1,000 km limit, headings of -1, 0, 359.9 and 360.
- Tolerance: the same shape near the origin and far from it.

**Import and save**
- Broken JSON, empty file, wrong or newer schema version, huge document, unknown or duplicate ids.
- `null` where a number is expected, numbers as strings, extra fields.
- A snapshot that belongs to another yard.
- Two tabs save in turn: the stale revision is rejected and the local work is kept.
- Network failure or timeout during a save; a retry must not create a duplicate.

**Editor state**
- Undo after a save, redo after a new edit, undo of an import, deletion of the selected object.
- Leaving with unsaved changes; canceled drawing; a drag that ends outside the canvas.

**Parking status**
- Observation exactly at the freshness limit, in the future, out of order or missing: stale becomes unknown, never free.
- Session started twice, ended twice, or never ended; car outside marked spaces.
- Time zone, midnight and daylight saving changes.

**Access and privacy, once accounts exist**
- Another user's id in the URL or body; a session that expires during an edit.
- Contacts or activity history present in a response that should not include them.

**Dead ends**
- A state that can be entered but not left; deletion that leaves orphans.
- A rule that differs between the client, the API and `packages/yard`.

## Rules

- Give concrete input and expected output. Use fictional data only.
- List at most the 10 most likely failures and say what was skipped.
- If a real bug is found, state it first with file and line.
