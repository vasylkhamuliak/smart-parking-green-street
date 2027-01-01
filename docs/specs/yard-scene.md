# Yard scene

Status: implemented. Open: the prompt has not been tried with an outside AI
Date: 2026-12-31
Roadmap: stage 02.7

## Problem

The plan is exact but does not look like the real yard. An administrator wants residents to recognise their yard at a
glance, on the flat plan and in 3D.

## Behavior

1. A yard may have a **scene**: a versioned JSON description of how it looks. It never changes geometry, spaces or
   parking. A yard without a scene gets a plain default look.
2. The scene holds the ground material, surfaces (polygons), buildings (by obstacle id, or as surroundings with their
   own outline), trees and lamps. Coordinates are those of the yard plan, in metres.
3. A building that names a missing obstacle is kept with a warning and not drawn, so editing the plan never breaks it.
4. The administrator imports, previews, exports and removes the scene in the yard editor. Errors name the field.
5. The repository publishes a JSON schema and a prompt. The administrator runs an AI of their choice outside the
   application and imports the answer. The application calls no AI service.
6. The plan draws surfaces, trees and lamps under the existing map, which stays readable in both themes.
7. A 3D view draws the same plan and scene live with Three.js: day in the light theme, evening in the dark one. The flat
   plan stays the default and the fallback when WebGL is missing or fails. Parking works the same without 3D.
8. The administrator uploads a top-down photo as a tracing underlay, sets its scale by two points with a known
   distance, moves it, and removes it.

## Format

`sceneVersion: 1`. Materials are fixed lists, colours are optional `#rrggbb`. Unknown fields are refused.
Limits: 200 surfaces, 200 buildings, 500 trees, 200 lamps, 100 points per outline, 256 KB.
The types and the validator live in `packages/yard/src/scene.ts`.

## Data and access

| Route | Who | Purpose |
| --- | --- | --- |
| `GET /yards/:id/scene` | member | The scene, or null |
| `PUT /yards/:id/scene` | admin | Store a valid scene |
| `DELETE /yards/:id/scene` | admin | Remove it |
| `GET /yards/:id/photo` | member | The underlay and its placement |
| `PUT /yards/:id/photo` | admin | Store or move it |
| `DELETE /yards/:id/photo` | admin | Remove it |

The scene and the photo are one row each per yard; the last write wins, because one administrator edits them.
The photo is re-encoded on the server, which drops all metadata, and limited in bytes and pixels. It is stored in the
database until stage 07 brings object storage. A guest of another yard gets 404.

## Acceptance

- [x] Valid and invalid scenes: versions, fields, limits, colours, outlines (`packages/yard/test`)
- [x] Import, preview, export and remove in the editor, in both languages (`e2e`)
- [x] Coordinate and heading conversion for 3D is tested
- [x] 3D works in both themes, holds its speed budget on a phone viewport, and falls back to the plan
- [x] Access by role and by yard, oversized and broken files, photo metadata removed (`apps/api/test`)
- [x] `make check`, `make test-api` and `make test-e2e` pass

## Out of scope

Baked renders, AI calls from the application, photos from the ground, camera recognition (stage 07), editing the scene
object by object.

## Decisions

- Live Three.js, not baked renders: any yard works without a render server. It will look simpler than the «Address»
  mockup.
- The underlay is a top-down photo (drone or satellite), because scale by two points needs one.
- Members may see the photo, as the roadmap says.

## Results

- Parking works in the 3D view too since 2027-01-01, at the owner's request: a tap chooses a free space, a point or a
  parked car, and the chosen place is shown. Editing stays on the plan.
- Measured on the development Mac before the parking side panel: 47 draw calls, 208 thousand triangles, median frame
  20 ms, 95th percentile 41 ms. A physical phone was not tested; stage 08 does that.
- The schema and the prompt are in `packages/yard/src/scene-prompt.ts`; the editor copies them for the administrator.
