import * as T from 'three';
import { boundsOf, type Point, type SceneTree, type Yard, type YardScene } from '@spgs/yard';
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
export interface View {
  yard: Yard;
  scene: YardScene | null;
  cars: readonly ParkedCar[];
}

function tree({ add, paint }: Parts, { at, kind, height: h, crown: w }: SceneTree) {
  const bush = kind === 'bush';
  add('shade', paint('shadow'), world(at, 0.065), [w * 1.45, 1, w * 1.45]);
  if (!bush) add('box', paint('wood'), world(at, h * 0.27), [0.22, h * 0.54, 0.22]);
  if (kind === 'conifer') {
    for (let i = 0; i < 3; i++) {
      const diameter = w * (1 - i * 0.22);
      add('cone', paint('pine'), world(at, h * (0.38 + i * 0.18)), [diameter, h * 0.52, diameter]);
    }
    return;
  }
  const base = bush ? 0 : 0.35;
  const span = h * (1 - base);
  add('crown', paint('leaf'), world(at, h - span * 0.36), [w * 0.77, span * 0.72, w * 0.77]);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + at.x;
    const color = paint('leaf')
      .clone()
      .multiplyScalar(0.65 + 0.13 * (i % 4));
    add(
      'crown',
      color,
      [at.x + Math.cos(a) * w * 0.23, h - span * (0.62 + (i % 2) * 0.08), at.y + Math.sin(a) * w * 0.23],
      [w * 0.55, span * 0.6, w * 0.55],
      a,
    );
  }
}

function car({ add, paint }: Parts, { center, headingDeg, width: w, length: l }: ParkedCar, index: number) {
  const transform = new T.Matrix4().makeRotationY(yaw(headingDeg)).setPosition(...world(center));
  const paints = ['white', 'blue', 'silver', 'red', 'metal', 'white'] as const;
  const body = paint(paints[index % paints.length]!);
  add('shade', paint('shadow'), [0, 0.07, 0], [w * 1.7, 1, l * 1.45], 0, transform);
  add('body', body, [0, 0.61, 0], [w, 0.82, l], 0, transform);
  add('body', paint('glass'), [0, 1.06, l * 0.045], [w * 0.88, 0.7, l * 0.63], 0, transform);
  add('body', body, [0, 1.41, l * 0.068], [w * 0.81, 0.14, l * 0.43], 0, transform);
  for (const side of [-1, 1]) {
    add('box', paint('white'), [side * w * 0.32, 0.76, -l * 0.49], [w * 0.21, 0.16, 0.12], 0, transform);
    add('box', paint('red'), [side * w * 0.32, 0.76, l * 0.49], [w * 0.22, 0.19, 0.12], 0, transform);
    for (const end of [-1, 1]) {
      add('wheel', paint('tire'), [side * (w / 2 - 0.09), 0.35, end * l * 0.31], [0.24, 0.63, 0.63], 0, transform);
      add('wheel', paint('silver'), [side * (w / 2 + 0.035), 0.35, end * l * 0.31], [0.03, 0.4, 0.4], 0, transform);
    }
  }
}

export function populate(scene: T.Scene, { yard, scene: look, cars }: View, paint: Paint, evening: boolean) {
  const batch = parts(scene, paint);
  const { add, slab } = batch;
  slab(yard.boundary.vertices, -0.6, 0.6, paint(look?.ground ?? 'asphalt'), look?.ground ?? 'asphalt');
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
  cars.forEach((item, index) => car(batch, item, index));
  batch.finish();
}
