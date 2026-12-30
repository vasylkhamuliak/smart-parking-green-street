/**
 * Yard data model, schema version 1.
 *
 * Conventions shared by every consumer (2D, 3D and the editor):
 * - coordinates and sizes are in metres;
 * - x grows to the right, y grows down, the origin is chosen per yard;
 * - headings are degrees clockwise from "up" (negative y), any finite value;
 * - polygons are open vertex lists: the last vertex connects to the first
 *   implicitly and must not repeat it. Either winding order is allowed.
 *
 * A Yard describes only the place. Vehicles live in a separate ParkingSnapshot,
 * so geometry can be edited and versioned without touching occupancy.
 */
export const SCHEMA_VERSION = 1;

export interface Point {
  x: number;
  y: number;
}

/** Simple polygon, convex or concave, with three or more vertices. */
export type Polygon = Point[];

export interface YardBoundary {
  vertices: Polygon;
}

export const ENTRANCE_KINDS = ['entry', 'exit', 'both'] as const;
export type EntranceKind = (typeof ENTRANCE_KINDS)[number];

/**
 * Opening in the boundary. It stores coordinates instead of an edge index,
 * so inserting a boundary vertex does not silently move the opening.
 */
export interface Entrance {
  id: string;
  kind: EntranceKind;
  start: Point;
  end: Point;
  label?: string;
}

export const BARRIER_KINDS = ['fence', 'barrier'] as const;
export type BarrierKind = (typeof BARRIER_KINDS)[number];

/** Thin linear object that vehicles cannot cross, such as a fence or a gate arm. */
export interface Barrier {
  id: string;
  kind: BarrierKind;
  /** Open polyline with two or more points. */
  path: Point[];
  /** Absent when it was not measured. Checks use the centre line. */
  thickness?: number;
  label?: string;
}

/** New object types, such as pavements, are added here and need no new shape. */
export const OBSTACLE_KINDS = ['building', 'tree', 'pole', 'other'] as const;
export type ObstacleKind = (typeof OBSTACLE_KINDS)[number];

/** Solid object with an area that vehicles cannot occupy. */
export interface Obstacle {
  id: string;
  kind: ObstacleKind;
  polygon: Polygon;
  label?: string;
}

export const ZONE_KINDS = ['allowed', 'forbidden'] as const;
export type ZoneKind = (typeof ZONE_KINDS)[number];

/** Area where parking is allowed or forbidden. It does not define a number of spaces. */
export interface ParkingZone {
  id: string;
  kind: ZoneKind;
  polygon: Polygon;
  label?: string;
}

export const SPACE_KINDS = ['standard', 'accessible', 'electric'] as const;
export type SpaceKind = (typeof SPACE_KINDS)[number];

/** A place for one car. Its ID stays the same between versions of a plan, so that it can be counted. */
export interface ParkingSpace {
  id: string;
  kind: SpaceKind;
  center: Point;
  /** The direction a car in it looks. */
  headingDeg: number;
  length: number;
  width: number;
  label?: string;
}

export interface Yard {
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  name: string;
  boundary: YardBoundary;
  entrances: Entrance[];
  barriers: Barrier[];
  obstacles: Obstacle[];
  parkingZones: ParkingZone[];
  /** Absent in plans that only have zones. */
  parkingSpaces?: ParkingSpace[];
}

export interface Vehicle {
  id: string;
  /** Bumper to bumper, along the heading. */
  length: number;
  width: number;
  label?: string;
}

/** Free placement. It never refers to a marked space. */
export interface VehiclePosition {
  vehicleId: string;
  center: Point;
  headingDeg: number;
}

/** Vehicles observed in one yard. A vehicle may be known but not parked. */
export interface ParkingSnapshot {
  schemaVersion: typeof SCHEMA_VERSION;
  yardId: string;
  vehicles: Vehicle[];
  positions: VehiclePosition[];
}

/** File format for fixtures and local checks. */
export interface YardDocument {
  yard: Yard;
  snapshot?: ParkingSnapshot;
}
