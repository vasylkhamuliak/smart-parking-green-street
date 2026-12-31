/** Reading of untrusted JSON values, shared by the yard and scene validators. */
import { AREA_TOLERANCE_M2, DISTANCE_TOLERANCE_M, findSelfIntersections, polygonArea } from './geometry.ts';
import type { Point, Polygon } from './model.ts';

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
  | 'draft_size_mismatch'
  | 'scene_unknown_building';

export interface Issue {
  code: ErrorCode | WarningCode;
  severity: 'error' | 'warning';
  path: string;
  message: string;
}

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

export class Reader {
  readonly errors: Issue[] = [];
  /** Includes errors that were not listed because of the limit. */
  protected errorCount = 0;
  readonly warnings: Issue[] = [];
  error(code: ErrorCode, path: string, message: string): void {
    this.errorCount++;
    if (this.errors.length < ERROR_LIMIT) this.errors.push({ code, severity: 'error', path, message });
  }

  warn(code: WarningCode, path: string, message: string): void {
    if (this.warnings.length < WARNING_LIMIT) this.warnings.push({ code, severity: 'warning', path, message });
  }

  protected object(value: unknown, path: string, required: string[], optional: string[] = []): Fields | undefined {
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
  protected list<T>(value: unknown, path: string, read: Read<T>): (T | undefined)[] | undefined {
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

  protected string(value: unknown, path: string): string | undefined {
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

  protected kind(value: unknown, path: string, allowed: readonly string[]): string | undefined {
    const kind = this.string(value, path);
    if (kind === undefined || allowed.includes(kind)) return kind;
    this.error('invalid_type', path, `expected one of: ${allowed.join(', ')}`);
    return undefined;
  }

  protected id(value: unknown, path: string): string | undefined {
    if (value !== '') return this.string(value, path);
    this.error('invalid_type', path, 'expected a nonempty string');
    return undefined;
  }

  protected uniqueId(value: unknown, path: string, seen: Set<string>): string | undefined {
    const id = this.id(value, path);
    if (id === undefined) return undefined;
    if (seen.has(id)) this.error('duplicate_id', path, `id "${id}" is already used`);
    seen.add(id);
    return id;
  }

  protected number(value: unknown, path: string): number | undefined {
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

  protected size(value: unknown, path: string): number | undefined {
    const size = this.number(value, path);
    if (size === undefined || (size >= MIN_VEHICLE_SIZE_M && size <= COORDINATE_LIMIT_M)) return size;
    this.error('invalid_size', path, `size must be from ${MIN_VEHICLE_SIZE_M} to ${COORDINATE_LIMIT_M} m`);
    return undefined;
  }

  protected coordinate(value: unknown, path: string): number | undefined {
    const coordinate = this.number(value, path);
    if (coordinate === undefined || Math.abs(coordinate) <= COORDINATE_LIMIT_M) return coordinate;
    this.error('invalid_number', path, `coordinate is beyond ${COORDINATE_LIMIT_M} m`);
    return undefined;
  }

  protected readonly point = (value: unknown, path: string): Point | undefined => {
    if (value === undefined) return undefined;
    const fields = this.object(value, path, ['x', 'y']);
    if (!fields) return undefined;
    const x = this.coordinate(fields.x, `${path}.x`);
    const y = this.coordinate(fields.y, `${path}.y`);
    return x === undefined || y === undefined ? undefined : { x, y };
  };

  /** Reads a closed polygon or an open polyline and checks its own geometry. */
  protected points(value: unknown, path: string, closed: boolean): Polygon | undefined {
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

  protected label(fields: Fields, path: string): { label?: string } {
    const label = this.string(fields.label, `${path}.label`);
    return label === undefined ? {} : { label };
  }
}
