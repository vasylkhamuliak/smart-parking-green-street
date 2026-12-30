/** Structural and geometric validation of yard documents. */
import {
  AREA_TOLERANCE_M2,
  DISTANCE_TOLERANCE_M,
  areaOutside,
  findSelfIntersections,
  overlapArea,
  polygonArea,
  polygonPerimeter,
  polygonWithin,
  segmentLengthInside,
  segmentOnBoundary,
  segmentWithinPolygon,
  sideLengths,
  vehicleFootprint,
} from './geometry.ts';
import { BARRIER_KINDS, ENTRANCE_KINDS, OBSTACLE_KINDS, SCHEMA_VERSION, SPACE_KINDS, ZONE_KINDS } from './model.ts';
import type { Point, Polygon, Vehicle, VehiclePosition, YardDocument } from './model.ts';

export type ErrorCode =
  | 'invalid_type'
  | 'missing_field'
  | 'unknown_field'
  | 'unsupported_version'
  | 'unsupported_convention'
  | 'invalid_number'
  | 'invalid_size'
  | 'invalid_text'
  | 'too_many_items'
  | 'duplicate_id'
  | 'too_few_vertices'
  | 'duplicate_vertex'
  | 'zero_area'
  | 'self_intersection'
  | 'entrance_off_boundary'
  | 'zone_outside_boundary'
  | 'unknown_vehicle'
  | 'duplicate_position'
  | 'yard_mismatch';

export type WarningCode =
  | 'vehicle_outside_boundary'
  | 'vehicle_overlaps_obstacle'
  | 'vehicle_crosses_barrier'
  | 'vehicles_overlap'
  | 'obstacle_outside_boundary'
  | 'barrier_outside_boundary'
  | 'space_outside_boundary'
  | 'space_overlaps_obstacle'
  | 'spaces_overlap'
  | 'draft_size_mismatch';

export interface Issue {
  code: ErrorCode | WarningCode;
  severity: 'error' | 'warning';
  path: string;
  message: string;
}

export type ParseResult =
  { ok: true; document: YardDocument; warnings: Issue[] } | { ok: false; errors: Issue[]; warnings: Issue[] };

/**
 * Largest accepted coordinate or size in metres. A yard with a local origin
 * never needs 1000 km, and doubles still resolve about 1e-10 m there.
 */
export const COORDINATE_LIMIT_M = 1e6;

/** Smallest accepted vehicle side or barrier thickness. Less than a centimetre is an input mistake. */
export const MIN_VEHICLE_SIZE_M = 0.01;

/** Longest name, label or id. */
export const TEXT_LIMIT = 120;

/** Longest list. Pair checks are quadratic, so this bounds the work per document. */
export const LIST_LIMIT = 1000;

/** Most errors reported for one document. */
export const ERROR_LIMIT = 1000;

/** Most warnings of all kinds reported for one document. Pair checks could give 100,000. */
export const WARNING_LIMIT = 100;

const PLAIN_KEY = /^[A-Za-z_$][\w$]*$/;

type Fields = Record<string, unknown>;
type Read<T> = (value: unknown, path: string) => T | undefined;

export function isRecord(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const amount = (value: number): string => value.toFixed(value < 0.01 ? 4 : 2);

interface Shape {
  id: string | undefined;
  path: string;
  /** Present only when the shape is sound enough for dependent checks. */
  points: Polygon | undefined;
}

class Validator {
  readonly errors: Issue[] = [];
  /** Includes errors that were not listed because of the limit. */
  private errorCount = 0;
  readonly warnings: Issue[] = [];
  private readonly yardIds = new Set<string>();

  error(code: ErrorCode, path: string, message: string): void {
    this.errorCount++;
    if (this.errors.length < ERROR_LIMIT) this.errors.push({ code, severity: 'error', path, message });
  }

  warn(code: WarningCode, path: string, message: string): void {
    if (this.warnings.length < WARNING_LIMIT) this.warnings.push({ code, severity: 'warning', path, message });
  }

  private object(value: unknown, path: string, required: string[], optional: string[] = []): Fields | undefined {
    if (!isRecord(value)) {
      this.error('invalid_type', path, 'expected an object');
      return undefined;
    }
    // A copy of own properties: inherited ones count as missing, getters run once.
    const fields: Fields = { ...value };
    const prefix = path === '' ? '' : `${path}.`;
    for (const key of Object.keys(fields)) {
      if (!required.includes(key) && !optional.includes(key)) {
        const keyPath = PLAIN_KEY.test(key) ? prefix + key : `${path}[${JSON.stringify(key)}]`;
        this.error('unknown_field', keyPath, 'field is not part of this schema version');
      }
    }
    for (const key of required) {
      if (fields[key] === undefined) this.error('missing_field', prefix + key, 'required field is missing');
    }
    return fields;
  }

  // Absent values are skipped here: object() has already reported them.
  private list<T>(value: unknown, path: string, read: Read<T>): (T | undefined)[] | undefined {
    if (value === undefined) return undefined;
    if (!Array.isArray(value)) {
      this.error('invalid_type', path, 'expected an array');
      return undefined;
    }
    if (value.length > LIST_LIMIT) {
      this.error('too_many_items', path, `needs at most ${LIST_LIMIT} items`);
      return undefined;
    }
    return Array.from(value, (item: unknown, i) => {
      if (item !== undefined) return read(item, `${path}[${i}]`);
      this.error('invalid_type', `${path}[${i}]`, 'array item is undefined');
      return undefined;
    });
  }

  private string(value: unknown, path: string): string | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== 'string') {
      this.error('invalid_type', path, 'expected a string');
      return undefined;
    }
    // PostgreSQL cannot store NUL or lone surrogates in JSON.
    if (value.length <= TEXT_LIMIT && !value.includes('\0') && value.isWellFormed()) return value;
    this.error('invalid_text', path, `needs at most ${TEXT_LIMIT} valid characters`);
    return undefined;
  }

  private kind(value: unknown, path: string, allowed: readonly string[]): string | undefined {
    const kind = this.string(value, path);
    if (kind === undefined || allowed.includes(kind)) return kind;
    this.error('invalid_type', path, `expected one of: ${allowed.join(', ')}`);
    return undefined;
  }

  private id(value: unknown, path: string): string | undefined {
    if (value !== '') return this.string(value, path);
    this.error('invalid_type', path, 'expected a nonempty string');
    return undefined;
  }

  private uniqueId(value: unknown, path: string, seen: Set<string>): string | undefined {
    const id = this.id(value, path);
    if (id === undefined) return undefined;
    if (seen.has(id)) this.error('duplicate_id', path, `id "${id}" is already used`);
    seen.add(id);
    return id;
  }

  private number(value: unknown, path: string): number | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== 'number') {
      this.error('invalid_type', path, 'expected a number');
      return undefined;
    }
    if (!Number.isFinite(value)) {
      this.error('invalid_number', path, 'expected a finite number');
      return undefined;
    }
    return value;
  }

  private size(value: unknown, path: string): number | undefined {
    const size = this.number(value, path);
    if (size === undefined || (size >= MIN_VEHICLE_SIZE_M && size <= COORDINATE_LIMIT_M)) return size;
    this.error('invalid_size', path, `size must be from ${MIN_VEHICLE_SIZE_M} to ${COORDINATE_LIMIT_M} m`);
    return undefined;
  }

  private version(value: unknown, path: string): void {
    const version = this.number(value, path);
    if (version !== undefined && version !== SCHEMA_VERSION) {
      this.error('unsupported_version', path, `only schema version ${SCHEMA_VERSION} is supported`);
    }
  }

  private coordinate(value: unknown, path: string): number | undefined {
    const coordinate = this.number(value, path);
    if (coordinate === undefined || Math.abs(coordinate) <= COORDINATE_LIMIT_M) return coordinate;
    this.error('invalid_number', path, `coordinate is beyond ${COORDINATE_LIMIT_M} m`);
    return undefined;
  }

  private readonly point = (value: unknown, path: string): Point | undefined => {
    if (value === undefined) return undefined;
    const fields = this.object(value, path, ['x', 'y']);
    if (!fields) return undefined;
    const x = this.coordinate(fields.x, `${path}.x`);
    const y = this.coordinate(fields.y, `${path}.y`);
    return x === undefined || y === undefined ? undefined : { x, y };
  };

  /** Reads a closed polygon or an open polyline and checks its own geometry. */
  private points(value: unknown, path: string, closed: boolean): Polygon | undefined {
    const items = this.list(value, path, this.point);
    if (!items) return undefined;
    const before = this.errorCount;
    const minimum = closed ? 3 : 2;
    if (items.length < minimum) this.error('too_few_vertices', path, `needs at least ${minimum} points`);
    const pairs = closed && items.length > 2 ? items.length : items.length - 1;
    for (let i = 0; i < pairs; i++) {
      const next = (i + 1) % items.length;
      const a = items[i];
      const b = items[next];
      if (a && b && Math.hypot(a.x - b.x, a.y - b.y) <= DISTANCE_TOLERANCE_M) {
        const [later, earlier] = [Math.max(i, next), Math.min(i, next)];
        this.error('duplicate_vertex', `${path}[${later}]`, `repeats point ${earlier}`);
      }
    }
    const points = items.filter((item) => item !== undefined);
    if (this.errorCount > before || points.length < items.length) return undefined;
    if (!closed) return points;
    for (const [i, j] of findSelfIntersections(points)) {
      this.error('self_intersection', path, `edges ${i} and ${j} intersect`);
    }
    if (polygonArea(points) <= AREA_TOLERANCE_M2) this.error('zero_area', path, 'polygon has no area');
    return this.errorCount > before ? undefined : points;
  }

  private label(fields: Fields, path: string): { label?: string } {
    const label = this.string(fields.label, `${path}.label`);
    return label === undefined ? {} : { label };
  }

  private areas(value: unknown, path: string, kinds: readonly string[]) {
    return this.list(value, path, (item, itemPath) => {
      const fields = this.object(item, itemPath, ['id', 'kind', 'polygon'], ['label']);
      if (!fields) return undefined;
      const id = this.uniqueId(fields.id, `${itemPath}.id`, this.yardIds);
      const kind = this.kind(fields.kind, `${itemPath}.kind`, kinds);
      const label = this.label(fields, itemPath);
      const points = this.points(fields.polygon, `${itemPath}.polygon`, true);
      return { id, kind, label, points, path: itemPath } satisfies Shape & { label: object; kind: unknown };
    });
  }

  document(input: unknown): YardDocument | undefined {
    const root = this.object(input, '', ['yard'], ['snapshot']);
    if (!root) return undefined;
    const yard = this.yard(root.yard);
    const snapshot = root.snapshot === undefined ? undefined : this.snapshot(root.snapshot, yard);
    if (this.errorCount > 0 || !yard) return undefined;
    // With no errors every optional value read above is present.
    return (snapshot ? { yard: yard.value, snapshot } : { yard: yard.value }) as YardDocument;
  }

  private yard(value: unknown) {
    if (value === undefined) return undefined;
    const keys = ['schemaVersion', 'id', 'name', 'boundary', 'entrances', 'barriers', 'obstacles', 'parkingZones'];
    const fields = this.object(value, 'yard', keys, ['parkingSpaces']);
    if (!fields) return undefined;
    this.version(fields.schemaVersion, 'yard.schemaVersion');
    const id = this.uniqueId(fields.id, 'yard.id', this.yardIds);
    const name = this.string(fields.name, 'yard.name');
    if (name?.trim() === '') this.error('invalid_text', 'yard.name', 'name is empty');

    let boundary: Polygon | undefined;
    if (fields.boundary !== undefined) {
      const inner = this.object(fields.boundary, 'yard.boundary', ['vertices']);
      if (inner) boundary = this.points(inner.vertices, 'yard.boundary.vertices', true);
    }

    const entrances = this.list(fields.entrances, 'yard.entrances', (item, path) => {
      const entry = this.object(item, path, ['id', 'kind', 'start', 'end'], ['label']);
      if (!entry) return undefined;
      const entranceId = this.uniqueId(entry.id, `${path}.id`, this.yardIds);
      const kind = this.kind(entry.kind, `${path}.kind`, ENTRANCE_KINDS);
      const start = this.point(entry.start, `${path}.start`);
      const end = this.point(entry.end, `${path}.end`);
      const label = this.label(entry, path);
      if (start && end) {
        if (Math.hypot(end.x - start.x, end.y - start.y) <= DISTANCE_TOLERANCE_M) {
          this.error('duplicate_vertex', `${path}.end`, 'entrance has zero length');
        } else if (boundary && !segmentOnBoundary(start, end, boundary)) {
          this.error('entrance_off_boundary', path, 'entrance does not lie on the boundary');
        }
      }
      return { id: entranceId, kind, start, end, ...label };
    });

    const barriers = this.list(fields.barriers, 'yard.barriers', (item, path) => {
      const barrier = this.object(item, path, ['id', 'kind', 'path'], ['label', 'thickness']);
      if (!barrier) return undefined;
      const barrierId = this.uniqueId(barrier.id, `${path}.id`, this.yardIds);
      const kind = this.kind(barrier.kind, `${path}.kind`, BARRIER_KINDS);
      const thickness = this.size(barrier.thickness, `${path}.thickness`);
      const extra = { ...this.label(barrier, path), ...(thickness === undefined ? {} : { thickness }) };
      const points = this.points(barrier.path, `${path}.path`, false);
      if (points && boundary) {
        const leaves = points.some((p, i) => i > 0 && !segmentWithinPolygon(points[i - 1]!, p, boundary));
        if (leaves) this.warn('barrier_outside_boundary', path, 'barrier leaves the boundary');
      }
      return { id: barrierId, kind, points, extra, path };
    });

    const obstacles = this.areas(fields.obstacles, 'yard.obstacles', OBSTACLE_KINDS);
    for (const obstacle of obstacles ?? []) {
      if (boundary && obstacle?.points && !polygonWithin(obstacle.points, boundary)) {
        this.warn('obstacle_outside_boundary', obstacle.path, 'obstacle leaves the boundary');
      }
    }
    const zones = this.areas(fields.parkingZones, 'yard.parkingZones', ZONE_KINDS);
    for (const zone of zones ?? []) {
      if (boundary && zone?.points && !polygonWithin(zone.points, boundary)) {
        this.error('zone_outside_boundary', zone.path, 'parking zone leaves the boundary');
      }
    }

    const spaces = this.spaces(fields.parkingSpaces, boundary, obstacles);

    return {
      id,
      boundary,
      barriers,
      obstacles,
      value: {
        schemaVersion: SCHEMA_VERSION,
        id,
        name,
        boundary: { vertices: boundary },
        entrances,
        barriers: barriers?.map((b) => b && { id: b.id, kind: b.kind, path: b.points, ...b.extra }),
        obstacles: obstacles?.map((o) => o && { id: o.id, kind: o.kind, polygon: o.points, ...o.label }),
        parkingZones: zones?.map((z) => z && { id: z.id, kind: z.kind, polygon: z.points, ...z.label }),
        ...(spaces && { parkingSpaces: spaces }),
      },
    };
  }

  private spaces(value: unknown, boundary: Polygon | undefined, obstacles: (Shape | undefined)[] | undefined) {
    const placed: { id: string; shape: Polygon }[] = [];
    return this.list(value, 'yard.parkingSpaces', (item, path) => {
      const required = ['id', 'kind', 'center', 'headingDeg', 'length', 'width'];
      const fields = this.object(item, path, required, ['label']);
      if (!fields) return undefined;
      const id = this.uniqueId(fields.id, `${path}.id`, this.yardIds);
      const kind = this.kind(fields.kind, `${path}.kind`, SPACE_KINDS);
      const center = this.point(fields.center, `${path}.center`);
      const headingDeg = this.number(fields.headingDeg, `${path}.headingDeg`);
      const length = this.size(fields.length, `${path}.length`);
      const width = this.size(fields.width, `${path}.width`);
      const label = this.label(fields, path);
      // Pair checks are the slowest part, and nothing more would be reported.
      if (center && headingDeg !== undefined && length && width && this.warnings.length < WARNING_LIMIT) {
        // Shrunk by a millimetre, so that neighbours with a common side do not overlap by rounding.
        const shape = vehicleFootprint({ length: length - 0.002, width: width - 0.002 }, { center, headingDeg });
        const name = `space "${id}"`;
        if (boundary && areaOutside(shape, boundary) > AREA_TOLERANCE_M2) {
          this.warn('space_outside_boundary', path, `${name} leaves the boundary`);
        }
        const covered = obstacles?.find((o) => o?.points && overlapArea(shape, o.points) > AREA_TOLERANCE_M2);
        if (covered) this.warn('space_overlaps_obstacle', path, `${name} covers ${covered.path}`);
        const other = placed.find((space) => overlapArea(shape, space.shape) > AREA_TOLERANCE_M2);
        if (other) this.warn('spaces_overlap', path, `${name} overlaps space "${other.id}"`);
        placed.push({ id: String(id), shape });
      }
      return { id, kind, center, headingDeg, length, width, ...label };
    });
  }

  private snapshot(value: unknown, yard: ReturnType<Validator['yard']>) {
    const fields = this.object(value, 'snapshot', ['schemaVersion', 'yardId', 'vehicles', 'positions']);
    if (!fields) return undefined;
    this.version(fields.schemaVersion, 'snapshot.schemaVersion');
    const yardId = this.id(fields.yardId, 'snapshot.yardId');
    if (yardId !== undefined && yard?.id !== undefined && yardId !== yard.id) {
      this.error('yard_mismatch', 'snapshot.yardId', 'snapshot belongs to another yard');
    }

    const ids = new Set<string>();
    const sizes = new Map<string, Pick<Vehicle, 'length' | 'width'>>();
    const vehicles = this.list(fields.vehicles, 'snapshot.vehicles', (item, path) => {
      const vehicle = this.object(item, path, ['id', 'length', 'width'], ['label']);
      if (!vehicle) return undefined;
      const id = this.uniqueId(vehicle.id, `${path}.id`, ids);
      const length = this.size(vehicle.length, `${path}.length`);
      const width = this.size(vehicle.width, `${path}.width`);
      if (id !== undefined && length !== undefined && width !== undefined) sizes.set(id, { length, width });
      return { id, length, width, ...this.label(vehicle, path) };
    });
    // An unreadable vehicle id makes "unknown vehicle" impossible to decide.
    const allIdsKnown = vehicles?.every((v) => v?.id !== undefined) ?? false;

    const placed = new Set<string>();
    const footprints: { id: string; path: string; shape: Polygon }[] = [];
    const positions = this.list(fields.positions, 'snapshot.positions', (item, path) => {
      const position = this.object(item, path, ['vehicleId', 'center', 'headingDeg']);
      if (!position) return undefined;
      const vehicleId = this.id(position.vehicleId, `${path}.vehicleId`);
      const center = this.point(position.center, `${path}.center`);
      const headingDeg = this.number(position.headingDeg, `${path}.headingDeg`);
      if (vehicleId !== undefined) {
        if (allIdsKnown && !ids.has(vehicleId)) {
          this.error('unknown_vehicle', `${path}.vehicleId`, `no vehicle has id "${vehicleId}"`);
        }
        if (placed.has(vehicleId)) {
          this.error('duplicate_position', `${path}.vehicleId`, `vehicle "${vehicleId}" is placed twice`);
        } else {
          placed.add(vehicleId);
          const size = sizes.get(vehicleId);
          if (size && center && headingDeg !== undefined) {
            const shape = vehicleFootprint(size, { center, headingDeg } satisfies Omit<VehiclePosition, 'vehicleId'>);
            footprints.push({ id: vehicleId, path, shape });
          }
        }
      }
      return { vehicleId, center, headingDeg };
    });

    this.placement(footprints, yard);
    return { schemaVersion: SCHEMA_VERSION, yardId, vehicles, positions };
  }

  private placement(
    footprints: { id: string; path: string; shape: Polygon }[],
    yard: ReturnType<Validator['yard']>,
  ): void {
    for (const [index, { id, path, shape }] of footprints.entries()) {
      // Pair checks are the slowest part, and nothing more would be reported.
      if (this.warnings.length >= WARNING_LIMIT) return;
      const name = `vehicle "${id}"`;
      if (yard?.boundary) {
        const outside = areaOutside(shape, yard.boundary);
        if (outside > AREA_TOLERANCE_M2) {
          this.warn('vehicle_outside_boundary', path, `${name} has ${amount(outside)} m² outside the boundary`);
        }
      }
      for (const obstacle of yard?.obstacles ?? []) {
        if (!obstacle?.points) continue;
        const shared = overlapArea(shape, obstacle.points);
        if (shared > AREA_TOLERANCE_M2) {
          this.warn('vehicle_overlaps_obstacle', path, `${name} covers ${amount(shared)} m² of ${obstacle.path}`);
        }
      }
      for (const barrier of yard?.barriers ?? []) {
        const points = barrier?.points;
        if (!points) continue;
        let crossed = 0;
        for (let i = 1; i < points.length; i++) crossed += segmentLengthInside(points[i - 1]!, points[i]!, shape);
        if (crossed > DISTANCE_TOLERANCE_M) {
          this.warn('vehicle_crosses_barrier', path, `${name} covers ${amount(crossed)} m of ${barrier.path}`);
        }
      }
      for (const other of footprints.slice(index + 1)) {
        const shared = overlapArea(shape, other.shape);
        if (shared > AREA_TOLERANCE_M2) {
          this.warn('vehicles_overlap', path, `${name} overlaps vehicle "${other.id}" by ${amount(shared)} m²`);
        }
      }
    }
  }
}

/** Accepts any value, typically parsed JSON or editor state. */
export function parseYardDocument(input: unknown): ParseResult {
  const validator = new Validator();
  const document = validator.document(input);
  const { errors, warnings } = validator;
  return document ? { ok: true, document, warnings } : { ok: false, errors, warnings };
}

export function summarize({ yard, snapshot }: YardDocument) {
  const boundary = yard.boundary.vertices;
  return {
    area: polygonArea(boundary),
    perimeter: polygonPerimeter(boundary),
    sideLengths: sideLengths(boundary),
    counts: {
      vertices: boundary.length,
      entrances: yard.entrances.length,
      barriers: yard.barriers.length,
      obstacles: yard.obstacles.length,
      parkingZones: yard.parkingZones.length,
    },
    vehicles: snapshot?.vehicles.length ?? 0,
    positions: snapshot?.positions.length ?? 0,
  };
}
