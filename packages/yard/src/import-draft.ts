/** Converts the older draft survey format into a yard document. */
import type { Point } from './model.ts';
import { DISTANCE_TOLERANCE_M } from './geometry.ts';
import { SCHEMA_VERSION } from './model.ts';
import { isRecord, parseYardDocument } from './validate.ts';
import type { ErrorCode, Issue, ParseResult } from './validate.ts';

const CONVENTIONS = {
  units: 'm',
  origin: 'top-left',
  angle: 'clockwise degrees from up',
  position: 'center',
} as const;

// Declared sizes are rounded by hand, so differences up to a centimetre are expected.
const SIZE_MISMATCH_M = 0.01;

/**
 * Checks what is specific to the draft, then runs the usual validator. Other
 * values are passed through unchecked, so its paths refer to the converted
 * document: cars[i] becomes snapshot.vehicles[i] and snapshot.positions[i].
 *
 * Unknown fields of this legacy format are ignored on purpose: it also holds
 * editor state that the yard model does not store.
 */
export function importDraft(input: unknown, name = 'Imported draft'): ParseResult {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const error = (code: ErrorCode, path: string, message: string): void => {
    errors.push({ code, severity: 'error', path, message });
  };

  if (!isRecord(input)) {
    error('invalid_type', '', 'expected a draft object');
    return { ok: false, errors, warnings };
  }
  for (const [key, expected] of Object.entries(CONVENTIONS)) {
    if (input[key] !== expected) error('unsupported_convention', key, `expected "${expected}"`);
  }

  const array = (key: string): unknown[] => {
    const value = input[key];
    if (Array.isArray(value)) return Array.from(value);
    if (value === undefined) error('missing_field', key, 'required field is missing');
    else error('invalid_type', key, 'expected an array');
    return [];
  };
  const cars = array('cars');
  const border = array('border');
  const entry = array('entry');
  const barrier = input.barrier === undefined ? [] : array('barrier');

  const ends = entry.map((index) => (typeof index === 'number' ? border[index] : undefined));
  const [start, end] = ends;
  const entryValid = entry.length === 2 && start !== undefined && end !== undefined;
  if (!entryValid && Array.isArray(input.entry)) {
    error('invalid_type', 'entry', 'expected two boundary vertex indexes');
  }

  for (const [key, axis] of [['w', 'x'], ['h', 'y']] as const) {
    const declared = input[key];
    if (typeof declared !== 'number' || !Number.isFinite(declared)) {
      error('invalid_type', key, 'expected a finite number');
      continue;
    }
    const values = border
      .map((point) => (isRecord(point) ? (point as Partial<Point>)[axis] : undefined))
      .filter((value) => typeof value === 'number' && Number.isFinite(value)) as number[];
    if (values.length === 0) continue;
    const actual = values.reduce((a, b) => Math.max(a, b)) - values.reduce((a, b) => Math.min(a, b));
    if (Math.abs(actual - declared) > SIZE_MISMATCH_M + DISTANCE_TOLERANCE_M) {
      const message = `declared ${declared} m, the boundary spans ${actual.toFixed(2)} m`;
      warnings.push({ code: 'draft_size_mismatch', severity: 'warning', path: key, message });
    }
  }

  const yardId = 'draft-yard';
  const result = parseYardDocument({
    yard: {
      schemaVersion: SCHEMA_VERSION,
      id: yardId,
      name,
      boundary: { vertices: border },
      entrances: entryValid ? [{ id: 'entrance-1', kind: 'both', start, end }] : [],
      barriers: barrier.length > 0 ? [{ id: 'barrier-1', kind: 'barrier', path: barrier }] : [],
      obstacles: [],
      parkingZones: [],
    },
    snapshot: {
      schemaVersion: SCHEMA_VERSION,
      yardId,
      vehicles: cars.map((car, i) =>
        isRecord(car) ? { id: `vehicle-${i + 1}`, length: car.l, width: car.w } : car,
      ),
      positions: cars.map((car, i) =>
        isRecord(car)
          ? { vehicleId: `vehicle-${i + 1}`, center: { x: car.x, y: car.y }, headingDeg: car.a }
          : car,
      ),
    },
  });

  for (const issue of result.warnings) warnings.push(issue);
  if (!result.ok) for (const issue of result.errors) errors.push(issue);
  return result.ok && errors.length === 0
    ? { ok: true, document: result.document, warnings }
    : { ok: false, errors, warnings };
}
