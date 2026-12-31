/** The JSON schema of a yard scene, and the request with which an outside AI writes one. */
import type { Yard } from './model.ts';
import {
  ROOF_KINDS,
  SCENE_LIMITS,
  SCENE_SIZES,
  SCENE_VERSION,
  SURFACE_MATERIALS,
  TREE_KINDS,
  WALL_MATERIALS,
} from './scene.ts';

const object = (properties: Record<string, object>, optional: string[] = []) => ({
  type: 'object',
  additionalProperties: false,
  required: Object.keys(properties).filter((key) => !optional.includes(key)),
  properties,
});
const list = (items: object, maxItems: number) => ({ type: 'array', maxItems, items });
const oneOf = (values: readonly string[]) => ({ type: 'string', enum: [...values] });
const size = ([minimum, maximum]: readonly [number, number]) => ({ type: 'number', minimum, maximum });
const point = object({ x: { type: 'number' }, y: { type: 'number' } });
const outline = { type: 'array', minItems: 3, maxItems: SCENE_LIMITS.vertices, items: point };
const color = { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' };

/** The validator is stricter: outlines must be simple, and a building takes obstacleId or polygon. */
export function sceneSchema() {
  return object({
    sceneVersion: { type: 'integer', enum: [SCENE_VERSION] },
    ground: oneOf(SURFACE_MATERIALS),
    surfaces: list(object({ material: oneOf(SURFACE_MATERIALS), polygon: outline }), SCENE_LIMITS.surfaces),
    buildings: list(
      object(
        {
          obstacleId: { type: 'string' },
          polygon: outline,
          height: size(SCENE_SIZES.height),
          wall: oneOf(WALL_MATERIALS),
          wallColor: color,
          roof: oneOf(ROOF_KINDS),
          roofColor: color,
        },
        ['obstacleId', 'polygon', 'wallColor', 'roofColor'],
      ),
      SCENE_LIMITS.buildings,
    ),
    trees: list(
      object({
        kind: oneOf(TREE_KINDS),
        at: point,
        height: size(SCENE_SIZES.height),
        crown: size(SCENE_SIZES.crown),
      }),
      SCENE_LIMITS.trees,
    ),
    lamps: list(object({ at: point, height: size(SCENE_SIZES.height) }), SCENE_LIMITS.lamps),
  });
}

/**
 * The text for an AI that the administrator runs. It carries the geometry only:
 * names, labels and cars stay in the application.
 */
export function scenePrompt(yard: Yard): string {
  const plan = {
    boundary: yard.boundary.vertices,
    entrances: yard.entrances.map(({ start, end }) => ({ start, end })),
    obstacles: yard.obstacles.map(({ id, kind, polygon }) => ({ id, kind, polygon })),
  };
  return `Describe how a residential yard looks, as JSON for a 3D view.

I attach photos or a drawing of the yard. Below is its plan in metres: x grows to the right, y grows down.

Rules:
- Answer with one JSON object that matches the schema, and nothing else.
- Use the plan's coordinates. Do not move or redraw what the plan already has.
- For each obstacle of kind "building" add one building with its "obstacleId".
- Buildings around the yard that are visible in the photos get their own "polygon" outside the boundary.
- Surfaces are simple polygons without self-intersections. "ground" covers the rest of the yard.
- Estimate heights from the number of floors, about 3 m per floor. Colours are "#rrggbb".
- Leave out cars, people, names, addresses, house numbers and number plates.

Plan:
${JSON.stringify(plan)}

JSON schema:
${JSON.stringify(sceneSchema())}
`;
}
