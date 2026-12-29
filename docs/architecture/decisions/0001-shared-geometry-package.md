# 0001: One geometry package for the browser and the server

Status: accepted

## Context

The editor has to explain a geometry problem immediately, while the user draws. The API cannot trust the browser
and has to check the same document again. Two implementations would drift apart.

## Decision

`packages/yard` holds the model, geometry, editing operations and validation. It has no dependency on React, NestJS or
the database. The web app and the API both import it. Validation returns codes, and each client turns them into text.

## Alternatives

- Validating only on the server delays feedback and needs a request for every change.
- Separate rules in each application are simple at first, but a yard could be valid in one place and rejected in the other.
- PostGIS could check polygons in the database, but not in the browser. It becomes interesting for searching across many yards.

## Consequences

- Rules are tested once, without a browser or a database.
- A change in the package affects both applications, so both are checked together.
- The package has to stay free of browser and Node-only APIs in its shared entry point.

## Verification

Unit tests in [packages/yard/test](../../../packages/yard/test) and fixtures of valid and invalid yards.
