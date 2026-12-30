# 0002: Store a yard as JSONB documents

Status: superseded by [0007](0007-layout-revisions.md) for layout storage and live parking sessions

## Context

The editor loads and saves a whole yard. Its boundary, entrances, obstacles and zones are only meaningful together,
and no feature queries a single vertex or obstacle.

## Decision

A row in `yards` has two JSONB columns: `layout` for geometry and `snapshot` for the cars seen in the yard.
The document has a `schemaVersion`. It is validated before every write and again after every read.

## Alternatives

- Tables for vertices, obstacles and zones would allow foreign keys, but every save would rewrite many rows
  with no query that benefits.
- One column for everything would tie occupancy to geometry permanently.

## Consequences

- A save is one atomic statement.
- The database cannot enforce geometry rules, so the shared validator is the only guard.
- `layout` and `snapshot` still share one revision. That is fine while only the editor writes them. Once residents
  record parking sessions, parking a car must not conflict with someone editing the layout. Sessions will move to
  their own relational table, and layouts will be versioned separately. The roadmap has this as a task in stage 01.
