import {
  createYard,
  DISTANCE_TOLERANCE_M,
  insertVertex,
  moveObject,
  moveVertex,
  nextId,
  openingWidth,
  placeOpening,
  rectangle,
  removeObject,
  removeVertex,
  setSideLength,
  vehicleFootprint,
  type ObjectList,
  type ParkingSpace,
  type Point,
  type Vehicle,
  type VehiclePosition,
  type YardDocument,
  type YardObject,
} from '@spgs/yard';
import { distance, middle } from './view';

/** The list that holds each kind. */
export const kinds = {
  entry: 'entrances',
  exit: 'entrances',
  both: 'entrances',
  fence: 'barriers',
  barrier: 'barriers',
  building: 'obstacles',
  tree: 'obstacles',
  pole: 'obstacles',
  other: 'obstacles',
  allowed: 'parkingZones',
  forbidden: 'parkingZones',
} as const satisfies Record<YardObject['kind'], ObjectList>;
export type Kind = keyof typeof kinds;
export const options = Object.keys(kinds) as Kind[];
export const lists: ObjectList[] = ['entrances', 'barriers', 'obstacles', 'parkingZones'];
export type Tool = 'select' | 'pan' | 'boundary' | 'spaces' | Kind;
export interface Target {
  list: ObjectList | 'parkingSpaces' | 'vehicles' | 'boundary';
  id: string;
  vertex?: number;
  edge?: number;
}
export const boundary: Target = { list: 'boundary', id: '' };
export const same = (a: Target, b: Target) => a.list === b.list && a.id === b.id;
export const base = ({ list, id }: Target) => ({ list, id });
export function findObject({ yard }: YardDocument, t: Target): YardObject | undefined {
  if (t.list === 'vehicles' || t.list === 'boundary' || t.list === 'parkingSpaces') return undefined;
  return yard[t.list].find((o) => o.id === t.id);
}
export function findSpace({ yard }: YardDocument, t: Target): ParkingSpace | undefined {
  return t.list === 'parkingSpaces' ? yard.parkingSpaces?.find((s) => s.id === t.id) : undefined;
}
/** A plan without spaces has no list, so that the map offers virtual ones again. */
function withSpaces(doc: YardDocument, spaces: ParkingSpace[]): YardDocument {
  const yard = { ...doc.yard, parkingSpaces: spaces };
  if (!spaces.length) delete (yard as Partial<typeof yard>).parkingSpaces;
  return { ...doc, yard };
}
export function patchSpace(doc: YardDocument, t: Target, patch: Partial<ParkingSpace>): YardDocument {
  const spaces = doc.yard.parkingSpaces ?? [];
  return withSpaces(
    doc,
    spaces.map((s) => (s.id === t.id ? { ...s, ...patch } : s)),
  );
}
export function addSpaces(doc: YardDocument, spaces: Omit<ParkingSpace, 'id'>[]): YardDocument {
  return spaces.reduce(
    (result, space) =>
      withSpaces(result, [...(result.yard.parkingSpaces ?? []), { id: nextId(result.yard, 'space'), ...space }]),
    doc,
  );
}
export function vehicle({ snapshot }: YardDocument, t: Target) {
  if (t.list === 'vehicles' && snapshot)
    return {
      car: snapshot.vehicles.find((v) => v.id === t.id)!,
      position: snapshot.positions.find((p) => p.vehicleId === t.id),
    };
}
export function points(doc: YardDocument, t: Target): Point[] {
  if (t.list === 'boundary') return doc.yard.boundary.vertices;
  const space = findSpace(doc, t);
  if (space) return vehicleFootprint(space, space);
  const v = vehicle(doc, t);
  if (v?.position) return vehicleFootprint(v.car, v.position);
  const o = findObject(doc, t);
  return !o ? [] : 'path' in o ? o.path : 'polygon' in o ? o.polygon : [o.start, o.end];
}
export function create(
  doc: YardDocument,
  tool: Exclude<Tool, 'select' | 'pan' | 'spaces'>,
  path: Point[],
): { doc: YardDocument; target: Target } {
  const { yard } = doc;
  if (tool === 'boundary') return { doc: { yard: createYard(yard.id, yard.name, path) }, target: boundary };
  const list = kinds[tool],
    id = nextId(yard, tool);
  const shape =
    list === 'entrances'
      ? placeOpening(yard.boundary.vertices, path[0]!, 4)
      : list === 'barriers'
        ? { path }
        : { polygon: path };
  return {
    doc: { ...doc, yard: { ...yard, [list]: [...yard[list], { id, kind: tool, ...shape }] } },
    target: { list, id },
  };
}
export function footprint(kind: Kind, p: Point) {
  if (kind === 'tree' || kind === 'pole') {
    const r = kind === 'tree' ? 1.4 : 0.18;
    return Array.from({ length: 16 }, (_, i) => ({
      x: p.x + r * Math.cos((i * Math.PI) / 8),
      y: p.y + r * Math.sin((i * Math.PI) / 8),
    }));
  }
  return rectangle(p, kind === 'building' ? 8 : 4, kind === 'building' ? 6 : 3);
}
export function patchObject(doc: YardDocument, t: Target, patch: Partial<YardObject>): YardDocument {
  if (t.list === 'boundary' || t.list === 'vehicles' || t.list === 'parkingSpaces') return doc;
  return {
    ...doc,
    yard: { ...doc.yard, [t.list]: doc.yard[t.list].map((o) => (o.id === t.id ? { ...o, ...patch } : o)) },
  };
}
export function patchCar(
  doc: YardDocument,
  t: Target,
  car: Partial<Vehicle>,
  position: Partial<VehiclePosition> = {},
): YardDocument {
  const s = doc.snapshot!;
  return {
    ...doc,
    snapshot: {
      ...s,
      vehicles: s.vehicles.map((v) => (v.id === t.id ? { ...v, ...car } : v)),
      positions: s.positions.map((p) => (p.vehicleId === t.id ? { ...p, ...position } : p)),
    },
  };
}
export function reshape(doc: YardDocument, t: Target, path: Point[]) {
  return patchObject(doc, t, t.list === 'barriers' ? { path } : { polygon: path });
}
export function moveTo(doc: YardDocument, t: Target, to: Point): YardDocument {
  if (t.vertex === undefined) return doc;
  return t.list === 'boundary'
    ? { ...doc, yard: moveVertex(doc.yard, t.vertex, to) }
    : reshape(doc, t, points(doc, t).with(t.vertex, to));
}
export function translate(doc: YardDocument, t: Target, d: Point): YardDocument {
  if (d.x === 0 && d.y === 0) return doc;
  const shift = (p: Point) => ({ x: p.x + d.x, y: p.y + d.y });
  if (t.vertex !== undefined) return moveTo(doc, t, shift(points(doc, t)[t.vertex]!));
  if (t.list === 'boundary') return doc;
  if (t.list === 'vehicles') {
    const p = vehicle(doc, t)?.position;
    return p ? patchCar(doc, t, {}, { center: shift(p.center) }) : doc;
  }
  if (t.list === 'parkingSpaces') {
    const space = findSpace(doc, t);
    return space ? patchSpace(doc, t, { center: shift(space.center) }) : doc;
  }
  const yard = moveObject(doc.yard, t.list, t.id, d.x, d.y);
  if (t.list === 'entrances') {
    const before = doc.yard.entrances.find((o) => o.id === t.id)!;
    const after = yard.entrances.find((o) => o.id === t.id)!;
    if (
      distance(before.start, after.start) <= DISTANCE_TOLERANCE_M &&
      distance(before.end, after.end) <= DISTANCE_TOLERANCE_M
    )
      return doc;
  }
  return { ...doc, yard };
}
export function insert(doc: YardDocument, t: Target, i: number) {
  const path = points(doc, t),
    p = middle(path[i]!, path[(i + 1) % path.length]!);
  return t.list === 'boundary'
    ? { ...doc, yard: insertVertex(doc.yard, i, p) }
    : reshape(doc, t, path.toSpliced(i + 1, 0, p));
}
export function lengthen(doc: YardDocument, t: Target, i: number, value: number, mode: 'side' | 'vertex') {
  if (t.list === 'boundary') return { ...doc, yard: setSideLength(doc.yard, i, value, mode) };
  const path = points(doc, t);
  // Reuse the same endpoint calculation for a segment of an open path.
  const resized = setSideLength(createYard('segment', '', path), i, value, 'vertex');
  return reshape(doc, t, resized.boundary.vertices);
}
export function remove(doc: YardDocument, t: Target): YardDocument {
  if (t.edge !== undefined) return doc;
  if (t.list === 'vehicles') {
    const s = doc.snapshot!;
    return {
      ...doc,
      snapshot: {
        ...s,
        vehicles: s.vehicles.filter((v) => v.id !== t.id),
        positions: s.positions.filter((p) => p.vehicleId !== t.id),
      },
    };
  }
  if (t.list === 'parkingSpaces') {
    return withSpaces(
      doc,
      (doc.yard.parkingSpaces ?? []).filter((s) => s.id !== t.id),
    );
  }
  if (t.vertex !== undefined) {
    if (t.list === 'boundary') {
      const yard = removeVertex(doc.yard, t.vertex);
      return yard ? { ...doc, yard } : doc;
    }
    const path = points(doc, t);
    return path.length > (t.list === 'barriers' ? 2 : 3) ? reshape(doc, t, path.toSpliced(t.vertex, 1)) : doc;
  }
  return t.list === 'boundary' ? doc : { ...doc, yard: removeObject(doc.yard, t.list, t.id) };
}
export function resizeOpening(doc: YardDocument, t: Target, width: number) {
  const o = findObject(doc, t);
  if (!o || !('start' in o) || width === openingWidth(o)) return doc;
  return patchObject(doc, t, placeOpening(doc.yard.boundary.vertices, middle(o.start, o.end), width));
}
