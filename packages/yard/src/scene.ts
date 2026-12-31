/**
 * How a yard looks, apart from its geometry: docs/specs/yard-scene.md.
 * Coordinates are those of the yard plan, in metres. Nothing here changes parking.
 */
import type { Point, Polygon, Yard } from './model.ts';
import { Reader, type Issue } from './reader.ts';

export const SCENE_VERSION = 1;

export const SURFACE_MATERIALS = ['asphalt', 'paving', 'concrete', 'grass', 'gravel', 'soil', 'playground'] as const;
export type SurfaceMaterial = (typeof SURFACE_MATERIALS)[number];

export const WALL_MATERIALS = ['brick', 'plaster', 'panel', 'concrete', 'glass', 'metal'] as const;
export type WallMaterial = (typeof WALL_MATERIALS)[number];

export const ROOF_KINDS = ['flat', 'gable', 'hip'] as const;
export type RoofKind = (typeof ROOF_KINDS)[number];

export const TREE_KINDS = ['broadleaf', 'conifer', 'bush'] as const;
export type TreeKind = (typeof TREE_KINDS)[number];

export const SCENE_LIMITS = {
  surfaces: 200,
  buildings: 200,
  trees: 500,
  lamps: 200,
  vertices: 100,
  bytes: 256 * 1024,
} as const;

/** Smallest and largest heights and crown widths, in metres. */
export const SCENE_SIZES = { height: [0.5, 150], crown: [0.3, 30] } as const;

export interface SceneSurface {
  material: SurfaceMaterial;
  polygon: Polygon;
}

interface BuildingLook {
  height: number;
  wall: WallMaterial;
  wallColor?: string;
  roof: RoofKind;
  roofColor?: string;
}

/** Either a building of the plan, or one of the surroundings with its own outline. */
export type SceneBuilding = BuildingLook &
  ({ obstacleId: string; polygon?: undefined } | { polygon: Polygon; obstacleId?: undefined });

export interface SceneTree {
  kind: TreeKind;
  at: Point;
  height: number;
  /** Diameter of the crown. */
  crown: number;
}

export interface SceneLamp {
  at: Point;
  height: number;
}

export interface YardScene {
  sceneVersion: typeof SCENE_VERSION;
  /** What covers the yard where no surface lies. */
  ground: SurfaceMaterial;
  surfaces: SceneSurface[];
  buildings: SceneBuilding[];
  trees: SceneTree[];
  lamps: SceneLamp[];
}

export type SceneResult =
  { ok: true; scene: YardScene; warnings: Issue[] } | { ok: false; errors: Issue[]; warnings: Issue[] };

const COLOR = /^#[0-9a-f]{6}$/i;

class SceneReader extends Reader {
  private items<T>(value: unknown, path: string, limit: number, read: (value: unknown, path: string) => T) {
    if (!Array.isArray(value) || value.length <= limit) return this.list(value, path, read);
    this.error('too_many_items', path, `needs at most ${limit} items`);
    return undefined;
  }

  private outline(value: unknown, path: string): Polygon | undefined {
    if (!Array.isArray(value) || value.length <= SCENE_LIMITS.vertices) return this.points(value, path, true);
    this.error('too_many_items', path, `needs at most ${SCENE_LIMITS.vertices} points`);
    return undefined;
  }

  private within(value: unknown, path: string, [min, max]: readonly [number, number]): number | undefined {
    const size = this.number(value, path);
    if (size === undefined || (size >= min && size <= max)) return size;
    this.error('invalid_size', path, `must be from ${min} to ${max} m`);
    return undefined;
  }

  private color(value: unknown, path: string): string | undefined {
    const color = this.string(value, path);
    if (color === undefined || COLOR.test(color)) return color;
    this.error('invalid_text', path, 'expected a colour such as #a0522d');
    return undefined;
  }

  private building(value: unknown, path: string, known: Set<string> | undefined) {
    const optional = ['obstacleId', 'polygon', 'wallColor', 'roofColor'];
    const fields = this.object(value, path, ['height', 'wall', 'roof'], optional);
    if (!fields) return undefined;
    if ((fields.obstacleId === undefined) === (fields.polygon === undefined)) {
      this.error('invalid_type', path, 'needs either obstacleId or polygon');
    }
    const obstacleId = this.string(fields.obstacleId, `${path}.obstacleId`);
    if (obstacleId !== undefined && known && !known.has(obstacleId)) {
      this.warn('scene_unknown_building', `${path}.obstacleId`, `the plan has no building "${obstacleId}"`);
    }
    const polygon = this.outline(fields.polygon, `${path}.polygon`);
    const wallColor = this.color(fields.wallColor, `${path}.wallColor`);
    const roofColor = this.color(fields.roofColor, `${path}.roofColor`);
    return {
      ...(obstacleId === undefined ? { polygon } : { obstacleId }),
      height: this.within(fields.height, `${path}.height`, SCENE_SIZES.height),
      wall: this.kind(fields.wall, `${path}.wall`, WALL_MATERIALS),
      ...(wallColor !== undefined && { wallColor }),
      roof: this.kind(fields.roof, `${path}.roof`, ROOF_KINDS),
      ...(roofColor !== undefined && { roofColor }),
    };
  }

  scene(input: unknown, yard: Yard | undefined): YardScene | undefined {
    const keys = ['sceneVersion', 'ground', 'surfaces', 'buildings', 'trees', 'lamps'];
    const root = this.object(input, '', keys);
    if (!root) return undefined;
    const version = this.number(root.sceneVersion, 'sceneVersion');
    if (version !== undefined && version !== SCENE_VERSION) {
      this.error('unsupported_version', 'sceneVersion', `only scene version ${SCENE_VERSION} is supported`);
    }
    const known = yard && new Set(yard.obstacles.filter((o) => o.kind === 'building').map((o) => o.id));
    const scene = {
      sceneVersion: SCENE_VERSION,
      ground: this.kind(root.ground, 'ground', SURFACE_MATERIALS),
      surfaces: this.items(root.surfaces, 'surfaces', SCENE_LIMITS.surfaces, (item, path) => {
        const fields = this.object(item, path, ['material', 'polygon']);
        if (!fields) return undefined;
        return {
          material: this.kind(fields.material, `${path}.material`, SURFACE_MATERIALS),
          polygon: this.outline(fields.polygon, `${path}.polygon`),
        };
      }),
      buildings: this.items(root.buildings, 'buildings', SCENE_LIMITS.buildings, (item, path) =>
        this.building(item, path, known),
      ),
      trees: this.items(root.trees, 'trees', SCENE_LIMITS.trees, (item, path) => {
        const fields = this.object(item, path, ['kind', 'at', 'height', 'crown']);
        if (!fields) return undefined;
        return {
          kind: this.kind(fields.kind, `${path}.kind`, TREE_KINDS),
          at: this.point(fields.at, `${path}.at`),
          height: this.within(fields.height, `${path}.height`, SCENE_SIZES.height),
          crown: this.within(fields.crown, `${path}.crown`, SCENE_SIZES.crown),
        };
      }),
      lamps: this.items(root.lamps, 'lamps', SCENE_LIMITS.lamps, (item, path) => {
        const fields = this.object(item, path, ['at', 'height']);
        if (!fields) return undefined;
        return {
          at: this.point(fields.at, `${path}.at`),
          height: this.within(fields.height, `${path}.height`, SCENE_SIZES.height),
        };
      }),
    };
    // With no errors every value read above is present.
    return this.errorCount > 0 ? undefined : (scene as YardScene);
  }
}

/** Accepts any value. With a yard, a building that the plan does not have is reported as a warning. */
export function parseYardScene(input: unknown, yard?: Yard): SceneResult {
  const reader = new SceneReader();
  const scene = reader.scene(input, yard);
  const { errors, warnings } = reader;
  return scene ? { ok: true, scene, warnings } : { ok: false, errors, warnings };
}
