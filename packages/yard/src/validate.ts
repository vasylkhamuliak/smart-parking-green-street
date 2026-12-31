/** Structural and geometric validation of yard documents. */
import {
  AREA_TOLERANCE_M2,
  DISTANCE_TOLERANCE_M,
  areaOutside,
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
import type { Polygon, Vehicle, VehiclePosition, YardDocument } from './model.ts';
import { Reader, WARNING_LIMIT, type Issue } from './reader.ts';

export type ParseResult =
  { ok: true; document: YardDocument; warnings: Issue[] } | { ok: false; errors: Issue[]; warnings: Issue[] };

const amount = (value: number): string => value.toFixed(value < 0.01 ? 4 : 2);

interface Shape {
  id: string | undefined;
  path: string;
  /** Present only when the shape is sound enough for dependent checks. */
  points: Polygon | undefined;
}

class Validator extends Reader {
  private readonly yardIds = new Set<string>();

  private version(value: unknown, path: string): void {
    const version = this.number(value, path);
    if (version !== undefined && version !== SCHEMA_VERSION) {
      this.error('unsupported_version', path, `only schema version ${SCHEMA_VERSION} is supported`);
    }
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
