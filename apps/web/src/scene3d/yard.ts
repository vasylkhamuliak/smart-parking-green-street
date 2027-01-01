import * as T from 'three';
import { boundsOf, parkingSpaces, type MapSpace, type Point, type Yard, type YardScene } from '@spgs/yard';
import { tree } from './trees';
import type { Assets } from './assets';
import { world, yaw } from './coordinates';
import { building } from './buildings';
import { parts, type Parts } from './parts';
import type { Paint } from './palette';

export interface ParkedCar {
  center: Point;
  headingDeg: number;
  length: number;
  width: number;
}
export type Placed = Pick<MapSpace, 'center' | 'headingDeg' | 'length' | 'width'>;
export interface View {
  yard: Yard;
  scene: YardScene | null;
  cars: readonly ParkedCar[];
  /** Places that the map offers now. */
  free: readonly Placed[];
  /** The car about to be parked. */
  ghost?: (Placed & { blocked: boolean }) | null;
}

/** Body colours of real car parks: mostly white, grey and black. */
const BODIES = ['white', 'silver', 'tire', 'blue', 'white', 'silver', 'red'] as const;

/** One instanced mesh per model and material, stretched to the size of each car. */
function cars(scene: T.Scene, { add, paint }: Parts, models: Assets['cars'], parked: readonly ParkedCar[]) {
  const fleet = parked.map((car, index) => ({ car, index }));
  for (const [kind, model] of models.entries()) {
    const own = fleet.filter(({ index }) => index % models.length === kind);
    if (!own.length) continue;
    const matrices = own.map(({ car }) =>
      new T.Matrix4()
        .makeRotationY(yaw(car.headingDeg))
        .scale(new T.Vector3(car.width / model.width, car.length / model.length, car.length / model.length))
        .setPosition(...world(car.center, 0.02)),
    );
    for (const part of model.parts) {
      const material = part.material.clone();
      if (part.paint) {
        material.color.set(0xffffff);
        material.metalness = 0.35;
        material.roughness = 0.28;
      }
      const mesh = new T.InstancedMesh(part.geometry.clone(), material, own.length);
      own.forEach(({ index }, i) => {
        mesh.setMatrixAt(i, matrices[i]!);
        if (part.paint) mesh.setColorAt(i, paint(BODIES[index % BODIES.length]!));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
  for (const { center, headingDeg, width, length } of parked)
    add('shade', paint('shadow'), world(center, 0.07), [width * 1.5, 1, length * 1.3], yaw(headingDeg));
}

/** Painted lines between the places that the map offers. */
function bays({ add, paint }: Parts, yard: Yard) {
  for (const space of parkingSpaces(yard)) {
    const angle = yaw(space.headingDeg);
    for (const side of [-1, 1]) {
      const offset = (side * space.width) / 2;
      add(
        'box',
        paint('marking'),
        [space.center.x + Math.cos(angle) * offset, 0.04, space.center.y - Math.sin(angle) * offset],
        [0.09, 0.02, space.length],
        angle,
      );
    }
  }
}

/** A kerb around the yard and a hedge behind it, open where cars drive in. */
function edge({ add, paint }: Parts, { boundary, entrances }: Yard) {
  const { vertices } = boundary;
  for (const [i, a] of vertices.entries()) {
    const b = vertices[(i + 1) % vertices.length]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const angle = -Math.atan2(b.y - a.y, b.x - a.x);
    const steps = Math.ceil(length);
    for (let step = 0; step < steps; step++) {
      const at = (step + 0.5) / steps;
      const x = a.x + (b.x - a.x) * at;
      const y = a.y + (b.y - a.y) * at;
      const open = entrances.some(({ start, end }) => {
        const half = Math.hypot(end.x - start.x, end.y - start.y) / 2;
        return Math.hypot(x - (start.x + end.x) / 2, y - (start.y + end.y) / 2) < half + 0.4;
      });
      if (open) continue;
      add('box', paint('kerb'), [x, 0.05, y], [length / steps, 0.14, 0.22], angle);
    }
  }
}

export function populate(
  scene: T.Scene,
  { yard, scene: look, cars: parked, free, ghost }: View,
  assets: Assets,
  paint: Paint,
  evening: boolean,
) {
  const batch = parts(scene, paint, assets);
  const { add, slab } = batch;
  slab(yard.boundary.vertices, -0.3, 0.3, paint(look?.ground ?? 'asphalt'), look?.ground ?? 'asphalt');
  look?.surfaces.forEach(({ polygon, material }, i) => slab(polygon, 0, 0.022 + i * 0.0001, paint(material), material));
  for (const item of look?.buildings ?? []) {
    if (item.polygon) building(scene, batch, item.polygon, item);
  }
  for (const obstacle of yard.obstacles) {
    const { polygon, id, kind } = obstacle;
    if (kind === 'building') {
      const style = look?.buildings.find((b) => b.obstacleId === id);
      building(scene, batch, polygon, style ?? { obstacleId: id, wall: 'panel', height: 9, roof: 'flat' });
    } else if (kind === 'tree') {
      const { minX, minY, width, depth } = boundsOf(polygon);
      tree(batch, {
        at: { x: minX + width / 2, y: minY + depth / 2 },
        height: 6,
        crown: Math.max(width, depth),
        kind: 'broadleaf',
      });
    } else if (kind === 'pole') slab(polygon, 0, 3, paint('metal'));
    else if (
      !look?.surfaces.some(
        (s) =>
          s.polygon.length === polygon.length &&
          s.polygon.every((p, i) => p.x === polygon[i]?.x && p.y === polygon[i]?.y),
      )
    )
      slab(polygon, 0, 0.18, paint('concrete'));
  }
  for (const item of look?.trees ?? []) tree(batch, item);
  for (const { path, kind, thickness } of yard.barriers) {
    const gate = kind === 'barrier';
    for (const [i, a] of path.entries()) {
      add('box', paint('metal'), world(a, 0.62), [0.2, 1.24, 0.2]);
      const b = path[i + 1];
      if (!b) break;
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const edge = new T.Matrix4().makeRotationY(-Math.atan2(b.y - a.y, b.x - a.x)).setPosition(a.x, 0, a.y);
      add('box', paint(gate ? 'white' : 'metal'), [length / 2, 1, 0], [length, 0.15, thickness ?? 0.12], 0, edge);
      const count = Math.min(100, Math.ceil(length / 0.55));
      for (let j = 0; j < count; j++)
        add(
          'box',
          paint(gate ? 'red' : 'metal'),
          [((j + 0.5) * length) / count, gate ? 1 : 0.55, 0],
          gate ? [0.23, 0.16, 0.14] : [0.065, 1, 0.065],
          0,
          edge,
        );
    }
  }
  for (const { at, height } of look?.lamps ?? []) {
    add('box', paint('metal'), world(at, height / 2), [0.14, height, 0.14]);
    add('box', paint('metal'), world(at, height), [0.83, 0.12, 0.65]);
    add('light', paint('lamp'), world(at, height - 0.17), [0.63, 0.23, 0.48]);
    if (evening) add('pool', paint('lit'), world(at, 0.08), [height * 2.4, 1, height * 2.4]);
  }
  bays(batch, yard);
  for (const { center, headingDeg, length, width } of free)
    add('box', paint('free'), world(center, 0.035), [width - 0.5, 0.01, length - 0.5], yaw(headingDeg));
  if (ghost) {
    const { center, headingDeg, length, width } = ghost;
    const angle = yaw(headingDeg);
    add('box', paint(ghost.blocked ? 'red' : 'blue'), world(center, 0.16), [width, 0.22, length], angle);
    // The light stripe marks the nose.
    const ahead = length / 2 - 0.5;
    const nose = [center.x - Math.sin(angle) * ahead, 0.3, center.y - Math.cos(angle) * ahead] as const;
    add('box', paint('white'), [...nose], [width - 0.5, 0.08, 0.3], angle);
  }
  edge(batch, yard);
  cars(scene, batch, assets.cars, parked);
  batch.finish();
}
