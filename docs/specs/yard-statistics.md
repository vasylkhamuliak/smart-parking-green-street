# Yard statistics

Status: in progress
Date: 2026-12-31

## Problem

A yard administrator needs a verifiable hourly history. Missing or expired observations must remain unknown, never become free.

## Behavior

1. `GET /api/yards/:id/statistics?day=YYYY-MM-DD` returns one Europe/Kyiv civil day, with hourly buckets identified by their UTC start and local label/offset. Repeated clock hours remain separate; a skipped clock hour is absent.
2. Only a signed-in administrator **of this yard** may read the route. Missing membership is 404; a resident receives 403.
3. Each bucket reports observed occupied minutes, unknown minutes, and average observed occupied car count for the yard and each marked space. Coverage is occupied-observation minutes divided by real bucket minutes. Absence of a session is unknown, not free. Session length is the mean of completed sessions in the requested day, in elapsed minutes.
4. If the current plan has fewer than five marked spaces or fewer than five distinct reporters in the 30-day window, the route returns `suppressed` with no series or session metrics. A yard with no observations returns unsuppressed `empty` only if the reporter threshold was met; otherwise it is suppressed.
5. Analytics failure, malformed response or a 1500 ms timeout returns `unavailable` without history. Parking reads and writes do not call analytics.

## Data and access

NestJS sends `POST /summaries` to private FastAPI with a fixed UTC day window, `Europe/Kyiv`, opaque per-request space tokens and only `{space_id,start,end,confirmed_at,completed}` intervals. It clips collection to 30 days and at most 10,000 sessions. IDs of accounts, cars, marks and yards, coordinates, names, plates, and contacts are excluded. All timestamps are UTC ISO strings. Analytics validates exact Pydantic models and size limits. It stores nothing.

The API response has `status`, `day`, `timezone`, `hours`, and `meanSessionMinutes`; only `ok` has hourly data. Each hour has `start`, `localHour`, `offsetMinutes`, `durationMinutes`, `yard`, and `spaces`, where metrics are `{occupiedMinutes,unknownMinutes,coverage,averageOccupied}`. The UI is an administrator-only statistics page linked from the yard view. It separates unknown from observed occupancy and states why data is suppressed or unavailable.

## Acceptance

- [x] Python tests cover a hand-counted day, overnight, gaps, clock changes and zero intervals.
- [x] API tests cover yard and role isolation, suppression, timeout and parking independence.
- [x] Browser checks cover both languages and themes; empty and error messages are distinct.
- [ ] Final `make test-e2e` and Python run after the last edits; the previous full runs passed.

## Out of scope

Forecasts, free-space inference, historical layout changes, and statistics for ordinary residents.

## Decisions

- Current plan space IDs are used; sessions from older layouts count toward the yard but toward a space only when its ID remains in the current plan.
- Observations expire 12 hours after confirmation, matching the parking map. An ended session stops at `endedAt`.
- The privacy threshold is checked in NestJS before calling Python; FastAPI receives no reporter identity.

## Open questions

None.
